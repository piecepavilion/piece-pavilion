import {scannerDay,categoryOrder,archive} from './figures-model.mjs?v=20261216-12';
import {attachChecklist, resetChecklistViews} from './series-checklists.mjs?v=20261229-collection-stars';
import {checklistChanged} from './collection.mjs?v=2';
const by=id=>document.getElementById(id);
const el=(t,s)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;return n;};
// Categories matched to BrickLink's public Collectible Minifigures catalog tree.
const catalogPaths=Object.freeze({"71000":"746.792","71001":"746.796","71002":"746.799","71004":"746.804","71005":"746.807.1174","71007":"746.823","71008":"746.833","71009":"746.807.849","71010":"746.857","71011":"746.871","71012":"746.878.1170","71013":"746.883","71014":"746.879","71017":"746.768.892.1175","71018":"746.907","71019":"746.920","71020":"746.768.892.1173","71021":"746.959","71022":"746.227.1194","71023":"746.971","71024":"746.878.1035","71025":"746.1058","71026":"746.768.1075","71027":"746.1089","71028":"746.227.1195","71029":"746.1129","71030":"746.1144","71031":"746.768.1159","71032":"746.1199","71033":"746.1226","71034":"746.1241","71037":"746.1248","71038":"746.878.1263","71039":"746.768.1274","71045":"746.1288","71046":"746.1299","71047":"746.1296","71048":"746.1318","71050":"746.768.1322","71051":"746.1357","71052":"746.1380","71053":"746.1384","8683":"746.753","8684":"746.754","8803":"746.758","8804":"746.760","8805":"746.765","8827":"746.770","8831":"746.774","8833":"746.784","8909":"746.785"});
function catalogURL(id){
  return Object.hasOwn(catalogPaths,id)
    ? 'https://www.bricklink.com/catalogList.asp?catType=S&catString='+catalogPaths[id]
    : 'https://www.bricklink.com/v2/search.page?q='+encodeURIComponent(id)+'#T=S';
}
// Use the same public store inventory snapshot as the storefront. BrickLink
// handles current availability at the destination; never expose private lot data.
const stockCategories = new Set(['Collectible Minifigures']);
let inStock=new Set();
function collectStock(items){
  const available=new Set();
  for(const p of items){
    if(!p||!['SET','MINIFIG'].includes(p.type)||!stockCategories.has(p.cat)||!(Number(p.qty)>0))continue;
    const no=String(p.no??'');
    const name=String(p.name??'');
    const waveBox=/^(\d{4,5})-\d+$/.exec(no)?.[1];
    if(waveBox&&Object.hasOwn(catalogPaths,waveBox)){available.add(waveBox);continue;}
    // Loose figures sometimes use a theme-specific ID (e.g. tlm148).
    const seriesLabel=name.replace(/\s+\((?:Minifigure Only|Complete)[^)]*\)\s*$/i,'').split(',').at(-1).trim().toLowerCase();
    const namedWave=archive.find(w=>!w.number&&Object.hasOwn(catalogPaths,w.id)&&w.name.toLowerCase()===seriesLabel);
    if(namedWave){available.add(namedWave.id);continue;}
    const series=/^series\s+(\d{1,2})$/i.exec(seriesLabel)?.[1];
    if(series){const w=Object.entries(seriesBoxes).find(([,n])=>n===Number(series))?.[0];if(w)available.add(w);}
    if(/^(colshr|colshrek)/i.test(no))available.add('71053');
    if(/^coltm/i.test(no))available.add('71033');
  }
  return available;
}
const seriesBoxes={"8683":1,"8684":2,"8803":3,"8804":4,"8805":5,"8827":6,"8831":7,"8833":8,"71000":9,"71001":10,"71002":11,"71007":12,"71008":13,"71010":14,"71011":15,"71013":16,"71018":17,"71021":18,"71025":19,"71027":20,"71029":21,"71032":22,"71034":23,"71037":24,"71045":25,"71046":26,"71048":27,"71051":28,"71052":29,"71054":30};
function shopURL(id) {
  const path=Object.hasOwn(catalogPaths,id)?catalogPaths[id]:null;
  // Include both Sets and Minifigures by leaving itemType unspecified.
  return path?`https://store.bricklink.com/PiecePavilion#/shop?o={%22catID%22:%22${path}%22,%22showHomeItems%22:0}`:null;
}
function setWaveLink(link) {
  const id=link.dataset.seriesId;
  const label=link.dataset.seriesName;
  const local=inStock.has(id)?shopURL(id):null;
  link.href=local||catalogURL(id);
  link.setAttribute('aria-label',local?label+' in stock at Piece Pavilion on BrickLink (opens in a new tab)':label+' on BrickLink (opens in a new tab)');
  const badge=link.querySelector('.cmf-in-stock');
  if(local&&!badge){const chip=el('span','★ In stock');chip.className='cmf-in-stock';chip.setAttribute('aria-hidden','true');link.append(chip);}
  if(!local&&badge)badge.remove();
}
let loadingStock=false;
async function refreshStock(){
  if(loadingStock)return;
  loadingStock=true;
  try{
    const res=await fetch('/finder-data.json',{cache:'no-cache',signal:AbortSignal.timeout(6500)});
    const data=res.ok?await res.json():null;
    inStock=collectStock(Array.isArray(data?.items)?data.items:[]);
  }catch{inStock=new Set();}
  finally{loadingStock=false;}
  for(const link of document.querySelectorAll('#figure-groups a[data-series-id]'))setWaveLink(link);
}

