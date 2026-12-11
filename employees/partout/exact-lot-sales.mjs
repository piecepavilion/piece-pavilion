// The app consumes the existing private Staff read routes without storing any
// customer or picker fields. Return matched receipts and removals for known matches.
const MAX_HEADERS=1000, MAX_RECEIPTS=1000, DETAIL_CONCURRENCY=4, DETAIL_DEADLINE=85000;
const receiptHash=async orderId=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(orderId))),n=>n.toString(16).padStart(2,"0")).join("");
const paid=new Set(["PAID","PACKED","SHIPPED","RECEIVED","COMPLETED"]);
const voided=new Set(["CANCELLED","CANCELED","NPB","NRS","NSS","OCR"]);
const type={PART:"P",MINIFIG:"M",SET:"S",BOOK:"B",GEAR:"G",CATALOG:"C",INSTRUCTION:"I",UNSORTED_LOT:"U"};
const allowed=new Set(["","count","orders","order","lots","order_id","date_ordered","currency","status","lot_id","item_type","item_no","color_id","condition","qty","unit_price","items","as_of","item_no","type","price","stockroom"]);
const utc=value=>typeof value==="string"&&/T.*(?:Z|[+-]\d\d:\d\d)$/.test(value)?Date.parse(value):NaN;
const id=v=>typeof v==="string"&&/^\d{1,20}$/.test(v);
function fromText(s){return JSON.parse(s,(key,value)=>allowed.has(key)||/^\d+$/.test(key)?value:undefined);}
async function read(fetcher,url,signal){
  if(signal?.aborted)throw Error("source read stopped");
  const r=await fetcher(url,{credentials:"same-origin",cache:"no-store",redirect:"error",signal});
  if(!r.ok)throw Error("source unavailable");
  const text=await r.text();
  if(signal?.aborted)throw Error("source read stopped");
  return fromText(text);
}
function ticks(v){
  if(typeof v!=="number"&&typeof v!=="string")return null;
  const s=String(v);if(!/^\d{1,8}(?:\.\d{1,4})?$/.test(s))return null;
  const [d,f=""]=s.split(".");return Number(d)*10000+Number(f.padEnd(4,"0"));
}
const cond=v=>v==="New"||v==="N"?"N":v==="Used"||v==="U"?"U":null;
function exactIdentity(p,r,isOrder){
  return type[isOrder?r.item_type:r.type]===p.itemType&&
    String(r.item_no||"").toLowerCase()===p.itemId.toLowerCase()&&
    Number(r.color_id)===p.color&&cond(r.condition)===p.condition;
}
// All in-flight requests stop on a failed detail or the hard deadline; no
// partial scan can reach the ledger. No persistently cached order details.
export async function observeLinkedBatch(link,{fetcher=fetch,signal,now=Date.now(),deadlineMs=DETAIL_DEADLINE}={}){
  if(!Number.isInteger(deadlineMs)||deadlineMs<1||deadlineMs>DETAIL_DEADLINE)throw Error("invalid deadline");
  const scope=new AbortController(), timer=setTimeout(()=>scope.abort(),deadlineMs);
  const stop=()=>scope.abort();
  if(signal?.aborted)stop();else signal?.addEventListener("abort",stop,{once:true});
  try{return await inspect(link,{fetcher,signal:scope.signal,now,abort:stop});}
  finally{clearTimeout(timer);signal?.removeEventListener("abort",stop);scope.abort();}
}
async function inspect(link,{fetcher,signal,now,abort}){
  const proof=link?.receiptBaseline;
  if(!proof||!Number.isSafeInteger(proof.revision)||proof.revision<0||
     !Array.isArray(proof.hashes)||proof.hashes.length>500||
     proof.hashes.some(k=>typeof k!=="string"||!(/^[a-f0-9]{64}$/.test(k)))||
     new Set(proof.hashes).size!==proof.hashes.length)throw Error("unverified receipt baseline");
  const known=new Set(proof.hashes);
  if(!link||!Array.isArray(link.lots)||link.lots.length<1||link.lots.length>100||
     !Number.isFinite(utc(link.observedAt)))throw Error("invalid baseline");
  const originals=new Map(link.lots.map(p=>[p.lotId,p]));
  if(originals.size!==link.lots.length||[...originals.keys()].some(i=>!id(i)))throw Error("invalid lot IDs");
  const [stock,orders]=await Promise.all([read(fetcher,"/employees/api/inventory/data",signal),
      read(fetcher,"/employees/api/pick/orders?all=1",signal)]);
  if(!Array.isArray(stock.items)||!Number.isFinite(utc(stock.as_of))||Math.abs(utc(stock.as_of)-now)>10*60e3||
     !Array.isArray(orders.orders)||(orders.count!=null&&orders.count!==orders.orders.length)||!stock.items.length)throw Error("incomplete snapshot");
  const current=new Map();
  for(const r of stock.items){
    const key=String(r.lot_id), orig=originals.get(key);
    if(!orig)continue;
    if(current.has(key)||!exactIdentity(orig,r,false)||!Number.isSafeInteger(r.qty)||r.qty<0)throw Error("tracked lot changed");
    const price=ticks(r.price);
    if(price===null)throw Error("invalid listing price");
    current.set(key,{qty:r.qty,price,stockroom:r.stockroom===true});
  }

  const seen=new Set();
  const recent=orders.orders.filter(o=>{
    if(!id(String(o.order_id))||!Number.isFinite(utc(o.date_ordered)))throw Error("unexpected order header");
    if(utc(o.date_ordered)<utc(link.observedAt))return false;
    if(seen.has(String(o.order_id)))throw Error("duplicate receipts");
    seen.add(String(o.order_id));
    return paid.has(o.status)||voided.has(o.status);
  });
  // Cap resource usage, not the number of orders that may include our lots.
  // None of these requests write inventory or order data.
  if(recent.length>MAX_HEADERS)throw Error("receipt refresh exceeds the supported order history");
  const covered=new Array(recent.length);
  let cursor=0;
  async function scan(){
    while(!signal.aborted){
      const index=cursor++;
      const head=recent[index];
      if(!head)return;
      const orderId=String(head.order_id);
      if(voided.has(head.status)){
        if(known.size&&known.has(await receiptHash(orderId)))covered[index]={orderId,lines:[]};
        continue;
      }
      if(head.currency!=="USD")throw Error("unverified order currency");
      const detail=await read(fetcher,"/employees/api/pick/order?id="+encodeURIComponent(orderId),signal);
      if(String(detail.order?.order_id)!==orderId||detail.order.status!==head.status||
         (detail.order.date_ordered&&utc(detail.order.date_ordered)!==utc(head.date_ordered))||
         !Array.isArray(detail.lots))throw Error("order changed during read");
      const lines=[];
      for(const line of detail.lots){
        const lotId=String(line.lot_id||""), orig=originals.get(lotId);
        if(!orig)continue;
        const unitTicks=ticks(line.unit_price);
        if(!exactIdentity(orig,line,true)||!Number.isSafeInteger(line.qty)||line.qty<1||line.qty>orig.quantity||
           unitTicks===null)throw Error("tracked sale needs review");
        lines.push({lotId,quantity:line.qty,unitTicks});
      }
      // Keep empty results only if this paid order used to hold tracked lines.
      if(lines.length||(known.size&&known.has(await receiptHash(orderId))))covered[index]={orderId,lines};
    }
    throw Error("source read stopped");
  }
  try{await Promise.all(Array.from({length:Math.min(DETAIL_CONCURRENCY,recent.length)},()=>scan()));}
  catch(e){abort();throw e;}
  if(signal.aborted)throw Error("source read stopped");
  const receipts=covered.filter(Boolean);
  if(receipts.length>MAX_RECEIPTS)throw Error("receipt projection exceeds supported coverage");
  const stockRows=[...originals.entries()].map(([lotId,p])=>({lotId,quantity:current.get(lotId)?.stockroom?0:current.get(lotId)?.qty??0,
    unitTicks:current.get(lotId)?.price??p.unitCents*100, observedQuantity:current.get(lotId)?.qty??0}));
  return {receipts,stockRows,startedAt:now,priorRevision:proof.revision};
}
