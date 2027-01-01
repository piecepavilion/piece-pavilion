// Join exact authoritative stock with descriptive metadata, accepting a newly
// added lot only when the recent feed agrees on its lot, item, color, condition,
// quantity and price. The finder catalog may lag a fresh inventory upload.
export function verifiedBannerInventory(finder, stock, latest, now=Date.now()) {
  const stockAt=Date.parse(stock?.observedAt), age=now-stockAt;
  const result=new Map(), recentRows=[];
  if(!Array.isArray(stock?.rows)||!Number.isFinite(age)||age < -300000||age>21600000)return {result,recentRows};
  const exact=new Map(),duplicates=new Set();
  for(const row of stock.rows) {
    const id=String(row?.lot||'');
    if(!/^\d{5,20}$/.test(id))continue;
    if(exact.has(id)){duplicates.add(id);continue;}
    exact.set(id,row);
  }
  const imageTypes={PART:'P',SET:'S',MINIFIG:'M',GEAR:'G',BOOK:'B',INSTRUCTION:'I'};
  const matches=(x,strict)=>{
    const id=String(x?.lot||''),s=exact.get(id),color=String(x?.color_id??'');
    if(!s||duplicates.has(id)||!imageTypes[x?.type]||!/^\d+$/.test(color)||
       typeof x.no!=='string'||!x.no||x.no!==s.no||x.color!==s.color||x.cond!==s.cond||
       !Number.isSafeInteger(s.qty)||s.qty<=0||!Number.isSafeInteger(s.cents)||s.cents<0)return null;
    if(strict&&(x.qty!==s.qty||x.cents!==s.cents))return null;
    const imageColor=x.type==='PART'?color:'0';
    return [id,{...x,qty:s.qty,cents:s.cents,price:s.cents/100,img:'https://img.bricklink.com/ItemImage/'+imageTypes[x.type]+'N/'+imageColor+'/'+encodeURIComponent(x.no)+'.png'}];
  };
  for(const x of Array.isArray(finder?.items)?finder.items:[]){const m=matches(x,false);if(m)result.set(...m);}
  const latestAt=Date.parse(latest?.observedAt);
  if(Array.isArray(latest?.rows)&&Number.isFinite(latestAt)&&latestAt<=stockAt&&latestAt>=now-21600000){
    const recentIds=new Set(),conflicts=new Set();
    for(const x of latest.rows){
      const m=matches(x,true);if(!m)continue;
      const [id,row]=m, prior=result.get(id);
      if(recentIds.has(id)||conflicts.has(id)||(prior&&(prior.type!==row.type||String(prior.color_id)!==String(row.color_id)))){
        result.delete(id);conflicts.add(id);continue;
      }
      recentIds.add(id);result.set(id,row);recentRows.push(x);
    }
    return {result,recentRows:recentRows.filter(x=>!conflicts.has(String(x.lot)))};
  }
  return {result,recentRows};
}
export async function readBannerInventory() {
  async function json(path){try{const r=await fetch(path,{cache:'no-store'});return r.ok?await r.json():null;}catch(_){return null;}}
  const [finder,stock,latest]=await Promise.all([json('/finder-data.json'),json('/cart/stock.json'),json('/new-items/latest.json')]);
  return verifiedBannerInventory(finder,stock,latest);
}

