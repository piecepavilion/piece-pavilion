/* Homepage Penny Shop shelf examples. Display-only; no cart or inventory writes. */
(() => {
  "use strict";
  const mount=document.querySelector(".pp-penny-home");
  if(!mount)return;
  const cards=[...mount.querySelectorAll("[data-penny-home-band]")];
  const caption=mount.querySelector(".pp-penny-caption");
  const cart=()=>window.ppCartItems;
  const lotPattern=/^\d{4,15}$/,noPattern=/^[a-z0-9][a-z0-9._+-]{0,63}$/i;
  function unique(rows){const out=new Map();for(const r of rows){if(!r||!lotPattern.test(String(r.lot)))continue;const lot=String(r.lot);out.set(lot,out.has(lot)?null:r);}return out;}
  function joinInventory(finder,stock,now=Date.now()){
    if(!Array.isArray(finder?.items)||finder.items.length!==finder.count||!Array.isArray(stock?.rows)||stock.version!==1)throw Error("Invalid inventory");
    const observed=Date.parse(stock.observedAt);if(!Number.isFinite(observed)||observed>now+300000||now-observed>86400000)throw Error("Inventory unavailable");
    const live=unique(stock.rows),catalog=unique(finder.items),rows=[];
    for(const [lot,r] of live){const f=catalog.get(lot);
      if(!r||!f||f.type!=="PART"||!noPattern.test(String(r.no))||typeof f.name!=="string"||!f.name.trim()||String(f.no)!==String(r.no)||r.color!==f.color||r.cond!==f.cond||!["New","Used"].includes(r.cond)||!Number.isSafeInteger(r.qty)||r.qty<1||!Number.isSafeInteger(f.qty)||f.qty<1||!Number.isSafeInteger(r.cents)||r.cents<1||Math.round(Number(f.price)*100)!==r.cents)continue;
      const colorId=String(f.color_id??"");if(!/^[1-9]\d{0,4}$/.test(colorId))continue;
      rows.push({lot,no:String(r.no),name:f.name.trim(),color:r.color,cond:r.cond,qty:r.qty,cents:r.cents,price:r.cents/100,img:"https://img.bricklink.com/ItemImage/PN/"+colorId+"/"+encodeURIComponent(r.no)+".png"});
    }return{rows,observed};
  }
  function shelf(c){return Number.isSafeInteger(c)&&c>=1&&c<=50?(c<=10?1:c<=25?2:3):0;}
  function score(r){const q=Math.min(r.qty,30)/10;return (/pattern|printed|flower|plant|animal|utensil|accessor|food/i.test(r.name)?20:/brick|plate|tile/i.test(r.name)?8:5)+q;}
  function picks(rows,cart,failedImages=new Set()){
    if(cart?.offerPricingStatus?.()!=="ready")return [];
    const eligible=rows.filter(r=>!failedImages.has(r.img)).map(r=>({...r,display:cart.activeOfferCents(r)??r.cents})).filter(r=>shelf(r.display)).sort((a,b)=>score(b)-score(a)||b.qty-a.qty||a.display-b.display);
    return [1,2,3].map(band=>{
      const set=eligible.filter(r=>shelf(r.display)===band);
      const first=set[0],second=set.find(r=>first&&r.no!==first.no&&r.cond!==first.cond)||set.find(r=>first&&r.no!==first.no);
      return [first,second].filter(Boolean);
    });
  }
  let rows=[],observed=0,pending=null,signature="";
  const failedImages=new Set();
  function paint(){
    const selection=observed&&Date.now()-observed<=86400000?picks(rows,cart(),failedImages):[];
    const next=selection.map(group=>group.map(r=>r.lot+":"+r.display).join(",")).join("|");
    if(next===signature)return;signature=next;
    cards.forEach((card,index)=>{
      const area=card.querySelector(".pp-penny-examples"),items=selection[index]||[];
      const children=items.map(r=>{const box=document.createElement("div");box.className="pp-penny-example";
        const image=document.createElement("img");image.alt=r.name+" ("+r.color+", "+r.cond+")";image.loading="lazy";image.decoding="async";image.addEventListener("error",()=>{image.hidden=true;failedImages.add(r.img);if(image.isConnected)paint();},{once:true});image.src=r.img;
        const price=document.createElement("span");price.className="pp-penny-price";price.textContent=r.display+"¢";price.title="Estimated price; confirm on BrickLink";
        const name=document.createElement("span");name.className="pp-penny-name";name.textContent=r.name;name.title=[r.color,r.cond,r.no].join(" · ");
        box.append(image,price,name);return box;});
      area.replaceChildren(...children);area.hidden=!children.length;
    });
    caption.hidden=!selection.some(group=>group.length);
  }
  async function refresh(full=false){
    if(pending)return pending;
    if(!cart()?.loadOffers)return;
    pending=(async()=>{try{
      const offers=cart().loadOffers();
      if(full||!rows.length){
        const get=async p=>{const response=await fetch(p,{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout?.(8000)});if(!response.ok)throw Error("Inventory unavailable");return response.json();};
        const [f,s]=await Promise.all([get("/finder-data.json"),get("/cart/stock.json"),offers]);
        const next=joinInventory(f,s);rows=next.rows;observed=next.observed;
      }else await offers;
    }catch(_){rows=[];observed=0;}finally{pending=null;paint();}})();
    return pending;
  }
  function start(){refresh(true);setInterval(()=>{if(!document.hidden)paint();},1000);setInterval(()=>{if(!document.hidden)refresh(false);},30000);setInterval(()=>{if(!document.hidden)refresh(true);},120000);window.addEventListener("pageshow",()=>{if(!document.hidden)refresh(true);});document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh(true);});}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
