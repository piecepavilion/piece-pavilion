import {scannerDay,categoryOrder} from './figures-model.mjs';
const by=id=>document.getElementById(id);
const el=(t,s)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;return n;};
const seriesReferences={
  '8683':[['Browse Series 1 on BrickLink','https://www.bricklink.com/CatalogItemInv.asp?S=8683-1']],
  '71053':[
    ['Browse Shrek on BrickLink','https://www.bricklink.com/catalogList.asp?catID=1384&catType=S'],
    ['See the Shrek lineup on LEGO.com','https://www.lego.com/en-us/product/shrek-series-71053'],
  ],
};
function referencesFor(wave){
  const entries=seriesReferences[wave.id];
  if(!entries)return null;
  const list=el('ul');
  for(const [label,href] of entries){
    const item=el('li'), link=el('a',label);
    link.href=href;
    link.target='_blank';
    link.rel='noopener noreferrer';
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
  const title=today.current.name+' · #'+today.current.id;
  if(today.current.id==='71053'){
    const link=el('a',title);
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
    link.append(image);
    const credit=el('small','Checklist artwork: ');
    credit.className='current-series-credit';
    const source=el('a','LEGO.com');
    source.href='https://www.lego.com/en-us/product/shrek-series-71053';
    source.target='_blank';
    source.rel='noopener noreferrer';
    credit.append(source);
    current.replaceChildren(link,credit);
  }else current.textContent=title;
  if(!last||rollover){
    const root=by('figure-groups');
    const expanded=new Set([...root.querySelectorAll('details[open]')].map(e=>e.dataset.key));
    const groups=categoryOrder.map(category=>{
      const group=el('details');group.dataset.key=category;group.open=expanded.has(category);
      group.append(el('summary',category));
      for(const w of today.available.filter(w=>w.groups.includes(category))){
        const details=el('details');details.dataset.key=category+'#'+w.id;details.open=expanded.has(details.dataset.key);
        details.append(el('summary',w.name));
        const names=w.id==='8827'?['Classic Alien','Highland Battler','Sleepyhead','Lady Liberty','Bandit','Flamenco Dancer','Clockwork Robot','Minotaur','Leprechaun','Roman Soldier','Surgeon','Skateboarder Girl','Intergalactic Girl','Butcher','Mechanic','Genie']:w.figures;
        if(names.length){const list=el('ul');list.append(...names.map(name=>el('li',name)));details.append(list);}
        else details.append(el('p',w.pick?'Featured figure: '+w.pick+'. Full photo gallery not available here yet.':'Full photo gallery not available here yet.'));
        const links=referencesFor(w);
        if(links)details.append(links);
        group.append(details);
      }
      return group;
    });
    root.replaceChildren(...groups);
  }
  last=today.day;
}
render();
window.setInterval(render,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)render();});
