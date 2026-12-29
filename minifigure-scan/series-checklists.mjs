import {checklist, checklistChanged, copies, figureKey, setCopies, storageChanged} from './collection.mjs?v=2';
import {historicLineups} from './checklist-rosters.mjs?v=1';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const updates=new Set();
function update(id,saved){for(const fn of updates)fn(id,saved);}
window.addEventListener(checklistChanged,e=>update(e.detail.id,e.detail.saved));
window.addEventListener('storage',e=>{for(const fn of updates)fn(null,true,e);});
export function resetChecklistViews(){updates.clear();}
export function availableNames(wave){
  const names=historicLineups[wave.id]??wave.figures;
  return [...names].sort((a,b)=>a.localeCompare(b));
}
export function attachChecklist(wave,open){
  const names=availableNames(wave);
  if(!names.length)return null;
  const detail=el('details');detail.className='series-checklist';detail.dataset.key='checklist:'+wave.id;
  const summary=el('summary');
  const title=el('span',wave.name);title.className='series-checklist-title';
  const count=el('span');count.className='series-checklist-count';
  const star=el('span',' ★');star.className='collection-star';star.hidden=true;star.setAttribute('role','img');star.setAttribute('aria-label','Contains collected figures');
  title.append(star);
  summary.append(title,count);
  const body=el('div');body.className='series-checklist-body';
  detail.append(summary,body);
  const rows=[];
  let feedback;
  function render(id,saved,event){
    if((id&&id!==wave.id)||(event&&!storageChanged(event,wave.id)))return;
    const owned=checklist(wave.id);
    const collected=names.reduce((n,name)=>n+Number(owned.has(figureKey(name))),0);
    count.textContent=`${collected} of ${names.length} collected`;
    detail.dataset.hasCollected=String(collected>0);
    star.hidden=collected===0;
    if(feedback){
      feedback.textContent=saved===false?'Browser storage is unavailable. Changes will last only until you leave this page.':`${names.length-collected} missing · Saved in this browser, no account needed.`;
    }
    for(const [name,checked,adjust,qty,minus,plus] of rows){
      const n=owned.get(figureKey(name))??0;
      checked.checked=n>0;
      adjust.hidden=n===0;
      qty.textContent=n===1?'1 owned':`${n} owned (${n-1} extra)`;
      minus.disabled=n<=1;
      plus.disabled=n>=999;
    }
  }
  function openBody(){
    if(rows.length)return;
    const hint=el('p','Check off the figures you own. Use + to keep track of extra copies.');hint.className='hint';
    feedback=el('p');feedback.className='series-checklist-feedback';feedback.setAttribute('aria-live','polite');
    const grid=el('div');grid.className='series-checklist-grid';
    for(const name of names){
      const row=el('div');row.className='series-checklist-row';
      const label=el('label');
      const checked=el('input');checked.type='checkbox';
      const text=el('span',name);label.append(checked,text);
      checked.addEventListener('change',()=>setCopies(wave.id,name,checked.checked?Math.max(copies(wave.id,name),1):0));
      const adjust=el('div');adjust.className='series-checklist-qty';
      const qty=el('span');
      const minus=el('button','−'),plus=el('button','+');
      minus.type=plus.type='button';
      minus.className=plus.className='secondary';
      minus.setAttribute('aria-label',`Remove one extra ${name}`);
      plus.setAttribute('aria-label',`Add one extra ${name}`);
      minus.addEventListener('click',()=>{if(copies(wave.id,name)>1)setCopies(wave.id,name,copies(wave.id,name)-1);if(minus.disabled)plus.focus();});
      plus.addEventListener('click',()=>setCopies(wave.id,name,copies(wave.id,name)+1));
      adjust.append(minus,qty,plus);
      row.append(label,adjust);grid.append(row);
      rows.push([name,checked,adjust,qty,minus,plus]);
    }
    body.replaceChildren(hint,feedback,grid);
    render();
  }
  detail.addEventListener('toggle',()=>{if(detail.open)openBody();});
  updates.add(render);
  detail.open=open;
  if(open)openBody();
  else render();
  return detail;
}
