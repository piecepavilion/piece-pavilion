import {dailyFigures} from './daily-figures.mjs?v=2';
const cleanName=(value)=>String(value??'').replace(/&#(x[0-9a-f]+|[0-9]+);|&(amp|quot|apos|lt|gt|nbsp);/gi,(raw,n,k)=>{
  if(k)return ({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '})[k.toLowerCase()]??raw;
  const c=/^x/i.test(n)?parseInt(n.slice(1),16):Number(n);
  return Number.isInteger(c)&&c>31&&c<=0x10ffff&&!(c>=0xd800&&c<=0xdfff)?String.fromCodePoint(c):raw;
});
const lotRE=/^[1-9]\d{0,15}$/;
const store='https://store.bricklink.com/PiecePavilion?itemID=';
const feed='/featured/overrides.json?surface=minifig-scan';
const catalogTypes={MINIFIG:'M',PART:'P',SET:'S'};
const noRE=/^[A-Za-z0-9][A-Za-z0-9.*/+-]{0,63}$/;
function valid(card){
  const listed=typeof card?.lot==='string'&&lotRE.test(card.lot);
  const catalog=card?.catalog&&Object.hasOwn(catalogTypes,card.catalog.type)&&typeof card.catalog.no==='string'&&noRE.test(card.catalog.no);
  return (listed||catalog)&&typeof card.name==='string'&&!!card.name.trim()&&card.name.length<=240;
}
function destination(row){
  if(lotRE.test(row.lot??''))return store+row.lot;
  const base=new URL('https://www.bricklink.com/v2/catalog/catalogitem.page');
  base.searchParams.set(catalogTypes[row.catalog.type],row.catalog.no);
  return base.href;
}
function photoCandidates(row){
  const proxy=feed+'&photo='+encodeURIComponent(row.lot||'catalog-'+row.catalog.type+'-'+row.catalog.no);
  try{
    const u=new URL(row.image);
    if(u.origin!=='https://img.bricklink.com'||u.username||u.password||u.search||u.hash)return [proxy];
    const knownName='[A-Za-z0-9._%*+\\-]+';
    const ext='(?:png|jpe?g|gif|webp)';
    if(new RegExp('^/ItemImage/[A-Z]+/\\d+/'+knownName+'\\.'+ext+'$','i').test(u.pathname))return [u.href,proxy];
    const legacy=new RegExp('^/([SMIPGBCOU])(?:L)?/('+knownName+')\\.'+ext+'$','i').exec(u.pathname);
    if(legacy){
      const [,type,item]=legacy;
      const direct=type.toUpperCase()==='P'?[]:['https://img.bricklink.com/ItemImage/'+type.toUpperCase()+'N/0/'+item+'.png'];
      return [...direct,u.href,proxy];
    }
  }catch{}
  return [proxy];
}
export async function mountScanCarousel(root){
  const card=root.querySelector('a');
  const image=root.querySelector('img');
  const title=root.querySelector('figcaption');
  const catalogLink=root.querySelector('.featured-catalog-link');
  const credit=document.getElementById('scan-featured-credit');
  const easternDay=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'numeric',day:'numeric'});
  let slides=[], shown=null;
  function hide(){root.hidden=true;if(credit)credit.hidden=true;}
  function showToday(){
    const parts=Object.fromEntries(easternDay.formatToParts(new Date()).map(({type,value})=>[type,value]));
    const day=Math.floor(Date.UTC(+parts.year,+parts.month-1,+parts.day)/86400000);
    const date=new Date(day*86400000).toISOString().slice(0,10);
    const pick=dailyFigures[date];
    const row=pick?{name:pick[0],catalog:{type:pick[2]?'SET':'MINIFIG',no:pick[2]||pick[1]}}:slides[day%slides.length];
    if(!row){hide();return;}
    const href=destination(row);
    if(shown?.href!==href || shown?.photoSrc!==row.photoSrc || shown?.name!==row.name){
      card.href=href;
      image.hidden=!row.photoSrc;
      if(row.photoSrc)image.src=row.photoSrc;
      else image.removeAttribute('src');
      if(catalogLink)catalogLink.hidden=!pick;
      title.textContent=cleanName(row.name);
      shown={href,photoSrc:row.photoSrc,name:row.name};
    }
    root.hidden=false;if(credit)credit.hidden=false;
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
        for(const src of photoCandidates(row)){
          try{
            const img=new Image();img.src=src;await img.decode();
            if(img.naturalWidth>=24&&img.naturalHeight>=24)return {...row,photoSrc:src};
          }catch{}
        }
        return null;
      }));
      slides=checked.filter(Boolean);
      showToday();
    }catch{slides=[];showToday();}
    finally{refreshing=false;}
  }
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){showToday();void update();}
  });
  showToday();
  void update();
  setInterval(()=>{if(!document.hidden)showToday();},1000);
  setInterval(()=>{if(!document.hidden)void update();},15*60*1000);
}
const root=document.getElementById('scan-featured');
if(root)void mountScanCarousel(root);
