// Home's daily pick shares the scanner's existing Eastern-date calendar.
import { itemOfDayCalendar, itemOfDayDateKey } from '/minifigure-scan/item-of-day.mjs?v=20261231-home';
const MAX_AGE_MS = 6 * 60 * 60 * 1000;
const COLOR = {"0":"","1":"White","2":"Tan","3":"Yellow","5":"Red","7":"Blue","9":"Light Gray","11":"Black","18":"Trans-Neon Orange","71":"Magenta","150":"Medium Nougat"};
const EXPECTED_CONDITION = {
  "557371871":"Used","554160907":"Used","534214154":"New","565310368":"Used","552309920":"New","557387609":"Used","551324958":"Used","574019282":"New","506208804":"New","549887849":"Used","562086687":"Used","514297207":"New","530342257":"New","557196710":"Used","552309783":"New","537443423":"New","544725294":"New","572993596":"New","525192318":"New","506267390":"New","546759380":"New","554054583":"Used","557381694":"Used","534213727":"New","555901762":"Used","557388642":"Used","548448763":"New","501020129":"New","555505837":"Used","538629147":"New","551785396":"New","506208024":"New","520394101":"Used","552309915":"New","557189702":"Used","534214356":"New","557380847":"Used","570825411":"New","512131599":"New","574504163":"New","544726367":"New","530474695":"New","568783341":"Used","530342677":"New","554054561":"Used","534214233":"New","551269757":"New","556227703":"Used","543191733":"Used"
};
const dateFormat=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric'});
export function resolveDailyPick(now, stock, calendar=itemOfDayCalendar) {
  const date=itemOfDayDateKey(now), pick=calendar[date];
  if (!pick || !Array.isArray(stock?.rows) || stock?.version!==1) return null;
  const observed=Date.parse(stock.observedAt);
  if (!Number.isFinite(observed) || observed>+now+60000 || +now-observed>MAX_AGE_MS) return null;
  const [name,lot,photo]=pick;
  const match=/^(?:PN|MN|GN)\/([0-9]+)\/([a-zA-Z0-9-]+)\.png$/.exec(photo);
  if (!match || !(match[1] in COLOR) || !EXPECTED_CONDITION[lot]) return null;
  const exact=stock.rows.filter(row=>String(row.lot)===lot);
  if (exact.length!==1) return null;
  const row=exact[0];
  if (row.no!==match[2] || row.color!==COLOR[match[1]] || row.cond!==EXPECTED_CONDITION[lot] ||
      !Number.isSafeInteger(row.qty) || row.qty<1 || !Number.isSafeInteger(row.cents) || row.cents<1) return null;
  return {date,name,lot,photo,row};
}
function initialize(card){
  const date=card.querySelector('[data-daily-date]'), visual=card.querySelector('[data-daily-image]'),
    img=visual?.querySelector('img'), empty=visual?.querySelector('[data-daily-empty]'),
    title=card.querySelector('[data-daily-title]'), copy=card.querySelector('[data-daily-info]'),
    cta=card.querySelector('[data-daily-link]');
  if(!date||!visual||!img||!empty||!title||!copy||!cta)return;
  let stock=null, lastFetch=0, loading=false, signature='', brokenPhoto='';
  const inventory='/parts/';
  function fallback(message){
    title.textContent='Discover a new favorite';
    copy.textContent=message;
    visual.href=inventory;
    cta.href=inventory;
    cta.textContent='Explore our inventory';
    visual.removeAttribute('target');visual.removeAttribute('rel');
    cta.removeAttribute('target');cta.removeAttribute('rel');
    img.hidden=true;empty.hidden=false;
    img.onload=null;img.onerror=null;
    img.removeAttribute('src');img.alt='';
  }
  function render(now=new Date()){
    date.textContent=dateFormat.format(now).toUpperCase();
    const pick=resolveDailyPick(now,stock), key=pick?pick.date+'|'+pick.lot+'|'+pick.row.cond+'|'+pick.row.color:'fallback|'+itemOfDayDateKey(now);
    if(key===signature)return;
    signature=key;
    if(!pick){fallback('Browse more finds from our store.');return;}
    const {name,lot,photo,row}=pick;
    if(brokenPhoto===photo){fallback('Browse more finds from our store.');return;}
    const href='https://store.bricklink.com/PiecePavilion?itemID='+lot;
    title.textContent=name;
    copy.textContent=[row.cond,row.color,'#'+row.no].filter(Boolean).join(' · ')+' — One daily find from our store.';
    visual.href=href;visual.target='_blank';visual.rel='noopener noreferrer';
    cta.href=href;cta.target='_blank';cta.rel='noopener noreferrer';cta.textContent='View on BrickLink ↗';
    img.hidden=true;empty.hidden=false;img.alt=name;
    img.onload=()=>{if(signature!==key)return;img.hidden=false;empty.hidden=true;};
    img.onerror=()=>{if(signature!==key)return;brokenPhoto=photo;fallback('Browse more finds from our store.');};
    img.src='https://img.bricklink.com/ItemImage/'+photo;
    if(img.complete&&img.naturalWidth>0){img.hidden=false;empty.hidden=true;}
  }
  async function refresh(){
    if(loading)return;
    loading=true;lastFetch=Date.now();
    try {
      const response=await fetch('/cart/stock.json',{cache:'no-store'});
      if(!response.ok)throw new Error('Stock unavailable');
      stock=await response.json();
    } catch {
      // Retain a previously verified snapshot only until its six-hour freshness window expires.
    } finally {loading=false;render();}
  }
  function tick(){
    render();
    if(Date.now()-lastFetch>=2*60*1000)refresh();
  }
  render();refresh();
  setInterval(tick,1000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){render();refresh();}});
}
if(typeof document!=='undefined'){
  const card=document.getElementById('pp-home-daily');
  if(card)initialize(card);
}
