/* Private-to-browser Database tools, using the exact-lot stock guard. */
(() => {
  'use strict';
  const registry=window.ppDBFeatures=window.ppDBFeatures||{};
  const config=[
    ['buildList','Build List Matcher','Find all the pieces for a project at once.'],
    ['themes','Shop by Theme','Browse figures, sets and parts for your favorite themes.'],
    ['minifig','Build Your Own Minifigure','Choose individual minifigure components.'],
    ['restock','Restock Watchlist','Check saved items whenever you visit.']
  ];
  let rows=[],observed=0,state='loading',root=null,panels=new Map(),active=null,busy=false;
  const ageLimit=6*60*60*1000;
  const norm=v=>String(v??'').trim().toLowerCase();
  const positive=v=>Number.isSafeInteger(v)&&v>0;
  const cents=v=>Number.isFinite(Number(v))&&Number(v)>=0 ? Math.round(Number(v)*100):null;
  const validLot=v=>/^\d{4,15}$/.test(String(v));
  const validNo=v=>/^[a-z0-9_*-]{1,60}$/i.test(String(v??''));
  const same=(a,b)=>String(a.lot)===String(b.lot)&&norm(a.no)===norm(b.no)&&norm(a.color)===norm(b.color)&&norm(a.cond)===norm(b.cond);
  const status=()=>state==='ready'&&Date.now()-observed>ageLimit?'stale':state;
  const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(n));
  const link=row=>'https://store.bricklink.com/PiecePavilion?itemID='+encodeURIComponent(String(row.lot));
  const img=row=>'https://img.bricklink.com/ItemImage/'+({PART:'P',MINIFIG:'M',SET:'S',GEAR:'G',BOOK:'B',INSTRUCTION:'I'}[row.type]||'P')+'N/'+encodeURIComponent(String(row.color_id||0))+'/'+encodeURIComponent(row.no)+'.png';
  function element(tag,text,className){const node=document.createElement(tag);if(text!=null)node.textContent=text;if(className)node.className=className;return node;}
  function stamp(snapshot){
    if(snapshot?.version!==1||!Array.isArray(snapshot.rows))throw Error('Invalid stock snapshot');
    const time=Date.parse(snapshot.observedAt);
    if(!Number.isFinite(time)||time>Date.now()+300000)throw Error('Invalid stock date');
    return time;
  }
  function index(snapshot){
    const map=new Map();
    for(const row of snapshot.rows){if(!validLot(row?.lot))continue;const k=String(row.lot);map.set(k,map.has(k)?null:row);}
    return map;
  }
  function priceWithOffer(item,baseCents){
    const offer=window.ppCartItems?.activeOfferCents?.({...item,price:baseCents/100});
    return Number.isSafeInteger(offer)?offer:baseCents;
  }
  function setInventory(items,snapshot){
    try {
      observed=stamp(snapshot);const exact=index(snapshot);
      rows=items.flatMap(it=>{
        const row=exact.get(String(it.lot));
        return row&&same(it,row)&&positive(row.qty)&&Number.isSafeInteger(row.cents)&&row.cents>=0&&
          validNo(it.no)&&/^(PART|SET|MINIFIG|GEAR|BOOK|INSTRUCTION)$/.test(it.type)
          ? [Object.freeze({...it,lot:String(it.lot),qty:row.qty,baseCents:row.cents,price:priceWithOffer(it,row.cents)/100})]:[];
      });state='ready';
    }catch(_){rows=[];state='error';}
    notify();
  }
  function notify(){
    for(const panel of panels.values())panel.dispatchEvent(new Event('pp:db-inventory'));
    if(root){const text=root.querySelector('.db-tools-freshness');if(text)text.textContent=status()==='ready'?'Inventory checked '+new Date(observed).toLocaleString()+' • Estimated prices, checkout on BrickLink':status()==='stale'?'Stock snapshot is older than six hours. Check BrickLink before buying.':status()==='error'?'Stock could not be checked. Please try again later.':'Checking inventory…';}
  }
  function setError(){rows=[];state='error';notify();}
  async function fresh(){
    const response=await fetch('/cart/stock.json?t='+Date.now(),{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout?.(8000)});
    if(!response.ok)throw Error('Stock could not be checked');
    const snapshot=await response.json(),time=stamp(snapshot);
    if(Date.now()-time>ageLimit)throw Error('Stock is too old to add safely. Check BrickLink.');
    return index(snapshot);
  }
  function fail(message){return {ok:false,message};}
  async function addLots(requests){
    if(busy)return fail('Please wait for the last cart update.');
    if(status()!=='ready')return fail('Stock cannot be verified right now. Check BrickLink.');
    if(!Array.isArray(requests)||!requests.length||requests.length>150)return fail('Choose between 1 and 150 matching listings.');
    busy=true;
    try{
      const cart=window.ppCartItems;if(!cart?.read||!cart?.write)throw Error('Cart is not available.');
      const known=new Map(rows.map(r=>[String(r.lot),r])), wanted=new Map();
      for(const req of requests){
        const k=String(req?.row?.lot),item=known.get(k),qty=req?.qty;
        if(!item||!same(item,req.row)||!positive(qty)||qty>99999||cents(item.price)!==cents(req.row.price))throw Error('A selected listing changed. Check the list again.');
        const previous=wanted.get(k);wanted.set(k,{item,qty:(previous?.qty||0)+qty});
      }
      const [current]=await Promise.all([fresh(),cart.loadOffers?.(true)]), saved=cart.read().map(r=>({...r}));
      for(const {item,qty} of wanted.values()){
        const stock=current.get(String(item.lot)),matches=saved.filter(r=>String(r.lot)===String(item.lot)),old=matches[0];
        if(matches.length>1||old&&!same(old,item)||!positive(qty)||!stock||!same(stock,item)||!positive(stock.qty)||stock.cents!==item.baseCents||priceWithOffer(item,stock.cents)!==cents(item.price)||qty+(old?.qty||0)>stock.qty)
          throw Error('Stock or price changed for '+(item.name||item.no)+'. Nothing was added. Please check the listing again.');
        if(old)Object.assign(old,{qty:old.qty+qty,color:item.color,cond:item.cond,price:item.baseCents/100});
        else saved.push({lot:item.lot,no:item.no,name:item.name||item.no,price:item.baseCents/100,img:img(item),color:item.color,cond:item.cond,qty});
      }
      cart.write(saved);
      const count=[...wanted.values()].reduce((n,r)=>n+r.qty,0);
      return {ok:true,message:count+' '+(count===1?'piece':'pieces')+' added to your Piece Pavilion cart.'};
    }catch(e){return fail(e?.message||'Cart update failed.');}
    finally{busy=false;}
  }
  async function toggle(row,button){
    if(busy)return fail('Please wait for the last cart update.');
    const cart=window.ppCartItems, item=rows.find(r=>same(r,row));
    if(!cart?.toggle||!item)return fail('Listing unavailable.');
    const product={lot:item.lot,no:item.no,name:item.name||item.no,price:item.baseCents/100,img:img(item)};
    busy=true;
    try{
      if(!cart.selected(product)){
        if(status()!=='ready')throw Error('Stock cannot be verified right now.');
        const [current]=await Promise.all([fresh(),cart.loadOffers?.(true)]);
        const stock=current.get(String(item.lot));
        if(!stock||!same(item,stock)||stock.cents!==item.baseCents||priceWithOffer(item,stock.cents)!==cents(item.price)||!positive(stock.qty))throw Error('Stock or price changed. Check BrickLink.');
        const existing=cart.read().filter(i=>String(i.lot)===String(item.lot));
        if(existing.length>1||(existing[0]&&!same(existing[0],item)))throw Error('Existing cart listing must be checked first.');
        const result=cart.toggle(product,{...item,qty:stock.qty});
        if(result.notice)throw Error(result.notice);
      }else{
        const result=cart.toggle(product,item);if(result.notice)throw Error(result.notice);
      }
      if(button)cart.paintButton(button,product,'Add to cart');
      return {ok:true,message:cart.selected(product)?'Added to your cart.':'Removed from your cart.'};
    }catch(e){if(button)cart.paintButton(button,product,'Add to cart');return fail(e?.message||'Cart update failed.');}
    finally{busy=false;}
  }
  const ctx={items:()=>rows.slice(),status,img,money,link,addLots,toggle};
  function mount(){
    root=document.getElementById('pp-db-tools');
    if(!root)return;
    const cards=root.querySelector('.db-tools-buttons');const holder=root.querySelector('.db-tools-panels');
    for(const [id,title,description] of config){
      const b=element('button',null,'db-tools-choice');b.type='button';b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls','db-tool-'+id);
      b.append(element('strong',title),element('span',description));cards.append(b);
      const p=element('section',null,'db-tool-panel');p.id='db-tool-'+id;p.hidden=true;p.setAttribute('aria-label',title);
      holder.append(p);panels.set(id,p);
      const open=()=>{
        const wasOpen=active===id;
        for(const [j,node] of panels){node.hidden=true;cards.querySelector('[aria-controls="db-tool-'+j+'"]')?.setAttribute('aria-expanded','false');}
        active=wasOpen?null:id;if(wasOpen)return;
        p.hidden=false;b.setAttribute('aria-expanded','true');
        if(!p.dataset.initialized){const fn=registry[id];if(typeof fn!=='function'){p.textContent='This tool could not load. Please refresh.';return;}fn(p,ctx);p.dataset.initialized='1';}
        p.dispatchEvent(new Event('pp:db-inventory'));
      };
      b.addEventListener('click',open);
    }
    notify();
    // Do not poll inventory. Existing load and on-demand cart validation are enough.
    window.addEventListener('pageshow',notify);
  }
  window.ppDBFeatureHub={setInventory,setError};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();