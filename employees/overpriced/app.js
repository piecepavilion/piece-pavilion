(() => {
"use strict";
const byId = id => document.getElementById(id);
const category=byId("category"), run=byId("run"), next=byId("next");
const confirmedUsd=byId("confirm-usd");
const status=byId("status"), details=byId("details"), results=byId("results");
const empty=byId("empty"), resultCount=byId("result-count");
const types={S:"Set",P:"Part",M:"Minifigure",G:"Keychain"};
const money = new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:2,maximumFractionDigits:4});
const rotating=new URLSearchParams(location.search).get("mode")==="rotation";
if(rotating)run.textContent="Run this week’s price sweep";
const time = value => new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeStyle:"short",timeZone:"America/New_York"}).format(new Date(value))+" ET";
const nodes=(tag,v,className) => {const n=document.createElement(tag);if(v!=null)n.textContent=v;if(className)n.className=className;return n;};
const entities = str => String(str ?? "").replace(/&(amp|quot|apos|lt|gt|#39|#x27);/gi,(_,e)=>({amp:"&",quot:'"',apos:"'",lt:"<",gt:">","#39":"'","#x27":"'"}[e.toLowerCase()]));
let state, busy=false;
function reset() { state={snapshot:"",next:null,seen:new Map(),checked:0,verified:0,thin:0,unavailable:0}; }
reset();
function rendered(r) {
  const li=nodes("li",null,"result"), head=nodes("h3",entities(r.title)||r.no);
  const type=String(r.type);
  const hasVariant=type==="P"||type==="G";
  const color=/^\d{1,4}$/.test(String(r.color)) ? Number(r.color) : null;
  const item=String(r.no??"");
  const isCatalogItem=/^[A-Za-z0-9][A-Za-z0-9_.+\/-]{0,79}$/.test(item)&&!item.includes("..");
  const colorLabel=hasVariant && color!==null ? (entities(r.colorName)||"BrickLink color "+color) : "";
  const label=[types[type],item,r.condition==="N"?"New":"Used",colorLabel,"Lot "+r.lot,"Qty "+r.qty].filter(Boolean).join(" · ");
  const list=nodes("dl");
  for(const [k,v] of [
    ["Your price",money.format(r.listed)],
    ["Sold averages",money.format(r.avg)+" / "+money.format(r.weighted)],
    ["Above market",r.pct+"% • "+money.format(r.delta)],
    ["Review at",money.format(r.suggested)]
  ]){
    const x=nodes("div");x.append(nodes("dt",k),nodes("dd",v));list.append(x);
  }
  const toolbar=nodes("div",null,"result-links");
  if(isCatalogItem&&(!hasVariant||color!==null)){
    const photo=nodes("img",null,"variant-photo");
    photo.src="/employees/api/inventory/img/"+type+"/"+(hasVariant?color:0)+"/"+encodeURIComponent(item)+".png";
    photo.loading="lazy";photo.width=100;photo.height=80;
    photo.alt=(entities(r.title)||item)+(colorLabel?" in "+colorLabel:"");
    const picture=nodes("figure",null,"variant-picture");picture.append(photo);
    photo.addEventListener("error",()=>{photo.remove();picture.append(nodes("figcaption","Photo unavailable"));},{once:true});
    li.append(picture);
    const guide=nodes("a","BrickLink sold averages");
    const price=new URL("https://www.bricklink.com/catalogPG.asp");
    price.searchParams.set(type,item);
    if(hasVariant)price.searchParams.set("colorID",String(color));
    guide.href=price.href;guide.target="_blank";guide.rel="noopener noreferrer";toolbar.append(guide);
    if(/^\d{1,18}$/.test(String(r.lot))){
      const staff=nodes("a","Open this lot in Staff LEGO Database");
      const exact=new URL("/employees/inventory/",location.origin);
      exact.searchParams.set("lot",String(r.lot));exact.searchParams.set("item",item);
      exact.searchParams.set("kind",type);exact.searchParams.set("condition",r.condition);
      if(hasVariant)exact.searchParams.set("color",String(color));
      staff.href=exact.href;toolbar.append(staff);
    }
  }
  li.append(head,nodes("p",label,"meta"),list,
    nodes("p",r.sales+" sales, "+r.units+" units · guide checked "+time(r.evidenceAt),"fine"),toolbar);
  return li;
}
function show(){
  const rows=[...state.seen.values()].sort((a,b)=>b.delta-a.delta||b.pct-a.pct||String(a.lot).localeCompare(String(b.lot)));
  results.replaceChildren(...rows.map(rendered));
  resultCount.textContent=rows.length?"("+rows.length+")":"";
  empty.hidden=rows.length>0;
  empty.textContent=state.verified>0?"No listings met the review threshold in the checked matches.":(state.checked&&state.unavailable===state.checked?"BrickLink sold-price data was unavailable for the checked matches.":(state.checked?"No matches had enough verified sales for a comparison.":"Start a price check to see results."));
}
async function check(initial) {
  if (!confirmedUsd.checked || busy || (!initial && state.next===null)) return;
  if (initial) {reset();show();details.hidden=true;}
  busy=true;
  run.disabled=true;next.disabled=true;category.disabled=true;confirmedUsd.disabled=true;
  status.classList.remove("error");
  status.textContent="Checking BrickLink sold prices…";
  const endpoint=new URL("/employees/api/partout/overpriced/check",location.origin);
  endpoint.searchParams.set("category",category.value);
  endpoint.searchParams.set("listingCurrency","USD");
  if(rotating)endpoint.searchParams.set("mode","rotation");
  endpoint.searchParams.set("offset",String(initial?0:state.next));
  if (!initial) endpoint.searchParams.set("snapshot",state.snapshot);
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),25000);
  try {
    const response=await fetch(endpoint,{credentials:"same-origin",cache:"no-store",signal:controller.signal,headers:{Accept:"application/json"}});
    if(response.redirected&&new URL(response.url).origin!==location.origin) throw new Error("Your Staff session expired. Sign in to Staff and try again.");
    let data;
    try { data=await response.json(); } catch {
      throw new Error(response.status===401||response.status===403?"Sign in to Staff first.":"The price-check service is not available. No prices were reviewed in this batch.");
    }
    if (!response.ok) {
      if(response.status===409){reset();show();details.hidden=true;}
      throw new Error(typeof data?.error==="string"?data.error:"No prices were reviewed in this batch.");
    }
    if(!Array.isArray(data?.hits)||!data.coverage||data.category!==category.value||!/^[a-f0-9]{24}$/.test(data.snapshot))
      throw new Error("Could not verify the results. No prices from this batch were added.");
    state.snapshot=data.snapshot;
    state.next=data.next;
    state.checked+=data.checked;
    for(const k of ["verified","thin","unavailable"])state[k]+=data.coverage[k];
    for(const r of data.hits)if(types[r.type])state.seen.set(String(r.lot),r);
    status.textContent=rotating?"Quick sweep: "+state.checked+" of "+data.total+" distinct matches checked.":state.checked+" of "+data.total+" distinct matches checked. "+(state.next!==null?"More matches remain.":"End of this review.");
    details.textContent=state.verified+" verified · "+state.thin+" too few sales · "+state.unavailable+" unavailable · Inventory checked "+time(data.asOf)+".";
    const skip=data.skipped;
    if(skip?.setCompleteness||skip?.activeOffers||skip?.invalid)details.textContent+=" Excluded from the store scan: "+skip.setCompleteness+" set condition, "+skip.activeOffers+" promotional price, and "+skip.invalid+" incomplete listings.";
    details.hidden=false;show();
  } catch(err) {
    status.classList.add("error");
    status.textContent=err.name==="AbortError"?"The price check timed out. No prices were reviewed in this batch.":String(err.message);
  } finally {clearTimeout(timer);busy=false;run.disabled=!confirmedUsd.checked;category.disabled=false;confirmedUsd.disabled=false;next.disabled=!confirmedUsd.checked||state.next===null;}
}
confirmedUsd.addEventListener("change",()=>{
  if(busy)return;
  run.disabled=!confirmedUsd.checked;
  if(!confirmedUsd.checked){reset();show();details.hidden=true;next.disabled=true;status.textContent="Confirm U.S. dollars to check listing prices.";}
});
run.addEventListener("click",()=>check(true));
next.addEventListener("click",()=>check(false));
category.addEventListener("change",()=>{reset();show();next.disabled=true;details.hidden=true;status.classList.remove("error");status.textContent="Start a price check for this category.";});
})();
