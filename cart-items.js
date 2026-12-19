/* Browser-only cart. Quantities use the site's inventory snapshot, not live BrickLink stock. */
(() => {
  const key = 'pp-cart';
  const count = value => value != null && /^\d+$/.test(String(value)) &&
    Number.isSafeInteger(Number(value)) ? Number(value) : null;
  const variant = row => ({
    color: typeof row.color === 'string' ? row.color : '',
    cond: /^(new|n)$/i.test(row.cond || '') ? 'New' : /^(used|u)$/i.test(row.cond || '') ? 'Used' : '',
    stockLimit: count(row.stockLimit ?? row.qty)
  });
  const sameLot = (left,right) => String(left.lot) === String(right.lot) && String(left.no) === String(right.no);
  let pending, snapshot;
  function loadSnapshot() {
    return pending ||= fetch('/finder-data.json', {cache:'no-cache',signal:AbortSignal.timeout?.(8000)})
      .then(r=>{if(!r.ok)throw Error('Inventory unavailable');return r.json();})
      .then(data=>{
        if(!Array.isArray(data.items)||Number(data.count)!==data.items.length)throw Error('Invalid inventory');
        snapshot=new Map();
        for(const row of data.items) {
          if(!row || !/^\d{4,15}$/.test(String(row.lot)))continue;
          const key=String(row.lot);
          snapshot.set(key,snapshot.has(key)?null:row);
        }
      }).catch(()=>{pending=null;});
  }
  function details(item) {
    const row=snapshot?.get(String(item.lot));
    const live=row && sameLot(row,item) ? variant(row) : null;
    const stored=variant({color:item.color,cond:item.cond,stockLimit:item.stockLimit});
    return {
      color:live?.color || stored.color, cond:live?.cond || stored.cond,
      stockLimit:live?.stockLimit ?? stored.stockLimit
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
  function add(product, listing) {
    const items=read(), existing=items.find(i=>sameLot(i,product));
    const meta=listing && sameLot(listing,product) ? variant(listing) : details(existing||product);
    if(meta.stockLimit===0 || (existing && (meta.stockLimit===null || existing.qty>=meta.stockLimit))) {
      return meta.stockLimit===null ? 'Check stock on BrickLink' : 'Stock limit reached';
    }
    if(existing) Object.assign(existing,meta,{qty:existing.qty+1});
    else items.push({...product,...meta,qty:1});
    write(items);
    return '';
  }
  window.ppCartItems = {read,write,add,details,loadSnapshot,key};
})();
