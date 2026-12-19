(() => {
  const host=document.getElementById('pp-clearance-storefront');
  if(!host||!window.PPClearanceStorefront)return;
  const route='/spotlight/data.json?section=clearance';
  const listeners=new Set();
  let base=Date.now(), observed=performance.now(), trigger=0;
  const clock=()=>base+Math.max(0,performance.now()-observed);
  const notify=()=>{for(const run of listeners)run();};
  const phase=(d,now)=>{
    if(!['active','over'].includes(d.status)||!Number.isFinite(Date.parse(d.hideAt))||now>=Date.parse(d.hideAt))return 'hidden';
    if(d.status==='over'||now>=Date.parse(d.endsAt))return 'over';
    return Number.isFinite(Date.parse(d.verifiedUntil))&&now<Date.parse(d.verifiedUntil)?'active':'hidden';
  };
  const api={
    clock,phase,
    async list(){
      const r=await fetch(route,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(12000)});
      if(!r.ok)throw Error('Clearance could not be checked');
      const x=await r.json();
      if(!Array.isArray(x.deals)||!Number.isFinite(x.serverNow))throw Error('Unexpected Clearance response');
      base=x.serverNow;observed=performance.now();
      return x.deals;
    },
    subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);}
  };
  function recheck(){if(document.hidden||performance.now()-trigger<1000)return;trigger=performance.now();notify();}
  document.addEventListener('visibilitychange',recheck);
  window.addEventListener('pageshow',e=>{if(e.persisted)recheck();});
  setInterval(recheck,60000);
  window.PPClearanceStorefront.mount(host,api);
})();
