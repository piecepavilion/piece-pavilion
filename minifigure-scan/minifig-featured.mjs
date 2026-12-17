const lotRE=/^[1-9]\d{0,15}$/;
const store='https://store.bricklink.com/PiecePavilion?itemID=';
const feed='/featured/overrides.json?surface=minifig-scan';
function valid(card){
  return typeof card?.lot==='string'&&lotRE.test(card.lot)&&typeof card.name==='string'&&!!card.name.trim()&&card.name.length<=240;
}
const photo=row=>{
  try{
    const u=new URL(row.image);
    if(u.origin==='https://img.bricklink.com'&&!u.username&&!u.password&&!u.search&&!u.hash&&
       /^\/ItemImage\/[A-Z]+\/\d+\/[A-Za-z0-9._%*+\-]+\.(?:png|jpe?g|gif|webp)$/i.test(u.pathname))return u.href;
  }catch{}
  return feed+'&photo='+row.lot;
};
export async function mountScanCarousel(root){
  const card=root.querySelector('a');
  const image=root.querySelector('img');
  const title=root.querySelector('figcaption');
  const dots=root.querySelector('[data-pages]');
  const credit=document.getElementById('scan-featured-credit');
  function hide(){root.hidden=true;if(credit)credit.hidden=true;active=false;}
  let slides=[],position=0,active=false,timer,paused=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function show(i){
    position=(i+slides.length)%slides.length;
    const row=slides[position];
    card.href=store+row.lot;
    image.src=photo(row);
    title.textContent=row.name;
    [...dots.children].forEach((node,j)=>node.setAttribute('aria-pressed',String(j===position)));
  }
  function autoplay(){
    clearInterval(timer);
    if(active&&slides.length>1&&!reduced.matches&&!paused&&!root.matches(':hover,:focus-within')&&!document.hidden)
      timer=setInterval(()=>show(position+1),6500);
  }
  let refreshing=false;
  async function update(){
    if(refreshing)return;
    refreshing=true;
    try{
      const r=await fetch(feed,{cache:'no-store',signal:AbortSignal.timeout(8000)});
      if(!r.ok)throw Error();
      const data=await r.json();
      const candidates=Array.isArray(data.items)?data.items.slice(0,5).filter(valid):[];
      const checked=await Promise.all(candidates.map(async row=>{
        try{const img=new Image();img.src=photo(row);await img.decode();return img.naturalWidth>=24&&img.naturalHeight>=24?row:null;}catch{return null;}
      }));
      slides=checked.filter(Boolean);
      if(!slides.length){hide();autoplay();return;}
      dots.replaceChildren(...(slides.length>1?slides.map((_,i)=>{
        const button=document.createElement('button');button.type='button';
        button.setAttribute('aria-label','Show featured item '+(i+1)+' of '+slides.length);
        button.addEventListener('click',()=>{paused=true;show(i);autoplay();});
        return button;
      }):[]));
      show(Math.min(position,slides.length-1));
      root.hidden=false;if(credit)credit.hidden=false;active=true;autoplay();
    }catch{hide();autoplay();}
    finally{refreshing=false;}
  }
  for(const ev of ['mouseenter','mouseleave','focusin','focusout'])root.addEventListener(ev,()=>setTimeout(autoplay,0));
  reduced.addEventListener('change',autoplay);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){hide();void update();}
    autoplay();
  });
  await update();
  setInterval(()=>{if(!document.hidden)void update();},15*60*1000);
}
const root=document.getElementById('scan-featured');
if(root)void mountScanCarousel(root);
