// node --test tests/inventory-exact-lots.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const page = fs.readFileSync(path.join(__dirname,'../parts/index.html'),'utf8');
const start=page.indexOf('    const TLET'), end=page.indexOf('    const pageSize',start);
assert.ok(start>=0 && end>start, 'Read inventory logic from the actual public page');
const {reconcileExactLots,validLot}=new Function(page.slice(start,end)+'\nreturn {reconcileExactLots,validLot};')();
const finder=(o={})=>({lot:'562688352',no:'14419',name:'Tow ball plate',cat:'Plate, Modified',
  color:'Dark Bluish Gray',color_id:'85',cond:'Used',type:'PART',price:.05,qty:3,...o});
const exact=(o={})=>({lot:'562688352',no:'14419',color:'Dark Bluish Gray',cond:'Used',qty:3,cents:5,...o});
const newBulk=(o={})=>exact({lot:'496234794',cond:'New',qty:500,cents:21,...o});
const feed=rows=>({version:1,observedAt:new Date().toISOString(),rows});
const reconcile=(f,s,n)=>reconcileExactLots(f.filter(validLot),feed(s),n ? feed(n):null);

test('recovers a distinct new-condition bulk lot and matches minimum quantity',()=>{
  const {items}=reconcile([finder()],[exact(),newBulk()]);
  assert.equal(items.length,2);
  assert.deepEqual(items.filter(x=>x.qty>=4).map(x=>[x.lot,x.qty,x.cond,x.price]),[['496234794',500,'New',.21]]);
  assert.equal(items[1].color_id,'85');
});
test('same color/condition duplicate lots remain distinct rather than summing quantities',()=>{
  const {items}=reconcile([finder({qty:503})],[exact(),newBulk({cond:'Used'})]);
  assert.equal(items[0].qty,3);
  assert.equal(items[1].qty,500);
  assert.equal(new Set(items.map(x=>x.lot)).size,2);
});
test('an unknown new-only catalog may be sourced from matching exact New Items metadata',()=>{
  const stock=exact({lot:'577396118',no:'2431pb0499',color:'Dark Blue',cond:'New',qty:2,cents:24});
  const meta={...stock,qty:99,cents:999,type:'PART',name:'Tile 1 x 4 with Solar Panels Pattern',color_id:'63'};
  const {items}=reconcile([finder()],[exact(),stock],[meta]);
  assert.deepEqual(items.map(x=>[x.lot,x.qty,x.price,x.name]),[
    ['562688352',3,.05,'Tow ball plate'],['577396118',2,.24,meta.name]]);
});
test('New Items never proves stock on its own, or supplies metadata for a conflicting exact lot',()=>{
  const stock=exact({lot:'577396118',no:'2431pb0499',color:'Dark Blue',cond:'New',qty:2,cents:24});
  const meta={...stock,type:'PART',name:'Tile',color_id:'63'};
  assert.equal(reconcile([finder()],[exact()],[meta]).items.length,1);
  assert.equal(reconcile([finder()],[exact(),stock],[{...meta,cond:'Used'}]).items.length,1);
});
test('duplicate or mismatched lot IDs fail closed; zero stock is excluded',()=>{
  assert.equal(reconcile([finder()],[exact(),newBulk(),newBulk()]).items.length,1);
  assert.equal(reconcile([finder(),finder()],[exact()]).items.length,0);
  assert.equal(reconcile([finder()],[exact({cond:'New'})]).items.length,0);
  assert.equal(reconcile([finder()],[exact(),newBulk({qty:0})]).items.length,1);
});
test('ambiguous catalog type/metadata or unknown color does not fabricate a listing',()=>{
  const ambiguous=finder({lot:'123456789',type:'MINIFIG',name:'Different'});
  assert.equal(reconcile([finder(),ambiguous],[exact(),newBulk()]).items.length,1);
  assert.equal(reconcile([finder()],[exact(),newBulk({color:'Unknown Color'})]).items.length,1);
  assert.equal(reconcile([finder()],[exact(),newBulk({cents:-1})]).items.length,1);
});
test('two matching New Items rows for the same lot are ambiguous and omitted',()=>{
  const stock=exact({lot:'577396118',no:'2431pb0499',color:'Dark Blue',cond:'New',qty:2,cents:24});
  const meta={...stock,type:'PART',name:'Tile',color_id:'63'};
  assert.equal(reconcile([finder()],[exact(),stock],[meta,meta]).items.length,1);
});

test('a stalled optional New Items request or body cannot block required inventory',async()=>{
  assert.ok(page.includes('window.ppCartItems?.loadOffers?.(), loadLatestInventoryMetadata()]'));
  const stalled=new Promise(()=>{});
  for (const mockFetch of [()=>stalled,()=>Promise.resolve({ok:true,json:()=>stalled})]){
    let requestSignal;
    const loadLatestInventoryMetadata=new Function('fetch',page.slice(start,end)+'\nreturn loadLatestInventoryMetadata;')(
      (...args)=>{requestSignal=args[1].signal;return mockFetch(...args);});
    const [finderData,stockData,,latest]=await Promise.all([
      Promise.resolve([finder()]),Promise.resolve(feed([exact(),newBulk()])),Promise.resolve(),loadLatestInventoryMetadata(15)
    ]);
    assert.equal(latest,null);
    assert.equal(requestSignal.aborted,true);
    assert.deepEqual(reconcileExactLots(finderData,stockData,latest).items.map(x=>x.qty),[3,500]);
  }
});
test('optional metadata still arrives if fast; HTTP and parsing errors degrade gracefully',async()=>{
  const payload=feed([exact()]);
  const extract=mockFetch=>new Function('fetch',page.slice(start,end)+'\nreturn loadLatestInventoryMetadata;')(mockFetch);
  assert.equal(await extract(async()=>({ok:true,json:async()=>payload}))(100),payload);
  assert.equal(await extract(async()=>({ok:false}))(100),null);
  assert.equal(await extract(async()=>({ok:true,json:async()=>{throw Error('invalid JSON');}}))(100),null);
});
