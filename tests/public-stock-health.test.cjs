'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {audit,summary,getJson,mount,WARN,LIMIT}=require('../employees/inventory/public-stock-health.js');
const now=Date.parse('2026-12-27T02:20:00Z');
const row={lot:'577396137',no:'3299',color:'Yellow',cond:'New',qty:4,cents:14};
const other={lot:'577396136',no:'15210pb084',color:'White',cond:'New',qty:1,cents:45};
const feed=(rows,age=0)=>({version:1,observedAt:new Date(now-age).toISOString(),rows});
const fresh=feed([row,other]);
const newItems=feed([row]);
test('healthy exact feed overlap and Eastern observation stamp',()=>{
  const v=audit(fresh,newItems,now);
  assert.equal(v.state,'healthy');assert.equal(v.stockLots,2);assert.equal(v.matched,1);
  assert.match(summary(v),/Dec 26, 2026, 9:20 PM EST/);
  assert.match(summary(v),/1 of 1 New Items match/);
});
test('4-hour warning and exact 6-hour cart limit boundaries',()=>{
  assert.equal(audit(feed([row],WARN-1),newItems,now).state,'healthy');
  assert.equal(audit(feed([row],WARN),newItems,now).state,'warning');
  assert.equal(audit(feed([row],LIMIT-1),newItems,now).state,'warning');
  assert.equal(audit(feed([row],LIMIT),newItems,now).state,'stale');
  assert.equal(audit(feed([row],LIMIT+1),null,now).state,'stale');
});
test('missing lot and any mismatched exact identity or price/quantity warn',()=>{
  assert.equal(audit(fresh,feed([{...row,lot:'577396135'}]),now).missing,1);
  for(const [key,value] of Object.entries({no:'3001',color:'Blue',cond:'Used',qty:2,cents:16})){
    const v=audit(fresh,feed([{...row,[key]:value}]),now);
    assert.equal(v.mismatched,1);assert.equal(v.state,'warning');
  }
});
test('legacy N/U alias accepted only for New Items',()=>{
  assert.equal(audit(fresh,feed([{...row,cond:'N'}]),now).matched,1);
  assert.equal(audit(feed([{...row,cond:'N'}]),newItems,now).state,'unverified');
});
test('duplicate / malformed / future / ambiguous dates never show healthy',()=>{
  for(const x of [feed([row,row]),feed([{...row,qty:0}]),feed([{...row,cents:-1}]),feed([{...row,lot:5}]),feed([row],-1),
    {...fresh,observedAt:'2026-12-26T21:00:00'}, {...fresh,version:3}, null]){
    assert.equal(audit(x,newItems,now).state,'unverified');
  }
  assert.equal(audit(fresh,feed([row,row]),now).state,'unverified');
});
test('empty feeds and unavailable comparison do not show healthy',()=>{
  assert.equal(audit(feed([]),newItems,now).state,'warning');
  assert.equal(audit(fresh,feed([]),now).state,'warning');
  const v=audit(fresh,null,now);
  assert.equal(v.state,'unverified');assert.equal(v.stockLots,2);assert.equal(v.matched,null);
});
test('network and JSON body stalls time out; successful and bad response settle',async()=>{
  let signal;
  await assert.rejects(getJson('/cart/stock.json',(_,opts)=>{signal=opts.signal;return new Promise(()=>{});},8),/timed out/);
  assert.equal(signal.aborted,true);
  await assert.rejects(getJson('/cart/stock.json',()=>Promise.resolve({ok:true,json:()=>new Promise(()=>{})}),8),/timed out/);
  await assert.rejects(getJson('/cart/stock.json',()=>Promise.resolve({ok:false}),8),/unavailable/);
  const got=await getJson('/cart/stock.json',(_,opts)=>{
    assert.equal(opts.credentials,'omit');assert.equal(opts.cache,'no-cache');return Promise.resolve({ok:true,json:async()=>fresh});
  },50);
  assert.deepEqual(got,fresh);
});
test('Staff entry point renders healthy result, rechecks, and recovers from unavailable feeds',async()=>{
  const listeners={};
  const elements={'public-stock-health':{dataset:{}},'public-stock-status':{},'public-stock-details':{},
    'public-stock-recheck':{addEventListener(name,fn){listeners[name]=fn;}}};
  const doc={getElementById:id=>elements[id]};
  let fails=false,calls=[];
  const fetcher=async (url,opts)=>{
    calls.push(url);assert.equal(opts.credentials,'omit');if(fails&&url.includes('latest'))throw Error('network');
    return {ok:true,json:async()=>url.includes('stock.json')?fresh:newItems};
  };
  await mount(doc,fetcher,()=>now);
  assert.equal(elements['public-stock-health'].dataset.health,'healthy');
  assert.equal(elements['public-stock-recheck'].disabled,false);
  assert.match(elements['public-stock-details'].textContent,/1 of 1 New Items match/);
  assert.deepEqual(calls,['/cart/stock.json','/new-items/latest.json']);
  fails=true;const p=listeners.click();assert.equal(elements['public-stock-recheck'].disabled,true);
  assert.equal(listeners.click(),p);await p;
  assert.equal(elements['public-stock-health'].dataset.health,'unverified');
  fails=false;await listeners.click();
  assert.equal(elements['public-stock-health'].dataset.health,'healthy');assert.equal(calls.length,6);
});
