(() => {
  const endpoint='/employees/api/spotlight/clearance';
  const core=window.PPClearanceCore;
  let latestRevision=null, serverBase=Date.now(), checkedAt=performance.now();
  const useClock=x=>{if(Number.isFinite(x.serverNow)){serverBase=x.serverNow;checkedAt=performance.now();}};
  async function request(query='',payload){
    const opts={cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(22000)};
    if(payload)Object.assign(opts,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const r=await fetch(endpoint+query,opts);
    if(r.redirected||r.status===401||r.status===403)throw Error('Sign back in to Staff, then reload the Clearance Editor.');
    let x;try{x=await r.json();}catch(_){throw Error('Could not read the Clearance service.');}
    if(!r.ok)throw Error(typeof x?.error==='string'?x.error:'Could not complete the Clearance request.');
    useClock(x);
    return x;
  }
  const update=x=>{if(!Number.isSafeInteger(x.revision)||!Array.isArray(x.deals))throw Error('Unexpected Clearance response. Reload the editor.');latestRevision=x.revision;return x;};
  window.PPClearanceStaffAPI={
    clock:()=>serverBase+Math.max(0,performance.now()-checkedAt),
    phase:core.phase,saleCents:core.saleCents,fromEasternInput:core.fromEasternInput,toEasternInput:core.toEasternInput,
    async list(){return update(await request()).deals;},
    async lookup(q){const x=await request('?lookup='+encodeURIComponent(q));if(!Array.isArray(x.listings))throw Error('Unexpected inventory response.');return x.listings;},
    async save(d){
      if(latestRevision===null)throw Error('Reload Staff before saving.');
      const {id,regularCents,discountPct,category,endsAt,confirmBricklinkPrice}=d;
      return update(await request('',{action:'save',revision:latestRevision,id,regularCents,discountPct,category,endsAt,confirmBricklinkPrice})).saved;
    },
    async remove(id){if(latestRevision===null)throw Error('Reload Staff before removing a deal.');update(await request('',{action:'remove',revision:latestRevision,id}));}
  };
})();
