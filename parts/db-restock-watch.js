/* Piece Pavilion device-local item watchlist. Never contacts the shopper or changes stock. */
(() => {
  const STORAGE_KEY = 'pp-db-restock-v1';
  const TYPES = new Map([['PART','Part'],['MINIFIG','Minifigure'],['SET','Set'],['GEAR','Gear / keychain']]);
  const LIMIT = 50;
  const norm = value => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/\bgrey\b/g,'gray');
  const condition = value => /^(new|n)$/i.test(value || '') ? 'New' : /^(used|u)$/i.test(value || '') ? 'Used' : '';
  function valid(w) {
    return w && TYPES.has(w.type) && /^[A-Za-z0-9_*-]{1,60}$/.test(w.no || '') &&
      typeof w.color === 'string' && w.color.length <= 60 && ['','New','Used'].includes(w.cond);
  }
  function key(w) { return [w.type,norm(w.no),norm(w.color),w.cond].join('|'); }
  function matches(w,row) {
    return row && row.type === w.type && norm(row.no) === norm(w.no) &&
      (!w.color || norm(w.color) === norm(row.color)) && (!w.cond || w.cond === condition(row.cond)) &&
      Number.isSafeInteger(Number(row.qty)) && Number(row.qty)>0;
  }
  function mount(root,ctx) {
    let data = [], writable = true;
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      if(Array.isArray(saved)) {
        const seen = new Set();
        data = saved.filter(valid).filter(w => !seen.has(key(w)) && seen.add(key(w))).slice(0,LIMIT)
          .map(w=>({type:w.type,no:w.no,color:w.color,cond:w.cond,last:w.last==='missing'?'missing': w.last==='listed'?'listed':'',found:w.found===true}));
      }
    } catch (_) { writable = false; }
    function save() {
      try { localStorage.setItem(STORAGE_KEY,JSON.stringify(data)); writable=true; }
      catch (_) { writable=false; }
    }
    function el(tag,text,cls) {
      const node = document.createElement(tag);
      if(text !== undefined) node.textContent = text;
      if(cls) node.className = cls;
      return node;
    }
    function add(parent,...children) { parent.append(...children); return parent; }
    function label(text,control) { const l=el('label',text,'db-tool-field'); l.append(control); return l; }
    function select(entries) {
      const s=el('select'); for(const [value,name] of entries){const opt=el('option',name);opt.value=value;s.append(opt);} return s;
    }
    const intro=el('p','Save an item you’re hunting for, even if it is not currently listed. Come back here to see whether it appears in our latest inventory. Your list stays on this browser; no account, email or background alerts.','db-tool-message');
    const form = el('form',undefined,'db-tool-card');
    const fields=el('div',undefined,'db-tool-row');
    const type=select(TYPES), no=el('input'), color=el('input'), cond=select([['','Any condition'],['New','New'],['Used','Used']]);
    no.required=true; no.maxLength=60; no.placeholder='e.g. 54200 or col146'; no.autocomplete='off'; no.pattern='[A-Za-z0-9_*\\-]{1,60}';
    color.maxLength=60; color.placeholder='e.g. Dark Bluish Gray'; color.autocomplete='off';
    const button=el('button','+ Watch item');button.type='submit';
    fields.append(label('Item type',type),label('BrickLink item number',no),label('Color (optional, exact name)',color),label('Condition',cond));
    form.append(fields,button);
    const note=el('p','','db-tool-message'); note.setAttribute('role','status');
    const list=el('div',undefined,'db-tool-grid');
    const privacy=el('p','','db-tool-message');
    privacy.append(el('span','Removing a watch item deletes it from your saved list. '));
    const storageNote=el('span','');privacy.append(storageNote);
    root.replaceChildren(intro,form,note,list,privacy);
    function storageStatus(){storageNote.textContent=writable?'Clearing your browser data also clears this list.':'Browser storage is unavailable. Changes may not survive closing this page.';}
    function render() {
      list.replaceChildren();
      const status = ctx.status();
      const ready=status==='ready';
      const rows=ready ? ctx.items() : [];
      let changed=false;
      if (!data.length) list.append(el('p','Nothing on your watchlist yet. Add an item number above.','db-tool-message'));
      for(const w of data) {
        const found=rows.filter(row=>matches(w,row)).sort((a,b)=>Number(a.price)-Number(b.price)||String(a.lot).localeCompare(String(b.lot)));
        const card=el('article',undefined,'db-tool-card');
        const title=found.length ? found[0].name || w.no : TYPES.get(w.type)+' '+w.no;
        add(card,el('h3',title), el('p',TYPES.get(w.type)+' · #'+w.no+' · '+(w.color || 'Any color')+' · '+(w.cond || 'Any condition')));
        if(ready) {
          const next=found.length?'listed':'missing';
          if(w.last==='missing'&&next==='listed'&&!w.found){w.found=true;changed=true;}
          if(next==='missing'&&w.found){w.found=false;changed=true;}
          if(w.last!==next){w.last=next;changed=true;}
          if(found.length) {
            add(card,el('strong',w.found?'Now listed (previously not found)':'Found in our latest inventory'),el('p',found.length+' matching listing'+(found.length===1?'':'s')+'. Availability and price are checked at BrickLink checkout.'));
            for(const row of found.slice(0,4)) {
              const line=el('div',undefined,'db-tool-row');
              const img=el('img'); img.src=ctx.img(row); img.alt=''; img.loading='lazy'; img.width=60; img.height=60; img.style.objectFit='contain';
              const detail=el('div');
              add(detail,el('p',(row.name || row.no)+' · '+(row.color || 'Color not specified')+' · '+(condition(row.cond)||'Condition not specified')),el('p',ctx.money(Number(row.price))+' each · '+row.qty+' in this listing'));
              const link=el('a','View exact listing');link.href=ctx.link(row);link.target='_blank';link.rel='noopener noreferrer';
              detail.append(link);line.append(img,detail);card.append(line);
            }
            if(found.length>4) {const more=el('a','Browse the database for this item');more.href='/parts/?q='+encodeURIComponent(w.no+(w.color?' '+w.color:''))+'&type='+encodeURIComponent(w.type);card.append(more);}
          } else add(card,el('strong','Not found in our latest snapshot'),el('p','This is not a promise that an item is sold out or will be restocked. Check again after our inventory refreshes.'));
        } else {
          add(card,el('strong',status==='loading'?'Checking inventory…':'Availability not verified'),el('p',status==='stale'?'Our inventory snapshot is not fresh enough. Check again later.':status==='loading'?'Your watchlist is saved in this browser.':'We couldn’t verify the latest inventory. Try again later.'));
        }
        const remove=el('button','Remove');remove.type='button';remove.setAttribute('aria-label','Remove '+TYPES.get(w.type)+' '+w.no+' from watchlist');
        remove.addEventListener('click',()=>{data=data.filter(x=>key(x)!==key(w));save();note.textContent='Item removed.';render();});
        card.append(remove);list.append(card);
      }
      if(changed) save();
      storageStatus();
    }
    form.addEventListener('submit',e=>{
      e.preventDefault();
      const w={type:type.value,no:no.value.trim(),color:color.value.trim(),cond:cond.value,last:'',found:false};
      if(!valid(w)){note.textContent='Enter a valid BrickLink item number (letters, digits, hyphens, underscores or asterisk), and choose its type.';return;}
      if(data.some(x=>key(x)===key(w))){note.textContent='That item and its selected options are already on your watchlist.';return;}
      if(data.length>=LIMIT){note.textContent='Your watchlist is full (50 items). Remove one before adding another.';return;}
      data.unshift(w);save();no.value='';color.value='';note.textContent='Added to your watchlist.';render();no.focus();
    });
    root.addEventListener('pp:db-inventory',render);render();
  }
  window.ppDBFeatures = window.ppDBFeatures || {};
  window.ppDBFeatures.restock = mount;
})();