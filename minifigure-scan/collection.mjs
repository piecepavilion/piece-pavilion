const storagePrefix='piecepavilion:scanner:checklist:v1:';
const maxCopies=999;
export const checklistChanged='piecepavilion:collection-changed';
const cache=new Map();
const volatile=new Set();
const validSeries=id=>typeof id==='string'&&/^\d{4,5}$/.test(id);
export function figureKey(name){return typeof name==='string'?name.normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,''):'';}
function indexFrom(raw){
  try{
    const list=JSON.parse(raw??'[]');
    return new Map(Array.isArray(list)?list.filter(e=>Array.isArray(e)&&/^[a-z0-9]{1,100}$/.test(e[0])&&typeof e[0]==='string'&&Number.isSafeInteger(e[1])&&e[1]>0&&e[1]<=maxCopies).slice(0,80):[]);
  }catch{return new Map();}
}
export function checklist(id){
  if(!validSeries(id))return new Map();
  if(!volatile.has(id)){
    try{cache.set(id,indexFrom(globalThis.localStorage.getItem(storagePrefix+id)));}catch{}
  }
  return new Map(cache.get(id));
}
export function setCopies(id,name,quantity){
  const key=figureKey(name);
  if(!validSeries(id)||!key||key.length>100||!Number.isSafeInteger(quantity))return null;
  const checked=checklist(id);
  const n=Math.max(0,Math.min(maxCopies,quantity));
  if(n)checked.set(key,n);else checked.delete(key);
  cache.set(id,checked);
  let saved=true;
  try{
    globalThis.localStorage.setItem(storagePrefix+id,JSON.stringify([...checked]));
    volatile.delete(id);
  }catch{saved=false;volatile.add(id);}
  globalThis.dispatchEvent?.(new CustomEvent(checklistChanged,{detail:{id,saved}}));
  return {quantity:n,saved};
}
export const copies=(id,name)=>checklist(id).get(figureKey(name))??0;
export const addCopy=(id,name)=>setCopies(id,name,copies(id,name)+1);
export const storageChanged=(event,id)=>event.key===null||event.key===storagePrefix+id;


/** Apply already validated entries in one storage write per series, never reducing a count. */
export function mergeChecklistSeries(id,entries){
  if(!validSeries(id))return {saved:false,changed:0};
  try{
    const store=globalThis.localStorage;
    const prior=indexFrom(store.getItem(storagePrefix+id));
    for(const [key,n] of cache.get(id)??[]){
      if(volatile.has(id))prior.set(key,Math.max(prior.get(key)??0,n));
    }
    let changed=0;
    for(const [key,n] of entries){
      if(typeof key!=='string'||!/^[a-z0-9]{1,100}$/.test(key)||!Number.isInteger(n)||n<1||n>maxCopies)throw new Error('Invalid count');
      if(n>(prior.get(key)??0)){prior.set(key,n);changed++;}
    }
    if(!changed&&!volatile.has(id))return {saved:true,changed:0};
    if(prior.size>80)throw new Error('Series storage limit exceeded');
    store.setItem(storagePrefix+id,JSON.stringify([...prior]));
    cache.set(id,prior);
    volatile.delete(id);
    globalThis.dispatchEvent?.(new CustomEvent(checklistChanged,{detail:{id,saved:true}}));
    return {saved:true,changed};
  }catch{return {saved:false,changed:0};}
}
