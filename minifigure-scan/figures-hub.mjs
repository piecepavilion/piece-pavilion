import {scannerDay,categoryOrder} from './figures-model.mjs?v=20261216-12';
const by=id=>document.getElementById(id);
const el=(t,s)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;return n;};
// Categories matched to BrickLink's public Collectible Minifigures catalog tree.
const catalogPaths=Object.freeze({"71000":"746.792","71001":"746.796","71002":"746.799","71004":"746.804","71005":"746.807.1174","71007":"746.823","71008":"746.833","71009":"746.807.849","71010":"746.857","71011":"746.871","71012":"746.878.1170","71013":"746.883","71014":"746.879","71017":"746.768.892.1175","71018":"746.907","71019":"746.920","71020":"746.768.892.1173","71021":"746.959","71022":"746.227.1194","71023":"746.971","71024":"746.878.1035","71025":"746.1058","71026":"746.768.1075","71027":"746.1089","71028":"746.227.1195","71029":"746.1129","71030":"746.1144","71031":"746.768.1159","71032":"746.1199","71033":"746.1226","71034":"746.1241","71037":"746.1248","71038":"746.878.1263","71039":"746.768.1274","71045":"746.1288","71046":"746.1299","71047":"746.1296","71048":"746.1318","71050":"746.768.1322","71051":"746.1357","71052":"746.1380","71053":"746.1384","8683":"746.753","8684":"746.754","8803":"746.758","8804":"746.760","8805":"746.765","8827":"746.770","8831":"746.774","8833":"746.784","8909":"746.785"});
function catalogURL(id){
  return Object.hasOwn(catalogPaths,id)
    ? 'https://www.bricklink.com/catalogList.asp?catType=S&catString='+catalogPaths[id]
    : 'https://www.bricklink.com/v2/search.page?q='+encodeURIComponent(id)+'#T=S';
}
const cartoonIds=['71030','71053','71005','71009','71033'];
const fantasyGroups=[
  ['Marvel & Superman',['71031','71039','71050','71026']],
  ['Harry Potter and D&D',['71022','71028','71047']],
];
const halloweenId='71010';
function archiveGroup(label,expanded,key=label){
  const group=el('details');
  group.dataset.key=key;
  group.open=expanded.has(key);
  group.append(el('summary',label));
  return group;
}
function waveList(waves){
  const list=el('ul');
  list.className='series-catalog-list';
  for(const w of waves){
    const item=el('li');
    const link=el('a',w.name);
    link.href=catalogURL(w.id);
    link.target='_blank';
    link.rel='noopener noreferrer';
    link.dataset.seriesId=w.id;
    link.setAttribute('aria-label',w.name+' on BrickLink (opens in a new tab)');
    item.append(link);
    list.append(item);
  }
  return list;
}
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
    const byId=new Map(today.available.map(w=>[w.id,w]));
    const pick=ids=>ids.map(id=>byId.get(id)).filter(Boolean);
    const namedIds=new Set([...cartoonIds,...fantasyGroups.flatMap(([,ids])=>ids),halloweenId]);
    const groups=categoryOrder.flatMap(category=>{
      if(category==='Special Series'){
        const cartoons=archiveGroup('Cartoon Favorites',expanded);
        cartoons.append(waveList(pick(cartoonIds)));
        const fantasy=archiveGroup('Fantasy & Heroes',expanded);
        for(const [label,ids] of fantasyGroups){
          const subgroup=archiveGroup(label,expanded,'Fantasy & Heroes#'+label);
          subgroup.append(waveList(pick(ids)));
          fantasy.append(subgroup);
        }
        const random=archiveGroup('Random',expanded);
        const extras=today.available.filter(w=>w.groups.includes(category)&&!namedIds.has(w.id));
        random.append(waveList(extras));
        return extras.length?[cartoons,fantasy,random]:[cartoons,fantasy];
      }
      const group=archiveGroup(category,expanded);
      const visible=today.available.filter(w=>w.groups.includes(category)&&w.id!==halloweenId);
      if(category==='Other & Sports')visible.push(...pick([halloweenId]));
      group.append(waveList(visible));
      return [group];
    });
    root.replaceChildren(...groups);
  }
  last=today.day;
}
render();
window.setInterval(render,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)render();});
