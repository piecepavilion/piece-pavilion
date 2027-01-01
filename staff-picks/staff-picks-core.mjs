export const MAX=6;
export const SEED=['577396116','569452177','514284610'];
export const ID=/^\d{5,20}$/;
export function validLots(lots) {
  return Array.isArray(lots)&&lots.length<=MAX&&lots.every(x=>typeof x==='string'&&ID.test(x))&&new Set(lots).size===lots.length;
}
export function exactMatches(inventory, raw) {
  const q=String(raw||'').trim().toLowerCase();
  if(!q)return [];
  return [...inventory.entries()].filter(([id,row])=>id===q||String(row.no).toLowerCase()===q||(/^\d{4,8}$/.test(q)&&row.type==='SET'&&String(row.no).toLowerCase()===q+'-1')).sort((a,b)=>Number(b[0]===q)-Number(a[0]===q)||String(a[1].color).localeCompare(String(b[1].color))||String(a[1].cond).localeCompare(String(b[1].cond))||a[0].localeCompare(b[0]));
}
export const exactCards=(lots,inventory)=>validLots(lots)?lots.map(id=>inventory.get(id)).filter(Boolean):[];
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const url=id=>'https://store.bricklink.com/PiecePavilion?itemID='+encodeURIComponent(id);
const money=row=>'$'+(row.cents/100).toFixed(2);
const detail=row=>[row.color,row.cond,'#'+row.no].filter(Boolean).join(' · ');
const label=(id,row)=>[row.name||row.no,row.type,row.color,row.cond,money(row),'Qty '+row.qty,'Lot '+id].filter(Boolean).join(' · ');
function link(cls,text,id){const a=node('a',cls,text);a.href=url(id);a.target='_blank';a.rel='noopener noreferrer';return a;}
export function renderPublic(host,grid,lots,inventory) {
  const matches=exactCards(lots,inventory);
  const cards=matches.map(row=>{
    const card=node('article','pp-popular-card'),imageLink=link('pp-popular-image',undefined,row.lot);
    const image=node('img');image.src=row.img;image.alt=[row.color,row.name||row.no].filter(Boolean).join(' ');image.loading='lazy';imageLink.append(image);
    const details=node('div','pp-popular-details'),heading=node('h3');
    heading.append(link('',row.name||row.no,row.lot));details.append(heading,node('p','pp-popular-variant',detail(row)));
    const actions=node('div','pp-popular-actions'),buy=link('pp-popular-store','View on BrickLink →',row.lot);
    const button=node('button','add-cart-btn','+ Cart');button.type='button';
    Object.assign(button.dataset,{lot:String(row.lot),no:row.no,name:row.name||row.no,price:(row.cents/100).toFixed(2),img:row.img});
    actions.append(buy,button);details.append(actions);card.append(imageLink,details);return card;
  });
  grid.replaceChildren(...cards);host.hidden=!cards.length;
  window.dispatchEvent(new Event('pp:cart-buttons-rendered'));
}
export function createEditor(panel,{read,save,loadInventory,onSaved=()=>{}}) {
  const input=panel.querySelector('[data-input]'),choice=panel.querySelector('[data-choice]'),add=panel.querySelector('[data-add]'),status=panel.querySelector('[data-status]'),rows=panel.querySelector('[data-rows]'),count=panel.querySelector('[data-count]'),saveButton=panel.querySelector('[data-save]'),reload=panel.querySelector('[data-reload]');
  let lots=[],saved=[],revision=null,inventory=new Map(),ready=false,busy=false,pending=null;
  const dirty=()=>JSON.stringify(lots)!==JSON.stringify(saved);
  const draftKey='pp-staff-picks-draft-v1';
  function rememberDraft(){
    if(!ready||busy)return;
    try{if(dirty())sessionStorage.setItem(draftKey,JSON.stringify({revision,lots}));else sessionStorage.removeItem(draftKey);}catch{}
  }
  window.addEventListener('beforeunload',e=>{if(ready&&dirty()){e.preventDefault();e.returnValue='';}});
  const show=(text,kind='')=>{status.textContent=text;status.dataset.kind=kind;};
  function sync(){
    const q=input.value,prior=choice.value,all=exactMatches(inventory,q),available=all.filter(([id])=>!lots.includes(id));
    choice.replaceChildren(node('option','',!q?'Enter an exact BrickLink ID':!all.length?'No verified in-stock listing':!available.length?'Matching lots already selected':'Choose exact listing…'));
    choice.firstElementChild.value='';
    for(const [id,row] of available){const o=node('option','',label(id,row));o.value=id;choice.append(o);}
    choice.value=available.some(([id])=>id===prior)?prior:available.length===1?available[0][0]:'';
    input.disabled=!ready||busy||lots.length>=MAX;choice.disabled=input.disabled||!available.length;
    add.disabled=choice.disabled||!choice.value;saveButton.disabled=!ready||busy||!dirty();reload.disabled=busy;
    count.textContent=lots.length+'/'+MAX;
  }
  function render(){
    rows.replaceChildren();
    for(const [index,id] of lots.entries()){
      const row=inventory.get(id),wrap=node('div','sp-item'),img=node('img','sp-thumb');img.alt='';
      if(row){img.src=row.img;img.loading='lazy';}else img.hidden=true;
      const text=node('div','sp-item-info');text.append(node('strong','',row?.name||'Lot '+id),node('span','',row?detail(row)+' · '+money(row)+' · Qty '+row.qty+' · Lot '+id:'Not currently verified; hidden from the public homepage. Remove or keep selected.'));
      const controls=node('div','sp-item-controls');
      const make=(s,aria,disabled,fn)=>{const b=node('button','',s);b.type='button';b.setAttribute('aria-label',aria);b.disabled=disabled||busy||!ready;b.addEventListener('click',fn);return b;};
      controls.append(make('↑','Move pick '+(index+1)+' up',index===0,()=>{[lots[index-1],lots[index]]=[lots[index],lots[index-1]];render();show('Unsaved changes — Save Staff Picks.');}),make('↓','Move pick '+(index+1)+' down',index===lots.length-1,()=>{[lots[index],lots[index+1]]=[lots[index+1],lots[index]];render();show('Unsaved changes — Save Staff Picks.');}),make('×','Remove pick '+(index+1),false,()=>{lots.splice(index,1);render();show('Unsaved changes — Save Staff Picks.');}));
      wrap.append(img,text,controls);rows.append(wrap);
    }
    if(!lots.length)rows.append(node('p','sp-empty','No Staff Picks yet. Add a verified store listing.'));
    sync();rememberDraft();
  }
  function addSelected(){
    const id=choice.value;if(!ready||busy||lots.length>=MAX||!inventory.has(id)||lots.includes(id)||!exactMatches(inventory,input.value).some(([lot])=>lot===id))return;
    lots.push(id);input.value='';choice.value='';render();show('Unsaved changes — Save Staff Picks.');if(lots.length<MAX)input.focus();
  }
  async function refreshInventory(){
    if(pending)return pending;
    pending=Promise.resolve(loadInventory()).then(v=>{inventory=v;render();}).finally(()=>{pending=null;});return pending;
  }
  input.addEventListener('input',()=>{choice.value='';sync();});choice.addEventListener('change',()=>{add.disabled=choice.disabled||!choice.value;});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addSelected();}});add.addEventListener('click',addSelected);
  reload.addEventListener('click',async()=>{try{await refreshInventory();show('Inventory refreshed. '+(dirty()?'Unsaved changes.':'Ready.'));}catch{show('Inventory unavailable. Saved picks are unchanged.','error');}});
  saveButton.addEventListener('click',async()=>{
    if(!ready||busy||!dirty()||!validLots(lots))return;
    busy=true;render();show('Saving Staff Picks…');
    try{
      await refreshInventory();
      if(lots.some(id=>!saved.includes(id)&&!inventory.has(id)))throw Error('A new pick is no longer verified. Remove it before saving.');
      const proposed=lots.slice(),v=await save({version:1,revision,lots:proposed});
      if(!v||v.version!==1||!validLots(v.lots)||JSON.stringify(v.lots)!==JSON.stringify(proposed)||typeof v.revision!=='string')throw Error('Save not confirmed.');
      revision=v.revision;saved=v.lots.slice();lots=v.lots.slice();onSaved(lots,inventory);show('Saved Staff Picks.','success');
    }catch(e){show(e.message||'Could not save. Existing picks are unchanged.','error');}
    finally{busy=false;render();}
  });
  render();show('Loading saved Staff Picks…');
  Promise.all([read(),refreshInventory()]).then(([v])=>{
    if(!v||v.version!==1||!validLots(v.lots)||typeof v.revision!=='string')throw Error('Staff Picks save service unavailable.');
    lots=v.lots.slice();saved=v.lots.slice();revision=v.revision;ready=true;
    let restored=false;
    try{const d=JSON.parse(sessionStorage.getItem(draftKey)||'null');if(d?.revision===revision&&validLots(d.lots)&&JSON.stringify(d.lots)!==JSON.stringify(saved)){lots=d.lots.slice();restored=true;}}catch{}
    render();show(restored?'Recovered unsaved Staff Picks in this tab. Review and click Save.':'Ready. Add a BrickLink item ID or exact lot ID.');
  }).catch(e=>{show(e.message||'Could not load Staff Picks. Existing picks unchanged.','error');render();});
  return {getLots:()=>lots.slice(),refreshInventory};
}