const cartoonIds=['71030','71053','71005','71009','71033'];
const fantasyGroups=[
  ['Marvel & Superman',['71031','71039','71050','71026']],
  ['Harry Potter and D&D',['71022','71028','71047']],
];
const halloweenId='71010';
const wideLayout=window.matchMedia('(min-width:1040px)');
const activePanel=by('active-series-panel'), activeBody=by('active-series-body');
const activeClose=by('active-series-close');
let activeSeries=null, activeList=null;
function updateActiveSeriesHeading(){
  if(!activeSeries)return;
  const title=activeSeries.querySelector('.series-checklist-title');
  by('active-series-title').textContent=title?.firstChild?.textContent?.trim()||'Collection checklist';
  by('active-series-count').textContent=activeSeries.querySelector('.series-checklist-count')?.textContent||'';
}
function returnSeriesPanel(){
  if(activeSeries&&activeList)activeSeries.append(activeList);
  activeSeries=null;activeList=null;
  activePanel.hidden=true;
}
function visibleSeries(series){
  if(!series?.open)return false;
  for(let parent=series.parentElement;parent&&parent.id!=='figure-groups';parent=parent.parentElement){
    if(parent.tagName==='DETAILS'&&!parent.open)return false;
  }
  return true;
}
function scrollSeriesIntoView(element,block='start'){
  element.scrollIntoView({block,behavior:'instant'});
  const header=document.querySelector('.ppn-standalone, #site-header');
  const clearance=Math.max(0,header?.getBoundingClientRect().bottom||0)+12;
  const top=element.getBoundingClientRect().top;
  if(top<clearance)window.scrollBy({top:top-clearance,behavior:'instant'});
}
function showSeriesInMiddle(series,scroll=false){
  if(!wideLayout.matches||!visibleSeries(series))return;
  if(activeSeries===series){updateActiveSeriesHeading();return;}
  const list=series.querySelector('.series-checklist-body');
  if(!list)return;
  if(activeSeries){
    const previous=activeSeries;
    returnSeriesPanel();
    previous.open=false;
  }
  activeSeries=series;activeList=list;
  activeBody.append(list);
  updateActiveSeriesHeading();
  activePanel.hidden=false;
  if(scroll)requestAnimationFrame(()=>{if(activeSeries===series&&!activePanel.hidden)scrollSeriesIntoView(activePanel,'nearest');});
}
function seriesDisclosureChanged(series){
  if(series.open)showSeriesInMiddle(series,true);
  else if(activeSeries===series)returnSeriesPanel();
}
activeClose.addEventListener('click',()=>{
  if(!activeSeries)return;
  const series=activeSeries, summary=series.firstElementChild;
  series.open=false;returnSeriesPanel();
  requestAnimationFrame(()=>summary?.focus({preventScroll:true}));
});
wideLayout.addEventListener('change',()=>{
  if(!wideLayout.matches){returnSeriesPanel();return;}
  const series=[...by('figure-groups').querySelectorAll('.series-checklist[open]')].find(visibleSeries);
  if(series)showSeriesInMiddle(series);
});
window.addEventListener(checklistChanged,updateActiveSeriesHeading);
window.addEventListener('storage',updateActiveSeriesHeading);

