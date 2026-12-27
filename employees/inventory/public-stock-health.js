/* A staff-only display of two PUBLIC snapshots. No inventory writes or jobs. */
(function () {
  'use strict';
  const HOUR=60*60*1000;
  const WARN=4*HOUR;
  const LIMIT=6*HOUR; // Match the cart's exact-stock guard.
  const validLot=value=>typeof value==='string'&&/^\d{4,15}$/.test(value);
  const normalCondition=value=>value==='N'?'New':value==='U'?'Used':value;
  const timestamp=value=>typeof value==='string'&&/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)?Date.parse(value):NaN;

  function readFeed(feed,now,latest) {
    const observed=timestamp(feed?.observedAt);
    if(feed?.version!==1||!Array.isArray(feed.rows)||feed.rows.length>(latest?30:8000)||
       !Number.isFinite(observed)||observed>now)throw Error('Unverified timestamp or format');
    const rows=new Map();
    for(const row of feed.rows) {
      const lot=row?.lot;
      const cond=latest?normalCondition(row?.cond):row?.cond;
      if(!validLot(lot)||rows.has(lot)||typeof row.no!=='string'||!row.no||row.no.length>64||
         typeof row.color!=='string'||row.color.length>80||!['New','Used'].includes(cond)||
         !Number.isSafeInteger(row.qty)||row.qty<=0||!Number.isSafeInteger(row.cents)||row.cents<=0)
        throw Error('Unverified listing data');
      rows.set(lot,{no:row.no,color:row.color,cond,qty:row.qty,cents:row.cents});
    }
    return {observed,rows};
  }

  function audit(stockFeed,latestFeed,now=Date.now()) {
    let stock,latest;
    try {stock=readFeed(stockFeed,now,false);} catch (_) {}
    try {latest=readFeed(latestFeed,now,true);} catch (_) {}
    const result={checkedAt:now,state:'unverified',label:'Could not verify public stock',observed:stock?.observed??null,
      age:stock?now-stock.observed:null,stockLots:stock?.rows.size??null,latestLots:latest?.rows.size??null,
      missing:null,mismatched:null,matched:null};
    if(!stock)return result;
    if(latest){
      let missing=0,mismatched=0,matched=0;
      for(const [lot,current] of latest.rows){
        const exact=stock.rows.get(lot);
        if(!exact)missing++;
        else if(['no','color','cond','qty','cents'].some(key=>exact[key]!==current[key]))mismatched++;
        else matched++;
      }
      Object.assign(result,{missing,mismatched,matched});
    }
    if(result.age>=LIMIT)Object.assign(result,{state:'stale',label:'Stale — cart quantity increases may be disabled'});
    else if(!latest)Object.assign(result,{state:'unverified',label:'New Items feed could not be verified'});
    else if(!stock.rows.size||!latest.rows.size||result.missing||result.mismatched)
      Object.assign(result,{state:'warning',label:'Public stock and New Items need attention'});
    else if(result.age>=WARN)Object.assign(result,{state:'warning',label:'Stock snapshot nearing six-hour cutoff'});
    else Object.assign(result,{state:'healthy',label:'Public stock and New Items agree'});
    return result;
  }

  function stamp(observed){
    return new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',
      year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(observed);
  }

  function summary(result){
    const lines=['Checked '+stamp(result.checkedAt)+'.'];
    if(result.observed!==null){
      const total=Math.floor(result.age/60000);
      lines.push('Stock observed '+stamp(result.observed)+' ('+Math.floor(total/60)+'h '+total%60+'m ago).');
      lines.push(result.stockLots.toLocaleString('en-US')+' stock rows in snapshot.');
    }
    if(result.matched!==null){
      lines.push(result.matched+' of '+result.latestLots+' New Items match the cart stock snapshot; '+
        result.missing+' missing, '+result.mismatched+' different.');
    }else lines.push('Could not compare both feeds.');
    return lines.join(' ');
  }

  // Bound both HTTP and response-body time, including browsers without AbortSignal.timeout.
  async function getJson(path,fetcher=fetch,deadline=8000){
    const controller=new AbortController();
    let timer;
    try {
      return await Promise.race([
        Promise.resolve().then(()=>fetcher(path,{credentials:'omit',cache:'no-cache',signal:controller.signal}))
          .then(response=>{if(!response.ok)throw Error('Feed unavailable');return response.json();}),
        new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Feed timed out'));},deadline);})
      ]);
    }finally{clearTimeout(timer);}
  }

  function mount(doc,fetcher=fetch,clock=Date.now){
    const root=doc.getElementById('public-stock-health');
    const status=doc.getElementById('public-stock-status');
    const details=doc.getElementById('public-stock-details');
    const button=doc.getElementById('public-stock-recheck');
    if(!root||!status||!details||!button)return;
    let pending;
    function check(){
      if(pending)return pending;
      root.dataset.health='checking';
      status.textContent='Checking public stock…';
      details.textContent='';
      button.disabled=true;
      pending=Promise.allSettled([
        getJson('/cart/stock.json',fetcher),
        getJson('/new-items/latest.json',fetcher)
      ]).then(([stock,latest])=>{
        const result=audit(stock.status==='fulfilled'?stock.value:null,latest.status==='fulfilled'?latest.value:null,clock());
        root.dataset.health=result.state;
        status.textContent=result.label;
        details.textContent=summary(result);
        return result;
      }).finally(()=>{button.disabled=false;pending=null;});
      return pending;
    }
    button.addEventListener('click',check);
    return check();
  }

  if(typeof module==='object'&&module.exports)module.exports={audit,summary,getJson,mount,WARN,LIMIT};
  if(typeof document!=='undefined')mount(document);
})();
