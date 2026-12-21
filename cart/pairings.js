/* Cart-only compatibility suggestions. No recommendation tracking or order history. */
(() => {
  'use strict';
  // Catalog inventories: 10048-1 (2926/6014b/30027bc01), 4024-23 (4600/30027bc01),
  // 11208c01 (11208/11209), 4202682 (3741/3742), coltlm2-1 (tlm148/88646),
  // and hp354 (standard legs) with the 88646 display base.
  const links = new Map([
    ['2926', [['30027bc01','Wheel and tire for this holder'],['6014b','Wheel rim for this holder']]],
    ['4600', [['30027bc01','Wheel and tire for this holder']]],
    ['30027bc01', [['2926','Holder for this wheel and tire'],['4600','Smaller holder for this wheel and tire']]],
    ['6014b', [['2926','Holder for this wheel rim']]],
    ['11208', [['11209','Tire that fits this wheel']]],
    ['11209', [['11208','Wheel that fits this tire']]],
    ['3741', [['3742','Flower that fits this stem']]],
    ['3742', [['3741','Stem for this flower']]],
    ['tlm148', [['88646','Display stand for this figure']]],
    ['hp354', [['88646','Display stand for this figure']]]
  ]);
  const names = {
    '30027bc01':'Small slick wheel with tire', '6014b':'Notched 11 mm wheel rim',
    '2926':'1 × 4 wheel holder', '4600':'2 × 2 wheel holder',
    '11208':'14 mm six-spoke wheel', '11209':'21 × 9.9 mm tire',
    '3741':'Three-stem flower holder', '3742':'Small flower',
    '88646':'3 × 4 minifigure display stand'
  };
  const colors = new Map(Object.entries({
    'White':1,'Yellow':3,'Red':5,'Green':6,'Blue':7,'Light Gray':9,
    'Black':11,'Lime':34,'Light Bluish Gray':86
  }));
  const norm = value => String(value||'').trim().toLowerCase();
  const shape = name => norm(name).split(/\s+with\s+/)[0].replace(/[^a-z0-9]+/g,' ').trim();
  const family = name => shape(name).replace(/\b\d+(?:\s*x\s*\d+)+\b/g,'').replace(/\s+/g,' ').trim();
  const typeSet = new Set(['PART','MINIFIG','SET','GEAR']);
  function picks(items, snapshot, catalog, recent=[], now=Date.now()) {
    if ((!items.length&&!recent.length) || !snapshot || snapshot.observed>now || now>=snapshot.expires || !Array.isArray(catalog)) return [];
    const found=new Map(), byNo=new Map(), byFamily=new Map();
    const seenLots=new Set([...items,...recent].map(item=>String(item.lot)));
    const seenDesigns=new Set(items.map(item=>String(item.no||'').toLowerCase()));
    for(const lot of seenLots){
      const row=snapshot.rows.get(lot);
      if(row)seenDesigns.add(row.no.toLowerCase());
    }
    const offer=(row,score,reason,fromCart)=>{
      if(!row || seenLots.has(row.lot) || seenDesigns.has(row.no.toLowerCase()) || !reason)return;
      const key=row.no.toLowerCase();
      const previous=found.get(key);
      if(previous && (previous.score>score || (previous.score===score&&previous.cents<=row.cents)))return;
      found.set(key,{...row,score,reason,fromCart});
    };
    const parse=(r)=>{
      const lot=String(r?.lot||''), row=snapshot.rows.get(lot);
      if(!row || row.no!==r.no || row.color!==String(r.color||'') ||
        row.cond!==r.cond || !typeSet.has(r.type) || !r.name ||
        !/^[a-z0-9][\w.\-*+]{0,63}$/i.test(row.no) || !/^\d+$/.test(String(r.color_id||'0'))) return null;
      const id=r.type==='PART'?String(r.color_id||'0'):'0';
      const img='https://img.bricklink.com/ItemImage/'+{PART:'P',MINIFIG:'M',SET:'S',GEAR:'G'}[r.type]+'N/'+id+'/'+encodeURIComponent(row.no)+'.png';
      return {...row,name:String(r.name),img,type:r.type,cat:String(r.cat||'')};
    };
    const byLot=new Map();
    for (const r of catalog){
      const v=parse(r);
      if(!v)continue;
      byLot.set(v.lot,v);
      if(seenLots.has(v.lot))seenDesigns.add(v.no.toLowerCase());
      if(!byNo.has(v.no))byNo.set(v.no,[]);
      byNo.get(v.no).push(v);
      if(v.type==='PART'&&v.cat&&v.cat!=='(Other)'){
        const key=v.cat+'|'+family(v.name);
        if(!byFamily.has(key))byFamily.set(key,[]);
        byFamily.get(key).push(v);
      }
    }
    const anchors=new Map();
    for(const item of items){
      const row=snapshot.rows.get(String(item.lot));
      if(!row||row.no!==String(item.no)||row.qty<item.qty||(item.cond&&row.cond!==item.cond)||(item.color&&row.color!==item.color))continue;
      const desc=byLot.get(row.lot)||byNo.get(row.no)?.[0];
      anchors.set(row.lot,{...row,...(desc?{cat:desc.cat,type:desc.type,name:desc.name}:{}),cart:true,score:50});
    }
    for(const [index,visit] of recent.slice(0,12).entries()){
      const row=byLot.get(visit.lot)||snapshot.rows.get(visit.lot);
      if(!row||anchors.has(row.lot))continue;
      const desc=byLot.get(row.lot)||byNo.get(row.no)?.[0];
      anchors.set(row.lot,{...row,...(desc?{cat:desc.cat,type:desc.type,name:desc.name}:{}),cart:false,score:Math.max(4,26-index*2)+Math.min(3,visit.clicks||1)});
    }
    for(const anchor of anchors.values()){
      const place=anchor.cart?'in your cart':'you viewed';
      for(const [target,why] of links.get(anchor.no)||[]){
        for(const row of byNo.get(target)||[])offer(row,80+anchor.score,why+' '+place,anchor.cart);
        // Canonical color and catalog ID are enough for a verified pairing
        // when the main finder picked a different lot for this exact variant.
        for(const raw of snapshot.rows.values()){
          if(raw?.no!==target || byLot.has(raw.lot)||!colors.has(raw.color))continue;
          offer({...raw,name:names[target],
            img:'https://img.bricklink.com/ItemImage/PN/'+colors.get(raw.color)+'/'+target+'.png'},80+anchor.score,why+' '+place,anchor.cart);
        }
      }
      const relatives=anchor.type==='PART'&&anchor.cat&&anchor.name?byFamily.get(anchor.cat+'|'+family(anchor.name)):[];
      for(const row of relatives||[])if(row.no!==anchor.no)offer(row,22+anchor.score,'Similar to a part '+place,anchor.cart);
    }
    const ranked=[...found.values()].sort((a,b)=>b.score-a.score||a.cents-b.cents||a.lot.localeCompare(b.lot));
    const selected=[], viewed=ranked.filter(row=>!row.fromCart);
    while(selected.length<7){
      const available=row=>!selected.includes(row);
      const next=((selected.length===3||selected.length===6)?viewed.find(available):null)||ranked.find(available);
      if(!next)break;
      selected.push(next);
    }
    return selected;
  }
  function mount({cart,stock,onAdd,onEnable,announce}) {
    const section=document.getElementById('cart-pairings');
    if(!section)return null;
    const grid=section.querySelector('.cart-pair-grid');
    const toggle=section.querySelector('.cart-pair-switch');
    const signal=window.ppCartRecommendationSignals;
    const status=section.querySelector('.cart-pair-state');
    const explainer=section.querySelector('.cart-pair-explainer');
    if(!signal||!status||!explainer)return null;
    let interacted=false;
    function optedIn(){
      try{return localStorage.getItem('pp-cart-recommendations')==='on';}catch(_){return false;}
    }
    function eligible(){return !signal.off()&&(cart.read().length>0||signal.recent().length>0);}
    const get=()=>signal.off()?[]:picks(cart.read(),stock(),cart.catalog(),signal.recent());
    let signature='', current=new Map();
    const el=(tag,cls,label)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(label!=null)n.textContent=label;return n;};
    const price=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
    function render(){
      const off=signal.off();
      const next=get().map(row=>({...row, estimate:cart.estimatedCents({...row,price:row.cents/100},row.cents)}));
      const sig=JSON.stringify(next.map(row=>[row.lot,row.estimate,row.qty,row.name,row.color,row.cond,row.reason]));
      const hasSignals=cart.read().length>0||signal.recent().length>0;
      section.hidden=!(interacted||off||optedIn()||hasSignals);
      toggle.textContent=off?'Turn on recommendations':'Turn off recommendations';
      grid.hidden=off||!next.length;
      explainer.hidden=off||!next.length;
      status.hidden=!off&&next.length>0;
      const message=off?'Recommendations are off. Your recent item views were cleared.':
        hasSignals?'No in-stock matches to show yet. Try another item.':
        'Recommendations are on. Browse or add an item to see matches here.';
      if(status.textContent!==message)status.textContent=message;
      if(sig===signature)return;
      signature=sig;current=new Map(next.map(row=>[row.lot,row]));
      grid.replaceChildren(...next.map(row=>{
        const item=el('li','cart-pair-item'),pic=el('img'),info=el('div','cart-pair-info');
        pic.src=row.img;pic.alt='';pic.width=64;pic.height=53;pic.loading='lazy';
        info.append(el('strong','cart-pair-name',row.name),el('small','cart-pair-reason',row.reason),
          el('small','cart-pair-details',[row.color,row.cond].filter(Boolean).join(' · ')));
        const foot=el('div','cart-pair-foot');
        foot.append(el('strong','cart-pair-price',price.format(row.estimate/100)));
        const btn=el('button','cart-pair-add','Add one');btn.type='button';btn.dataset.pairLot=row.lot;
        btn.setAttribute('aria-label','Add one '+row.color+' '+row.name+' to your Piece Pavilion cart');
        foot.append(btn);
        item.append(pic,info,foot);return item;
      }));
    }
    toggle.addEventListener('click',()=>{
      interacted=true;
      signal.setOff(!signal.off());
      if(eligible()) onEnable();
      render();
    });
    grid.addEventListener('click',event=>{
      const button=event.target.closest('button[data-pair-lot]');
      if(!button||button.disabled)return;
      const row=get().find(item=>item.lot===button.dataset.pairLot);
      const shown=current.get(button.dataset.pairLot);
      if(!row||!shown||row.cents!==shown.cents||row.no!==shown.no||row.cond!==shown.cond||row.color!==shown.color||cart.estimatedCents({...row,price:row.cents/100},row.cents)!==shown.estimate){
        render();announce('That suggestion changed. No item was added.');return;
      }
      button.disabled=true;
      try{
        const notice=cart.add({lot:row.lot,no:row.no,name:row.name,price:row.cents/100,img:row.img,color:row.color,cond:row.cond},row);
        if(notice){announce(notice);button.disabled=false;return;}
        onAdd(row);render();
        (grid.querySelector('button')||document.querySelector('#cart-root .cart-bl-link'))?.focus({preventScroll:true});
        announce(row.name+' added to your Piece Pavilion cart.');
      }catch(_){button.disabled=false;announce('Couldn’t add the item. Try again.');}
    });
    return {render,eligible};
  }
  if (typeof module==='object'&&module.exports) module.exports={picks,mount};
  else if (window.ppCartItems && document.getElementById('cart-pairings')) {
    const cart=window.ppCartItems;
    let exact=null, pending=null, attempted=0;
    const maxAge=6*60*60*1000;
    const announce=message=>{
      const status=document.getElementById('cart-action-status');
      if(status) status.textContent=message;
    };
    async function update(){
      panel?.render();
      if(!panel?.eligible()||document.hidden)return;
      if(!pending&&Date.now()-attempted>=60_000){
        attempted=Date.now();
        pending=Promise.all([
          cart.loadSnapshot(),
          cart.loadOffers(),
          fetch('/cart/stock.json',{cache:'no-cache',credentials:'omit',signal:AbortSignal.timeout?.(8000)})
           .then(r=>{if(!r.ok)throw Error('Stock unavailable');return r.json();})
           .then(data=>{
             const observed=Date.parse(data?.observedAt), now=Date.now();
             if(data?.version!==1||!Array.isArray(data.rows)||data.rows.length>8000||
                !Number.isFinite(observed)||observed>now||now-observed>=maxAge)throw Error('Stale stock');
             const rows=new Map();
             for(const r of data.rows){
               const lot=r?.lot;
               if(typeof lot!=='string'||!/^\d{4,15}$/.test(lot))throw Error('Invalid lot');
               const valid=typeof r.no==='string'&&r.no.length>0&&r.no.length<=64&&
                 typeof r.color==='string'&&r.color.length<=80&&['New','Used'].includes(r.cond)&&
                 Number.isSafeInteger(r.qty)&&r.qty>0&&Number.isSafeInteger(r.cents)&&r.cents>0;
               rows.set(lot,rows.has(lot)||!valid?null:r);
             }
             exact={rows,observed,expires:observed+maxAge};
           }).catch(()=>{exact=null;})
        ]).finally(()=>{pending=null;panel?.render();});
      }
      await pending;
      panel?.render();
    }
    const panel=mount({
      cart,stock:()=>exact,onEnable:()=>{
        attempted=0;
        update();
      },onAdd:()=>{
        // Reload the cart normally after a deliberate add. The existing cart and checkout
        // renderer stays untouched and reads the saved quantity on the new load.
        try{sessionStorage.setItem('pp-cart-pair-added','1');}catch(_){}
        location.reload();
      },announce
    });
    try{
      if(sessionStorage.getItem('pp-cart-pair-added')==='1'){
        sessionStorage.removeItem('pp-cart-pair-added');
        queueMicrotask(()=>announce('One item added to your Piece Pavilion cart.'));
      }
    }catch(_){}
    window.addEventListener('pp:cart-changed',update);
    window.addEventListener('pp:cart-recommendation-change',update);
    document.addEventListener('visibilitychange',update);
    window.addEventListener('pageshow',event=>{if(event.persisted){attempted=0;update();}});
    setInterval(update,15000);
    update();
  }
})();
