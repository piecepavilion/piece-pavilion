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
  // Eastern local wall-clock windows: midnight–2am, 2–4am, etc.
  const east=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"numeric",day:"numeric",hour:"numeric",hourCycle:"h23"});
  function rotation(now=Date.now()){
    const parts=Object.fromEntries(east.formatToParts(now).map(p=>[p.type,p.value]));
    return Math.floor(Date.UTC(+parts.year,+parts.month-1,+parts.day,+parts.hour)/7200000);
  }
  function interesting(r){
    if(/pattern|printed|minifigure|animal|bird|fish|dinosaur|food|utensil|accessor|flower|plant|leaf|leaves|weapon|shield|helmet|hair|tool|gem|crystal|skull|instrument|treasure/i.test(r.name))return 2;
    if(/modified|special|decorat|arch|hinge|bar|clip|window|door|wheel|windshield|propeller|flag|fence|technic/i.test(r.name))return 1;
    return 0;
  }
  function hash(s){let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
  function lotUrl(r){return "https://store.bricklink.com/PiecePavilion?itemID="+encodeURIComponent(r.lot);}
  function picks(rows,cart,failedImages=new Set(),now=Date.now()){
    if(cart?.offerPricingStatus?.()!=="ready")return [];
    const slot=rotation(now);
    const eligible=rows.filter(r=>!failedImages.has(r.img)).map(r=>({...r,display:cart.activeOfferCents(r)??r.cents})).filter(r=>shelf(r.display));
    return [1,2,3].map(band=>{
      const set=eligible.filter(r=>shelf(r.display)===band);
      // Select interesting designs first, not dozens of colors of the same piece.
      const byDesign=new Map();
      for(const row of set){if(!byDesign.has(row.no))byDesign.set(row.no,[]);byDesign.get(row.no).push(row);}
      const groups=[...byDesign.values()].sort((a,b)=>hash(a[0].no)-hash(b[0].no)||a[0].no.localeCompare(b[0].no));
      let pool=groups.filter(g=>interesting(g[0])===2);
      if(pool.length<4)pool=[...pool,...groups.filter(g=>interesting(g[0])===1)];
      if(pool.length<4)pool=[...pool,...groups.filter(g=>interesting(g[0])===0)];
      if(!pool.length)return [];
      // Choose adjacent pairs in a stable circular ordering; each next window moves two designs.
      const offset=((slot*2+band*17)%pool.length+pool.length)%pool.length;
      return Array.from({length:Math.min(2,pool.length)},(_,i)=>{
        const variants=pool[(offset+i)%pool.length].sort((a,b)=>hash(a.lot)-hash(b.lot)||a.lot.localeCompare(b.lot));
        return variants[Math.floor(slot/pool.length)%variants.length];
      });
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
      const children=items.map(r=>{const box=document.createElement("a");box.className="pp-penny-example";box.href=lotUrl(r);box.target="_blank";box.rel="noopener noreferrer";box.setAttribute("aria-label",r.name+", "+r.color+", "+r.cond+", estimated "+r.display+" cents. View this exact listing on BrickLink (opens a new tab).");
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