function archiveGroup(label,expanded,key=label){
  const group=el('details');
  group.dataset.key=key;
  group.open=expanded.has(key);
  group.dataset.collectionGroup='';
  const summary=el('summary',label);
  const star=el('span',' ★');star.className='collection-star group-collection-star';star.hidden=true;star.setAttribute('role','img');star.setAttribute('aria-label','Contains collected figures');
  summary.append(star);group.append(summary);
  group.addEventListener('toggle',()=>{
    if(!group.open&&activeSeries&&group.contains(activeSeries)){activeSeries.open=false;returnSeriesPanel();}
  });
  return group;
}
function waveList(waves,expanded,category){
  const list=el('ul');
  list.className='series-catalog-list';
  for(const w of waves){
    const item=el('li');
    // Keep two disclosure states for Series 14, but one collection keyed by its wave ID.
    const viewKey='checklist:'+w.id+(w.id===halloweenId&&category==='Series 11–20'?':numbered':'');
    const checklist=attachChecklist(w,expanded.has(viewKey));
    if(checklist){checklist.dataset.key=viewKey;checklist.dataset.waveId=w.id;checklist.addEventListener('toggle',()=>seriesDisclosureChanged(checklist));}
    const link=el('a',checklist?'View on BrickLink ↗':w.name);
    link.href=catalogURL(w.id);
    link.target='_blank';
    link.rel='noopener noreferrer';
    link.dataset.seriesId=w.id;
    link.dataset.seriesName=w.name;
    setWaveLink(link);
    if(checklist)item.append(checklist);
    item.append(link);
    list.append(item);
  }
  return list;
}
function refreshGroupCollectionStars() {
  const root=by('figure-groups');
  if(!root)return;
  for(const group of root.querySelectorAll('[data-collection-group]')){
    const star=group.firstElementChild?.querySelector('.group-collection-star');
    if(star)star.hidden=!group.querySelector('.series-checklist[data-has-collected="true"]');
  }
}
window.addEventListener(checklistChanged,refreshGroupCollectionStars);
window.addEventListener('storage',refreshGroupCollectionStars);
const picker=by('series-jump');
function refreshPicker(root,available){
  if(!picker)return;
  const ids=new Set([...root.querySelectorAll('.series-checklist[data-wave-id]')].map(node=>node.dataset.waveId));
  const options=available.filter(w=>ids.has(w.id)).sort((a,b)=>
    (seriesBoxes[a.id]??99)-(seriesBoxes[b.id]??99)||a.name.localeCompare(b.name));
  picker.replaceChildren(new Option('Choose a series',''),...options.map(w=>{
    const n=seriesBoxes[w.id];
    const label=n&&!w.name.startsWith('Series '+n+' ')&&w.name!=='Series '+n
      ? 'Series '+n+' · '+w.name : w.name;
    return new Option(label,w.id);
  }));
  by('series-jump-control').hidden=!options.length;
}
picker?.addEventListener('change',()=>{
  const id=picker.value;
  picker.value='';
  if(!id)return;
  const details=[...by('figure-groups').querySelectorAll('.series-checklist[data-wave-id]')];
  const target=details.find(node=>node.dataset.waveId===id);
  if(!target)return;
  for(const node of details)if(node!==target)node.open=false;
  for(let parent=target.parentElement;parent&&parent.id!=='figure-groups';parent=parent.parentElement){
    if(parent.tagName==='DETAILS')parent.open=true;
  }
  target.open=true;
  if(wideLayout.matches)showSeriesInMiddle(target);
  const summary=target.firstElementChild;
  requestAnimationFrame(()=>{
    if(activeSeries===target&&!activePanel.hidden){
      activeClose.focus({preventScroll:true});
      scrollSeriesIntoView(activePanel);
    }else{
      summary.focus({preventScroll:true});
      scrollSeriesIntoView(summary);
    }
  });
});
let last;
function render(now=new Date()){
  const today=scannerDay(now);
  if(last===today.day)return;
  const rollover=last!==undefined&&today.current.id==='71054';
  const current=by('current-name');
  const media=by('current-series-media');
  const title=today.current.name+' · #'+today.current.id;
  if(today.current.id==='71053'){
    const link=el('a',title);
    link.className='current-series-shop';
    link.href='https://store.bricklink.com/PiecePavilion#/shop?o=%7B%22sort%22:9,%22desc%22:1,%22itemType%22:%22S%22,%22catID%22:%22746.1384%22,%22showHomeItems%22:0%7D';
    link.target='_blank';
    link.rel='noopener noreferrer';
    link.setAttribute('aria-label',title+' in the Piece Pavilion BrickLink store (opens in a new tab)');
    const image=el('img');
    image.src='./shrek-checklist-71053.jpg';
    image.width=455;
    image.height=603;
    image.alt='Printed Shrek Series checklist showing all 12 characters';
    image.decoding='async';
    image.className='current-series-photo';
    media?.replaceChildren(image);
    current.replaceChildren(link);
  }else{
    media?.replaceChildren();
    current.textContent=title;
  }
  if(!last||rollover){
    const root=by('figure-groups');
    const expanded=new Set([...root.querySelectorAll('details[open]')].map(e=>e.dataset.key));
    returnSeriesPanel();
    resetChecklistViews();
    const byId=new Map(today.available.map(w=>[w.id,w]));
    const pick=ids=>ids.map(id=>byId.get(id)).filter(Boolean);
    const namedIds=new Set([...cartoonIds,...fantasyGroups.flatMap(([,ids])=>ids),halloweenId]);
    const groups=categoryOrder.flatMap(category=>{
      if(category==='Special Series'){
        const cartoons=archiveGroup('Cartoon Favorites',expanded);
        cartoons.append(waveList(pick(cartoonIds),expanded));
        const fantasy=archiveGroup('Fantasy & Heroes',expanded);
        for(const [label,ids] of fantasyGroups){
          const subgroup=archiveGroup(label,expanded,'Fantasy & Heroes#'+label);
          subgroup.append(waveList(pick(ids),expanded));
          fantasy.append(subgroup);
        }
        const random=archiveGroup('Random',expanded);
        const extras=today.available.filter(w=>w.groups.includes(category)&&!namedIds.has(w.id));
        random.append(waveList(extras,expanded));
        return extras.length?[cartoons,fantasy,random]:[cartoons,fantasy];
      }
      const group=archiveGroup(category,expanded);
      const visible=today.available.filter(w=>w.groups.includes(category)&&(w.id!==halloweenId||category==='Series 11–20'));
      if(category==='Other & Sports')visible.push(...pick([halloweenId]));
      group.append(waveList(visible,expanded,category));
      return [group];
    });
    root.replaceChildren(...groups);
    refreshGroupCollectionStars();
    refreshPicker(root,today.available);
    if(wideLayout.matches){const open=[...root.querySelectorAll('.series-checklist[open]')].find(visibleSeries);if(open)showSeriesInMiddle(open);}
  }
  last=today.day;
}
render();
void refreshStock();
window.setInterval(()=>{if(!document.hidden)void refreshStock();},600000);
window.setInterval(render,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)render();});
