// The app consumes the existing private Staff read routes without storing any
// customer or picker fields. Only receipts for this exact batch are returned.
const paid=new Set(["PAID","PACKED","SHIPPED","RECEIVED","COMPLETED"]);
const voided=new Set(["CANCELLED","CANCELED","NPB","NRS","NSS","OCR"]);
const type={PART:"P",MINIFIG:"M",SET:"S",BOOK:"B",GEAR:"G",CATALOG:"C",INSTRUCTION:"I",UNSORTED_LOT:"U"};
const allowed=new Set(["","orders","order","lots","order_id","date_ordered","currency","status","lot_id","item_type","item_no","color_id","condition","qty","unit_price","items","as_of","item_no","type","price","stockroom"]);
const utc=value=>typeof value==="string"&&/T.*(?:Z|[+-]\d\d:\d\d)$/.test(value)?Date.parse(value):NaN;
const id=v=>typeof v==="string"&&/^\d{1,20}$/.test(v);
function fromText(s){return JSON.parse(s,(key,value)=>allowed.has(key)||/^\d+$/.test(key)?value:undefined);}
async function read(fetcher,url,signal){
  const r=await fetcher(url,{credentials:"same-origin",cache:"no-store",redirect:"error",signal});
  if(!r.ok)throw Error("source unavailable");
  return fromText(await r.text());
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
export async function observeLinkedBatch(link,{fetcher=fetch,signal,now=Date.now()}={}){
  if(!link||!Array.isArray(link.lots)||link.lots.length<1||link.lots.length>100||
     !Number.isFinite(utc(link.observedAt)))throw Error("invalid baseline");
  const originals=new Map(link.lots.map(p=>[p.lotId,p]));
  if(originals.size!==link.lots.length||[...originals.keys()].some(i=>!id(i)))throw Error("invalid lot IDs");
  const [stock,orders]=await Promise.all([read(fetcher,"/employees/api/inventory/data",signal),
      read(fetcher,"/employees/api/pick/orders?all=1",signal)]);
  if(!Array.isArray(stock.items)||!Number.isFinite(utc(stock.as_of))||Math.abs(utc(stock.as_of)-now)>10*60e3||
     !Array.isArray(orders.orders)||!stock.items.length)throw Error("incomplete snapshot");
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
  // Fail closed if this read source would require an unusually large scan.
  if(recent.length>25)throw Error("receipt refresh needs review");
  const receipts=[];
  for(const head of recent){
    const orderId=String(head.order_id);
    if(voided.has(head.status)){receipts.push({orderId,lines:[]});continue;}
    if(head.currency!=="USD")throw Error("unverified order currency");
    const detail=await read(fetcher,"/employees/api/pick/order?id="+encodeURIComponent(orderId),signal);
    if(String(detail.order?.order_id)!==orderId||detail.order.status!==head.status||!Array.isArray(detail.lots))throw Error("order changed during read");
    const lines=[];
    for(const line of detail.lots){
      const lotId=String(line.lot_id||""), orig=originals.get(lotId);
      if(!orig)continue;
      const unitTicks=ticks(line.unit_price);
      if(!exactIdentity(orig,line,true)||!Number.isSafeInteger(line.qty)||line.qty<1||line.qty>orig.quantity||
         unitTicks===null)throw Error("tracked sale needs review");
      lines.push({lotId,quantity:line.qty,unitTicks});
    }
    // Remember empty entries too: a modified paid order may no longer contain
    // a previously tracked line. No buyer or raw order data is sent.
    receipts.push({orderId,lines});
  }
  const stockRows=[...originals.entries()].map(([lotId,p])=>({lotId,quantity:current.get(lotId)?.stockroom?0:current.get(lotId)?.qty??0,
    unitTicks:current.get(lotId)?.price??p.unitCents*100, observedQuantity:current.get(lotId)?.qty??0}));
  return {receipts,stockRows,startedAt:now};
}
