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
  let offerRequest, offers=null, offersObserved=0, offersServerTime=0;
  let campaignScope=null, savedCampaign=null;
  const campaignEnd=Date.parse('2027-01-01T16:46:00Z'), campaignVerified=Date.parse('2026-12-30T11:00:01Z');
  const cents = value => typeof value==='number' && Number.isFinite(value) && value>=0 &&
    Number.isSafeInteger(Math.round(value*100)) ? Math.round(value*100) : null;
  const time = value => typeof value==='string' ? Date.parse(value) : NaN;
  const maxOfferAge = 60_000;
  const offerTime = () => offersServerTime + Math.max(0, performance.now()-offersObserved);
  // Exact condition-specific scope matching the owner's uploaded bulk update.
  // Never estimate a discount on newly added or changed lots outside this snapshot.
  // Recognize the previous Staff campaign date until the saved deals are closed out.
  const legacyCampaignEnd=Date.parse('2027-01-02T17:00:00Z');
  const previousCampaignEnd=Date.parse('2027-01-01T18:00:00Z');
  const noonCampaignEnd=Date.parse('2027-01-01T17:00:00Z');
  const isCampaignDate=value=>[campaignEnd,noonCampaignEnd,previousCampaignEnd,legacyCampaignEnd].includes(time(value));
  async function loadCampaign(serverNow) {
    if(serverNow<campaignVerified || serverNow>=campaignEnd) return null;
    try {
      const get=async path=>{
        const r=await fetch(path,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout?.(4000)});
        if(!r.ok)throw Error('Campaign unavailable');
        return r.json();
      };
      const config=await get('/countdown/config.json');
      if(config.enabled!==true || !isCampaignDate(config.endsAt) ||
         !/^bricking into 2027 sale[!\s]*$/i.test(String(config.title||'').trim()))return null;
      if(savedCampaign)return savedCampaign;
      const data=await get('/cart/campaign-2027-estimates.json');
      if(data.version!==2 || time(data.verifiedAt)!==campaignVerified ||
         time(data.endsAt)!==campaignEnd || !Array.isArray(data.rows) ||
         data.rows.length<1 || data.rows.length>8000 ||
         data.rates?.New!==10 || data.rates?.Used!==20) return null;
      const rows=new Map();
      for(const [lot,no,regular,cond,exactSale] of data.rows){
        if(!/^\d{4,15}$/.test(lot)||typeof no!=='string'||!no||no.length>64||
           !Number.isSafeInteger(regular)||regular<=0||rows.has(lot)||!['New','Used'].includes(cond))return null;
        const pct=data.rates[cond], rounded=Math.round(regular*(100-pct)/100);
        // Optional exact sale cents for sub-cent base prices rounded for display.
        if(exactSale!==undefined && (!Number.isSafeInteger(exactSale)||exactSale<0||exactSale>regular||Math.abs(exactSale-rounded)>1))return null;
        rows.set(lot,{lot,no,regular,cond,pct,cents:exactSale??rounded,until:campaignEnd});
      }
      savedCampaign=rows;
      return rows;
    } catch (_) { return null; }
  }
  function loadOffers(force=false) {
    if(offerRequest) return offerRequest;
    if(!force && offers && performance.now()-offersObserved<maxOfferAge) return Promise.resolve();
    const requested=performance.now();
    offerRequest=fetch('/spotlight/data.json?section=clearance',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout?.(8000)})
      .then(r=>{if(!r.ok)throw Error('Clearance unavailable');return r.json();})
      .then(async data=>{
        if(!Array.isArray(data.deals)||data.deals.length>100||
           !Number.isSafeInteger(data.serverNow)||data.serverNow<=0) throw Error('Invalid Clearance data');
        const next=new Map();
        const campaign=await loadCampaign(data.serverNow);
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
          const current=campaign?.get(lot);
          // A stale Staff clearance record for this campaign cannot restore the former discount.
          if(isCampaignDate(row.endsAt)){
            if(!current||current.no!==row.no||current.regular!==regular){next.set(lot,null);continue;}
            next.set(lot,{...current,until:Math.min(current.until,until)});continue;
          }
          const reduced=Number.isSafeInteger(row.saleCents)&&row.saleCents>=0&&row.saleCents<regular
            ? row.saleCents : Math.round(regular*(100-pct)/100);
          next.set(lot,reduced>=0&&reduced<regular?{lot,no:row.no,cents:reduced,regular,until}:null);
        }
        // Publish both price sources atomically, so refreshing cannot flash base prices.
        offers=next; campaignScope=campaign;
        // Elapsed request time biases toward ending offers early, never late.
        offersObserved=requested; offersServerTime=data.serverNow;
      }).catch(()=>{offers=null;campaignScope=null;}).finally(()=>{offerRequest=null;});
    return offerRequest;
  }
  function offerPricingStatus() {
    const current=offers && performance.now()-offersObserved<maxOfferAge;
    if(current && (offerTime()<campaignVerified || offerTime()>=campaignEnd || campaignScope)) return 'ready';
    return offerRequest ? 'checking' : 'unverified';
  }
  function validOffer(source,item) {
    return source && performance.now()-offersObserved<maxOfferAge &&
       sameLot(source,item) && (!source.cond||!variant(item).cond||source.cond===variant(item).cond) && offerTime()<source.until ? source : null;
  }
  function campaignDeal(row) {
    if(!isCampaignDate(row.endsAt))return row;
    const candidate=validOffer(campaignScope?.get(String(row.id)),{lot:String(row.id),no:row.no,cond:row.cond});
    if(!candidate || candidate.regular!==row.regularCents || offers?.get(String(row.id))===null)return null;
    return {...row,endsAt:new Date(Math.min(time(row.endsAt),campaignEnd)).toISOString(),discountPct:candidate.pct,saleCents:candidate.cents,cond:candidate.cond};
  }
  function campaignOffer(item,regular) {
    // A contradictory/invalid Clearance record never grants a second discount.
    if(offers?.has(String(item.lot)))return null;
    const offer=validOffer(campaignScope?.get(String(item.lot)),item);
    return offer && regular===offer.regular ? offer.cents : null;
  }
  function activeOfferCents(item) {
    const offer=validOffer(offers?.get(String(item.lot)),item);
    const regular=cents(item.price);
    if(offer)return regular===offer.regular?offer.cents:null;
    return campaignOffer(item,regular);
  }
  function estimatedCents(item, recentCents=null) {
    const offer=validOffer(offers?.get(String(item.lot)),item);
    if(offer && (!Number.isSafeInteger(recentCents)||recentCents===offer.regular))return offer.cents;
    const row=snapshot?.get(String(item.lot));
    const regular=(Number.isSafeInteger(recentCents)&&recentCents>=0?recentCents:null) ??
        (row && sameLot(row,item)?cents(row.price):null) ?? cents(item.price) ?? 0;
    return campaignOffer(item,regular) ?? regular;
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
    // Price estimates can change; exact lot identity and stock determine whether another unit fits.
    const notice=mutateAdd(items,existing,product,listing);
    if(!notice) {
      (existing || items[items.length-1]).storefrontUnit=true;
      write(items);
    }
    return {selected:!notice,notice};
  }
  function buttonLabel(product,items=read()) {
    const row=items.find(item=>sameLot(item,product));
    const qty=row?.qty||0;
    const action=selected(product,items) ? 'Remove one ' : 'Add one ';
    return action+(product.name||product.no)+' '+(selected(product,items)?'from':'to')+' your Piece Pavilion cart'+(qty?' ('+qty+' in cart)':'');
  }
  function paintButton(button, product, idle, items) {
    const active=selected(product,items);
    button.setAttribute('aria-pressed',String(active));
    button.setAttribute('aria-label',buttonLabel(product,items));
    button.title=active ? 'Remove one from your cart' : 'Add one to your cart';
    button.classList.toggle('added',active);
    if(!button._cartTimer) button.textContent=active ? 'In cart ✓' : idle;
  }
  // Session-local listing clicks only. No calls out and no cross-tab shopper ID.
  const recPref='pp-cart-recommendations', recRecent='pp-cart-recent-listings', maxRecAge=2*60*60*1000;
  let fallbackPref=false;
  function recDisabled(){
    try{return localStorage.getItem(recPref)==='off'||fallbackPref;}catch(_){return true;}
  }
  function recClear(){try{sessionStorage.removeItem(recRecent);}catch(_){}}
  function recSet(isOff){
    fallbackPref=isOff;
    try{localStorage.setItem(recPref,isOff?'off':'on');}catch(_){}
    if(isOff)recClear();
  }
  function recRead(now=Date.now()){
    if(recDisabled()){recClear();return [];}
    try{
      const data=JSON.parse(sessionStorage.getItem(recRecent));
      if(!Array.isArray(data)||data.length>24)return [];
      return data.filter(e=>e&&/^\d{4,15}$/.test(e.lot)&&Number.isInteger(e.at)&&e.at<=now&&
        now-e.at<maxRecAge&&Number.isInteger(e.clicks)&&e.clicks>=1&&e.clicks<=3);
    }catch(_){return [];}
  }
  function captureListing(event){
    if(recDisabled()||event.defaultPrevented)return;
    const link=event.target?.closest?.('a[href]');
    if(!link||link.closest('#cart-pairings'))return;
    let url;
    try{url=new URL(link.href);}catch(_){return;}
    if(url.origin!=='https://store.bricklink.com'||!/^\/PiecePavilion\/?$/i.test(url.pathname))return;
    const lot=url.searchParams.get('itemID');
    if(!lot||!/^\d{4,15}$/.test(lot))return;
    const now=Date.now(), history=recRead(now), prev=history.find(e=>e.lot===lot);
    try{
      sessionStorage.setItem(recRecent,JSON.stringify([{lot,at:now,clicks:Math.min(3,(prev?.clicks||0)+1)},
        ...history.filter(e=>e.lot!==lot)].slice(0,24)));
      window.dispatchEvent(new Event('pp:cart-recommendation-change'));
    }catch(_){}
  }
  if(!/^\/employees(?:\/|$)/.test(location.pathname)){
    document.addEventListener('click',captureListing);
    window.addEventListener('storage',e=>{
      if(e.key===recPref||e.key===null){fallbackPref=false;if(recDisabled())recClear();
        window.dispatchEvent(new Event('pp:cart-recommendation-change'));}
    });
  }
  window.ppCartRecommendationSignals={off:recDisabled,setOff:recSet,recent:recRead};
  window.ppCartItems = {catalog:()=>snapshot?[...snapshot.values()].filter(Boolean):[],read,write,add,details,loadSnapshot,loadOffers,offerPricingStatus,estimatedCents,activeOfferCents,campaignDeal,key,toggle,selected,buttonLabel,paintButton};
})();
