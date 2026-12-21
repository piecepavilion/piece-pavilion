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
  let exactRequest, exactStock=null, exactState='unchecked', stockAttempt=0;
  // This is a timestamped BrickLink snapshot, not reserved stock. Normal
  // Actions refreshes sometimes arrive hours apart; never use a snapshot over 6h old.
  const maxStockAge=6*60*60*1000;
  function loadExactStock(force=false) {
    if(exactRequest) return exactRequest;
    if(!force && exactState!=='unchecked' && Date.now()-stockAttempt<60_000) return Promise.resolve();
    stockAttempt=Date.now(); exactState='checking';
    exactRequest=fetch('/cart/stock.json',{cache:'no-cache',credentials:'omit',signal:AbortSignal.timeout?.(8000)})
      .then(r=>{if(!r.ok)throw Error('Stock unavailable');return r.json();})
      .then(data=>{
        const observed=time(data.observedAt), now=Date.now();
        if(data.version!==1 || !Array.isArray(data.rows) || data.rows.length>8000 ||
          !Number.isFinite(observed)||observed>now||now-observed>=maxStockAge)throw Error('Stale stock');
        const rows=new Map();
        for(const row of data.rows) {
          const lot=row?.lot;
          if(typeof lot!=='string'||!/^\d{4,15}$/.test(lot))throw Error('Invalid lot');
          if(rows.has(lot)){rows.set(lot,null);continue;}
          const valid=typeof row.no==='string'&&row.no.length>0&&row.no.length<=64&&
            typeof row.color==='string'&&row.color.length<=80&&['New','Used'].includes(row.cond)&&
            Number.isSafeInteger(row.qty)&&row.qty>0&&Number.isSafeInteger(row.cents)&&row.cents>0;
          rows.set(lot,valid?row:null);
        }
        exactStock={rows,observed,expires:observed+maxStockAge};exactState='ready';
      }).catch(()=>{exactState='failed';}).finally(()=>{exactRequest=null;});
    return exactRequest;
  }
  function stock(item) {
    const base=variant(item);
    const row=exactStock && Date.now()<exactStock.expires ? exactStock.rows.get(String(item.lot)) : null;
    if(row && sameLot(row,item) && (!base.cond||row.cond===base.cond) && (!base.color||row.color===base.color)) {
      return {color:row.color,cond:row.cond,stockLimit:row.qty,stockState:'exact',unitCents:row.cents,observed:exactStock.observed};
    }
    return {color:base.color,cond:base.cond,stockLimit:null,stockState:exactState==='checking'?'checking':'unverified'};
  }
  let offerRequest, offers=null, offersObserved=0, offersServerTime=0;
  const cents = value => typeof value==='number' && Number.isFinite(value) && value>=0 &&
    Number.isSafeInteger(Math.round(value*100)) ? Math.round(value*100) : null;
  const time = value => typeof value==='string' ? Date.parse(value) : NaN;
  const maxOfferAge = 60_000;
  const offerTime = () => offersServerTime + Math.max(0, performance.now()-offersObserved);
  function loadOffers(force=false) {
    if(offerRequest) return offerRequest;
    if(!force && offers && performance.now()-offersObserved<maxOfferAge) return Promise.resolve();
    const requested=performance.now();
    offerRequest=fetch('/spotlight/data.json?section=clearance',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout?.(8000)})
      .then(r=>{if(!r.ok)throw Error('Clearance unavailable');return r.json();})
      .then(data=>{
        if(!Array.isArray(data.deals)||data.deals.length>100||
           !Number.isSafeInteger(data.serverNow)||data.serverNow<=0) throw Error('Invalid Clearance data');
        const next=new Map();
        for(const row of data.deals) {
          const lot=String(row?.id??'');
          if(!/^\d{4,15}$/.test(lot))continue;
          if(next.has(lot)){next.set(lot,null);continue;}
          let link; try {link=new URL(row.bricklinkUrl);} catch (_) {next.set(lot,null);continue;}
          const pct=row.discountPct, regular=row.regularCents;
          const until=Math.min(time(row.endsAt),time(row.verifiedUntil),time(row.hideAt));
          if(row.status!=='active'||typeof row.no!=='string'||!row.no||
             !Number.isSafeInteger(regular)||regular<=0||
             !Number.isFinite(pct)||pct<=0||pct>100||!Number.isFinite(until)||
             link.origin!=='https://store.bricklink.com'||link.username||link.password||
             link.pathname.toLowerCase()!=='/piecepavilion'||
             link.searchParams.getAll('itemID').length!==1||link.searchParams.get('itemID')!==lot) {
            next.set(lot,null);continue;
          }
          const reduced=Number.isSafeInteger(row.saleCents)&&row.saleCents>=0&&row.saleCents<regular
            ? row.saleCents : Math.round(regular*(100-pct)/100);
          next.set(lot,reduced>=0&&reduced<regular?{lot,no:row.no,cents:reduced,until}:null);
        }
        offers=next;
        // Elapsed request time biases toward ending offers early, never late.
        offersObserved=requested; offersServerTime=data.serverNow;
      }).catch(()=>{offers=null;}).finally(()=>{offerRequest=null;});
    return offerRequest;
  }
  function estimatedCents(item, recentCents=null) {
    const offer=offers?.get(String(item.lot));
    if(offer && performance.now()-offersObserved<maxOfferAge &&
       sameLot(offer,item) && offerTime()<offer.until) return offer.cents;
    const row=snapshot?.get(String(item.lot));
    return recentCents ?? (row && sameLot(row,item)?cents(row.price):null) ?? cents(item.price) ?? 0;
  }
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
    const labels=listing && sameLot(listing,product) ? variant(listing) : details(existing||product);
    const checked=stock({...product,color:existing?.color||labels.color,cond:existing?.cond||labels.cond});
    const meta={color:checked.color||labels.color,cond:checked.cond||labels.cond,stockLimit:checked.stockLimit};
    if(meta.stockLimit===0 || (existing && (meta.stockLimit===null || existing.qty>=meta.stockLimit))) {
      return meta.stockLimit===null ? 'Check stock on BrickLink' : 'Stock limit reached';
    }
    const labelsForCart={color:meta.color,cond:meta.cond};
    if(existing) Object.assign(existing,labelsForCart,{qty:existing.qty+1});
    else items.push({...product,...labelsForCart,qty:1});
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
    // Price estimates can change; exact lot identity and stock determine whether another unit fits.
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
  window.ppCartItems = {read,write,add,details,loadSnapshot,loadExactStock,stock,loadOffers,estimatedCents,key,toggle,selected,paintButton};
})();
