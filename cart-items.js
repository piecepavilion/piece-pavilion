/* Browser-only cart. Quantities use the site's inventory snapshot, not live BrickLink stock. */
(() => {
  const key = 'pp-cart';
  const count = value => value != null && /^\d+$/.test(String(value)) &&
    Number.isSafeInteger(Number(value)) ? Number(value) : null;
  const variant = row => ({
    color: typeof row.color === 'string' ? row.color : '',
    cond: /^(new|n)$/i.test(row.cond || '') ? 'New' : /^(used|u)$/i.test(row.cond || '') ? 'Used' : '',
    stockLimit: count(row.qty)
  });
  const sameLot = (left,right) => String(left.lot) === String(right.lot) && String(left.no) === String(right.no);
  let pending, snapshot, state='unchecked';
  function loadSnapshot(refresh=false) {
    if (pending) return pending;
    if (state==='ready' && !refresh) return Promise.resolve();
    state='checking';
    snapshot=null;
    pending=fetch('/finder-data.json', {cache:'no-cache',signal:AbortSignal.timeout?.(8000)})
      .then(r=>{if(!r.ok)throw Error('Inventory unavailable');return r.json();})
      .then(data=>{
        if(!Array.isArray(data.items)||Number(data.count)!==data.items.length)throw Error('Invalid inventory');
        snapshot=new Map();
        for(const row of data.items) {
          if(!row || !/^\d{4,15}$/.test(String(row.lot)))continue;
          const key=String(row.lot);
          snapshot.set(key,snapshot.has(key)?null:row);
        }
        state='ready';
      }).catch(()=>{snapshot=null;state='failed';}).finally(()=>{pending=null;});
    return pending;
  }
  function details(item) {
    const lot=String(item.lot);
    const row=snapshot?.get(lot);
    const current=row && sameLot(row,item) ? variant(row) : null;
    const saved=variant(item);
    const stockLimit=current?.stockLimit ?? null;
    const stockState=stockLimit!==null ? 'known'
      : state==='checking' || state==='unchecked' ? 'checking'
      : state==='ready' && /^\d{4,15}$/.test(lot) && !snapshot.has(lot) ? 'absent'
      : 'unverified';
    return {
      color:current?.color || saved.color, cond:current?.cond || saved.cond,
      stockLimit,stockState
    };
  }
  function read() {
    try {
      const rows=JSON.parse(localStorage.getItem(key));
      return Array.isArray(rows) ? rows.filter(i=>i && count(i.qty)>0).map(i=>({...i,qty:Number(i.qty)})) : [];
    } catch {return [];}
  }
  function write(items) {
    localStorage.setItem(key,JSON.stringify(items));
    window.dispatchEvent(new Event('pp:cart-changed'));
  }
  // The marker owns exactly one unit, independent of quantities edited on /cart/.
  function selected(product, items=read()) {
    return items.some(row => sameLot(row,product) && row.storefrontUnit===true);
  }
  function mutateAdd(items, existing, product, listing) {
    const meta=listing && sameLot(listing,product) ? variant(listing) : details(existing||product);
    if(meta.stockLimit===0 || (existing && (meta.stockLimit===null || existing.qty>=meta.stockLimit))) {
      return meta.stockLimit===null ? 'Check stock on BrickLink' : 'Stock limit reached';
    }
    const labels={color:meta.color,cond:meta.cond};
    if(existing) Object.assign(existing,labels,{qty:existing.qty+1});
    else items.push({...product,...labels,qty:1});
    return '';
  }
  function add(product, listing) {
    const items=read(), existing=items.find(i=>sameLot(i,product));
    const notice=mutateAdd(items,existing,product,listing);
    if(!notice) write(items);
    return notice;
  }
  function toggle(product, listing) {
    const items=read(), index=items.findIndex(i=>sameLot(i,product)), existing=items[index];
    if(existing?.storefrontUnit===true) {
      if(existing.qty===1) items.splice(index,1);
      else { existing.qty-=1; delete existing.storefrontUnit; }
      write(items);
      return {selected:false,notice:''};
    }
    if(!/^\d{4,15}$/.test(String(product?.lot)) || !String(product?.no??'').trim()) {
      return {selected:false,notice:'Listing not available'};
    }
    // The cart stores a single price per lot. Don't reprice units already saved.
    if(existing && Number(existing.price)!==Number(product.price)) {
      return {selected:false,notice:'This lot has a different saved price. Check your cart.'};
    }
    const notice=mutateAdd(items,existing,product,listing);
    if(!notice) {
      (existing || items[items.length-1]).storefrontUnit=true;
      write(items);
    }
    return {selected:!notice,notice};
  }
  function paintButton(button, product, idle, items) {
    const active=selected(product,items);
    button.setAttribute('aria-pressed',String(active));
    button.setAttribute('aria-label','One '+(product.name||product.no)+' in your Piece Pavilion cart');
    button.title=active ? 'Remove one from your cart' : 'Add one to your cart';
    button.classList.toggle('added',active);
    if(!button._cartTimer) button.textContent=active ? 'In cart ✓' : idle;
  }
  window.ppCartItems = {read,write,add,details,loadSnapshot,key,toggle,selected,paintButton};
})();
