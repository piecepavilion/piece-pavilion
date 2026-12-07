export const API = '/employees/api/partout-handoff/v1/queue';
const type = /^[PMSIBGCU]$/;
const setId = /^[a-z0-9][a-z0-9_.+]{0,69}-[1-9]\d{0,3}$/i;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const validBatchId = x => typeof x === "string" && uuid.test(x);
export const LOT_PAGE_SIZE = 100;
const manifest = /^[a-f0-9]{24}$/;
const item = /^[a-z0-9_.+-]{1,80}$/i;
const integer = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const partsKey = (r) => [r.itemType,r.itemId,r.color,r.condition].join('|');
const cond = (v) => v === 'N' || v === 'U';
const quantity = (value) => /^\d+$/.test(String(value)) ? Number(value) : NaN;

export function normalizedLot(r) {
  if (!r || typeof r.itemType!=="string" || typeof r.itemId!=="string" || !type.test(r.itemType) || !item.test(r.itemId) || !integer(r.color,0,99999) ||
      !cond(r.condition) || !integer(r.qty,1,10_000_000)) return null;
  return {itemType:r.itemType,itemId:r.itemId.toLowerCase(),color:r.color,condition:r.condition,qty:r.qty};
}
export function normalizePending(b) {
  if (!b || !validBatchId(b.batchId) || typeof b.set!=="string" || typeof b.manifest!=="string" || !setId.test(b.set) || !integer(b.copies,1,99) ||
      !cond(b.condition) || !manifest.test(b.manifest) || !Array.isArray(b.lots) ||
      !integer(b.lots.length,1,2200)) return null;
  const lots = [], seen = new Set();
  for (const input of b.lots) {
    const lot = normalizedLot(input);
    if (!lot || lot.condition !== b.condition || seen.has(partsKey(lot))) return null;
    seen.add(partsKey(lot));
    lots.push(lot);
  }
  lots.sort((a,b)=>partsKey(a).localeCompare(partsKey(b),'en'));
  return {batchId:b.batchId,set:b.set.toLowerCase(),copies:b.copies,condition:b.condition,manifest:b.manifest,lots};
}
function fromXml(row) {
  return normalizedLot({itemType:row.ITEMTYPE,itemId:row.ITEMID,color:quantity(row.COLOR),
    condition:row.CONDITION,qty:quantity(row.QTY)});
}

// Only immutable Add Set provenance can suggest a tracker batch. Validate both the
// individual originating grid row and the finalized XML, never assign a manual
// grid row just because its part number happens to match an imported manifest.
export function plannedBatches(rawGrid, finalXmlRows) {
  const remainingByKey = new Map(), groups = new Map(), sameSet = new Map();
  let skippedRows = 0;
  for (const raw of finalXmlRows) {
    const lot = fromXml(raw);
    if (!lot) continue;
    const k = partsKey(lot);
    remainingByKey.set(k,(remainingByKey.get(k)??0)+lot.qty);
  }
  for (const raw of rawGrid) {
    if (!raw.provenance) continue;
    let p;
    try{p=JSON.parse(raw.provenance);}catch{skippedRows++;continue;}
    const orig=normalizedLot(p.original), row=fromXml(raw);
    const info = normalizePending({...p,lots:orig?[orig]:[]});
    if (!info || !row || partsKey(row)!==partsKey(orig)) {skippedRows++;continue;}
    const {lots:ignored,...meta} = info;
    const match=JSON.stringify(meta), k=partsKey(row);
    if(!groups.has(meta.batchId)) groups.set(meta.batchId,{meta,match,lots:new Map()});
    const group = groups.get(meta.batchId);
    if(group.match!==match) {group.invalid=true;skippedRows++;continue;}
    const already=group.lots.get(k)?.qty??0;
    const available=remainingByKey.get(k)??0;
    const add=Math.min(row.qty, Math.max(0,orig.qty-already), available);
    if(add<row.qty) skippedRows++;
    if(add>0){
      group.lots.set(k,{...row,qty:already+add});
      remainingByKey.set(k,available-add);
    }
  }
  for (const group of groups.values()) {
    const k=group.meta.set+'|'+group.meta.condition;
    sameSet.set(k,(sameSet.get(k)??0)+1);
  }
  const batches=[];
  for (const group of groups.values()) {
    const k=group.meta.set+'|'+group.meta.condition;
    if (group.invalid || sameSet.get(k)>1) {skippedRows+=group.lots.size;continue;}
    const batch=normalizePending({...group.meta,lots:[...group.lots.values()]});
    if(batch) batches.push(batch);
  }
  return {batches,skippedRows};
}

export async function queuePending(batches,{fetcher=fetch}={}) {
  if(!batches.length)return [];
  return Promise.allSettled(batches.map(async b=>{
    const response=await fetcher(API,{method:'POST',credentials:'same-origin',cache:'no-store',
      headers:{'content-type':'application/json'},body:JSON.stringify(b)});
    const result=await response.json();
    if(!response.ok||result?.batchId!==b.batchId||result?.status!=='awaiting-bricklink-upload')
      throw Error('The tracker handoff was not verified.');
    return result;
  }));
}


export async function readPreparedLots(batchId,offset=0,{fetcher=fetch}={}) {
  if (!validBatchId(batchId) || !integer(offset,0,2199) || offset%LOT_PAGE_SIZE) throw Error('Invalid prepared batch.');
  const query=new URLSearchParams({batch:batchId,...(offset?{offset:String(offset)}:{})});
  const response=await fetcher(API+'?'+query,{credentials:'same-origin',cache:'no-store'});
  if (!response.ok) throw Error('Could not read the prepared pieces.');
  const page=await response.json();
  if (page?.batchId!==batchId || page.status!=='awaiting-bricklink-upload' ||
      !Array.isArray(page.lots) || !integer(page.lots.length,1,LOT_PAGE_SIZE) ||
      !(page.next===null || (page.lots.length===LOT_PAGE_SIZE &&
          page.next===offset+LOT_PAGE_SIZE && page.next<2200))) throw Error('Invalid prepared pieces.');
  const lots=page.lots.map(normalizedLot);
  if (lots.some(x=>!x)) throw Error('Invalid prepared lot.');
  return {lots,next:page.next};
}
