const cleanName=(value)=>String(value??'').replace(/&#(x[0-9a-f]+|[0-9]+);|&(amp|quot|apos|lt|gt|nbsp);/gi,(raw,n,k)=>{
  if(k)return ({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '})[k.toLowerCase()]??raw;
  const c=/^x/i.test(n)?parseInt(n.slice(1),16):Number(n);
  return Number.isInteger(c)&&c>31&&c<=0x10ffff&&!(c>=0xd800&&c<=0xdfff)?String.fromCodePoint(c):raw;
});
const panel=document.getElementById('minifig-featured-editor');
const q=s=>panel.querySelector(s);
const status=q('[role=status]'),rows=q('[data-rows]'),add=q('[data-add]'),save=q('[data-save]');
const types={MINIFIG:['Minifigure','M'],SET:['Set','S'],PART:['Part','P'],INSTRUCTION:['Instructions','I'],GEAR:['Gear / Keychain','G'],BOOK:['Book','B'],CATALOG:['Catalog','C'],UNSORTED_LOT:['Unsorted Lot','U'],ORIGINAL_BOX:['Original Box','O']};
const key=s=>String(s??'').trim().toLowerCase();
const valid=/^[a-z0-9][a-z0-9.*/+-]{0,63}$/i;
function parse(raw,type=''){
  raw=raw.trim();
  if(valid.test(raw))return {id:raw,type};
  try{
    const u=new URL(raw);
    if(u.protocol!=='https:'||!['www.bricklink.com','bricklink.com','store.bricklink.com','v2.bricklink.com'].includes(u.hostname)||u.port||u.username||u.password)return {};
    if(u.hostname==='v2.bricklink.com'){
      const path=u.pathname.split('/').filter(Boolean);
      if(/^[a-z]{2}(?:-[a-z]{2})?$/i.test(path[0]??''))path.shift();
      if(path[0]!=='catalog'||!path[2])return {};
      const modernTypes={minifigure:'MINIFIG',part:'PART',set:'SET',instruction:'INSTRUCTION',instructions:'INSTRUCTION',gear:'GEAR',book:'BOOK',catalog:'CATALOG','original-box':'ORIGINAL_BOX','unsorted-lot':'UNSORTED_LOT'};
      if(!Object.hasOwn(modernTypes,path[1]))return {};
      const id=decodeURIComponent(path[2]);
      return valid.test(id)?{id,type:modernTypes[path[1]]}:{};
    }
    const lot=u.searchParams.get('itemID')||new URLSearchParams(u.hash.split('?')[1]||'').get('itemID');
    if(/^\d+$/.test(lot??''))return {id:lot,type:''};
    for(const [t,[,l]] of Object.entries(types)){
      const id=u.searchParams.get(l);if(valid.test(id??''))return {id,type:t};
    }
  }catch{}
  return {};
}
let entries=[],revision=null,ready=false,busy=false,inventory=[];
const catalogPreviews=new Map();
const encoded=p=>p.type?p.type+':'+p.id:p.id;
const endpoint=mode=>'/employees/api/featured/'+mode+'?surface=minifig-scan';
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n;};
function unpack(ids){return ids.map(v=>{const [a,b]=v.split(':');return b?{raw:b,type:a}:{raw:a,type:''};});}
function lookup(pair){
  const no=key(pair.id);
  const byLot=pair.type?null:inventory.find(x=>String(x.lot)===no);
  const exact=inventory.filter(x=>(key(x.no)===no||(/^\d{3,8}$/.test(no)&&key(x.no)===no+'-1'))&&(!pair.type||x.type===pair.type));
  return byLot||exact[0];
}
function updatePreview(e,thumb,card){
  const raw=e.raw.trim();
  const pair=parse(raw,e.type);const hit=pair.id?lookup(pair):null;
  const verified=pair.id?catalogPreviews.get(key(encoded(pair))):null;
  const remote=verified?.items?.[0];
  const type=hit?.type||pair.type;
  const no=String(hit?.no??pair.id??'');
  const code=types[type]?.[1];
  const col=type==='PART'&&/^\d+$/.test(String(hit?.color_id??''))?hit.color_id:'0';
  if(remote||(code&&valid.test(no))){
    const image=remote?.image||'https://img.bricklink.com/ItemImage/'+code+'N/'+col+'/'+encodeURIComponent(no)+'.png';
    thumb.src=image;thumb.style.visibility='';
    const preview=el('img');preview.alt='';preview.src=image;preview.addEventListener('error',()=>{preview.hidden=true;});
    const title=el('strong','pv-name',cleanName(remote?.name||hit?.name||no));
    const note=el('div','pv-price',remote?.catalog?'BrickLink catalog':remote?.lot?'Lot #'+remote.lot:hit?'Lot #'+hit.lot:'Catalog photo and listing checked when you save');
    card.className='preview-card';card.replaceChildren(preview,title,note);
  }else{
    thumb.removeAttribute('src');thumb.style.visibility='hidden';card.className='preview-card empty';
    card.textContent=!raw?'Fill in # to preview':pair.id?(verified?.errors?.[0]?.message||'Looking up BrickLink when you save'):'Enter a BrickLink item number, lot ID, or link';
  }
}
function render(){
  rows.replaceChildren();
  q('[data-count]').textContent=entries.length+'/5';
  if(!entries.length)rows.append(el('div','fe-empty','No items selected. Add a BrickLink item to start.'));
  entries.forEach((e,i)=>{
    const row=el('div','fe-row');const thumb=el('img','fe-thumb');thumb.alt='';thumb.addEventListener('error',()=>{thumb.style.visibility='hidden';});
    const field=el('input','fe-no');field.type='text';field.placeholder='Item No or BrickLink link';field.maxLength=350;field.spellcheck=false;field.value=e.raw;field.setAttribute('aria-label','BrickLink item '+(i+1));
    const select=el('select','fe-type');select.setAttribute('aria-label','Item type '+(i+1));
    for(const [value,label] of [['','auto'],...Object.entries(types).map(([k,[name]])=>[k,name])]){const opt=el('option','',label);opt.value=value;select.append(opt);}
    select.value=e.type;
    const make=(cls,label,fn)=>{const b=el('button',cls,label);b.type='button';b.title=({ '↑':'Move up','↓':'Move down','×':'Remove' })[label];b.addEventListener('click',fn);return b;};
    const preview=el('div','preview-card');
    function show(){updatePreview(e,thumb,preview);}
    async function lookUpCatalog(){
      const pair=parse(e.raw,e.type);
      if(!pair.id||lookup(pair))return;
      const id=encoded(pair),cacheKey=key(id);
      if(catalogPreviews.has(cacheKey))return;
      try{
        const v=await json(await fetch(endpoint('get')+'&check='+encodeURIComponent(id),{cache:'no-store',signal:AbortSignal.timeout(8500)}));
        const item=v.items?.[0];
        if(item){
          const photo=new URL(item.image);
          if(photo.protocol!=='https:'||!['img.bricklink.com','www.bricklink.com'].includes(photo.hostname)||photo.username||photo.password||photo.port)return;
        }
        if(catalogPreviews.size>=30)catalogPreviews.clear();
        catalogPreviews.set(cacheKey,v);
        if(row.isConnected&&key(encoded(parse(e.raw,e.type)))===cacheKey)show();
      }catch{}
    }
    field.addEventListener('input',()=>{e.raw=field.value;show();});
    field.addEventListener('change',lookUpCatalog);
    select.addEventListener('change',()=>{e.type=select.value;show();void lookUpCatalog();});
    row.append(thumb,field,select,
      make('fe-up','↑',()=>{if(i>0){[entries[i-1],entries[i]]=[entries[i],entries[i-1]];render();}}),
      make('fe-down','↓',()=>{if(i<entries.length-1){[entries[i+1],entries[i]]=[entries[i],entries[i+1]];render();}}),
      make('fe-rm','×',()=>{entries.splice(i,1);render();}),preview);
    rows.append(row);updatePreview(e,thumb,preview);
  });
  add.disabled=!ready||busy||entries.length>=5;save.disabled=!ready||busy;
}
async function json(r){
  if(!r.headers.get('content-type')?.includes('application/json'))throw Error('The Minifig Scan save service is unavailable.');
  const v=await r.json();
  if(!r.ok)throw Error(v.issues?.map(x=>[x.id,x.message].filter(Boolean).join(': ')).join(' ')||v.error||'Could not save.');
  return v;
}
add.addEventListener('click',()=>{if(ready&&!busy&&entries.length<5){entries.push({raw:'',type:''});render();rows.lastElementChild.querySelector('input').focus();}});
save.addEventListener('click',async()=>{
  if(!ready||busy)return;
  const ids=[];
  for(const e of entries){
    if(!e.raw.trim())continue;
    const p=parse(e.raw,e.type);
    if(!p.id){status.textContent='Check this BrickLink ID or link: '+e.raw;return;}
    ids.push(encoded(p));
  }
  busy=true;add.disabled=true;save.disabled=true;status.textContent='Checking BrickLink items and photos…';
  try{
    const r=await fetch(endpoint('save'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({revision,ids})});
    const v=await json(r);
    if(!v.ok||!Array.isArray(v.ids)||!Array.isArray(v.items))throw Error('Save not confirmed.');
    revision=v.revision;entries=unpack(v.ids);render();
    status.textContent=v.items.length?'Saved '+v.items.length+' picks to Minifigure Scan.':'Saved. The carousel is hidden.';
  }catch(e){status.textContent=e.message;}
  finally{busy=false;add.disabled=entries.length>=5;save.disabled=false;}
});
render();
try{
  const v=await json(await fetch(endpoint('get'),{cache:'no-store'}));
  if(!Array.isArray(v.ids))throw Error('The Minifig Scan save service is not active.');
  revision=v.revision??null;entries=unpack(v.ids);ready=true;render();status.textContent='Ready.';
  fetch('/finder-data.json').then(r=>r.ok?r.json():null).then(j=>{
    if(!Array.isArray(j?.items))return;inventory=j.items;
    [...rows.children].forEach((row,i)=>{if(entries[i])updatePreview(entries[i],row.querySelector('.fe-thumb'),row.querySelector('.preview-card'));});
  }).catch(()=>{});
}catch(e){status.textContent=e.message;}
