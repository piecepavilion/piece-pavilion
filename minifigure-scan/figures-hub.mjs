import {scannerDay,categoryOrder} from './figures-model.mjs';
const by=id=>document.getElementById(id);
const el=(t,s)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;return n;};
let last;
function render(now=new Date()){
  const today=scannerDay(now);
  if(last===today.day)return;
  const rollover=last!==undefined&&today.current.id==='71054';
  by('current-name').textContent=today.current.name+' · #'+today.current.id;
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
