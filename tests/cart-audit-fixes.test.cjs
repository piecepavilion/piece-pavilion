const test=require('node:test'), assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs');
const core=fs.readFileSync('cart-items.js','utf8');
const ui=fs.readFileSync('script.js','utf8').split('// ----- cart page -----')[1].split('// ===== HERO US MAP')[0];
const DAY=Date.parse('2026-12-21T00:40:00Z');
const series={lot:'515774890',no:'71051-1',name:'Series 28',cond:'New',color:'',price:6,img:''};
const black={lot:'576608533',no:'2479',name:'Black Propeller',cond:'Used',color:'Black',price:.02,img:''};
const duplicateBlack={...black,lot:'561600760',qty:99,price:.01};
const finder={count:2,items:[{...series,qty:70},duplicateBlack]};
const stock={version:1,observedAt:new Date(DAY).toISOString(),rows:[{...series,qty:7,cents:600},{...black,qty:5,cents:2},{...duplicateBlack,qty:1,cents:1}]};
const offer={id:series.lot,no:series.no,regularCents:600,discountPct:10,status:'active',
  endsAt:new Date(DAY+10_000).toISOString(),verifiedUntil:new Date(DAY+60_000).toISOString(),
  hideAt:new Date(DAY+100_000).toISOString(),bricklinkUrl:'https://store.bricklink.com/PiecePavilion?itemID='+series.lot};
const flush=()=>new Promise(done=>setImmediate(done));
async function rig({saved=[],now=DAY,data=stock,deals=[offer],failed=false}={}){
 let clock=now, intervals=[];
 const callbacks={},state={'pp-cart':JSON.stringify(saved)},status={},root={innerHTML:'',
  querySelector(){return null},querySelectorAll(){return[]},addEventListener(k,v){callbacks[k]=v}};
 const document={getElementById:id=>id==='cart-root'?root:status,addEventListener(){}};
 const localStorage={getItem:k=>state[k]??null,setItem:(k,v)=>{state[k]=v}};
 const fetch=async url=>({ok:!(failed&&url==='/cart/stock.json'),json:async()=>
   url==='/finder-data.json'?finder:url==='/cart/stock.json'?data:{serverNow:clock,deals}});
 class Clock extends Date{static now(){return clock}}
 const win={addEventListener(){},dispatchEvent(){}};
 const seen={document,window:win,localStorage,fetch,Date:Clock,performance:{now:()=>clock-DAY},
   setInterval(fn){intervals.push(fn)},URL,AbortSignal,Event,CustomEvent:Event,
   STORE_URL:'https://store.bricklink.com/PiecePavilion',esc:s=>s};
 vm.runInNewContext(core,seen);
 vm.runInNewContext(ui,seen);
 await flush();
 function press(item,action){
   const row={dataset:{cartLot:item.lot,cartNo:item.no}};
   const button={dataset:{cartAction:action},closest:()=>row};
   callbacks.click({target:{closest:s=>s==='button[data-cart-action]'?button:null}});
 }
 return {cart:win.ppCartItems,root,press,async advance(ms){clock+=ms; for(const fn of intervals)fn();await flush();}};
}
for(const entryPrice of [5.4,6]){
 test('Series 28 from '+entryPrice+' uses verified sale for a saved cart, then stops at expiry',async()=>{
  const t=await rig({saved:[{...series,price:entryPrice,qty:2}]});
  assert.match(t.root.innerHTML,/class="total">\$10.80/);
  const switched=t.cart.toggle({...series,price:entryPrice===6?5.4:6});
  assert.equal(switched.notice,'');
  assert.equal(t.cart.read()[0].qty,3);
  assert.equal(t.cart.estimatedCents(t.cart.read()[0]),540);
  await t.advance(10_000);
  assert.match(t.root.innerHTML,/class="total">\$18.00/);
 });
}
test('only an active, verified same catalog and exact lot can discount a cart',async()=>{
 for(const bad of [[{...offer,no:'wrong'}],[{...offer,bricklinkUrl:'https://store.bricklink.com/PiecePavilion?itemID=9'}],
   [offer,{...offer}], [{...offer,verifiedUntil:new Date(DAY).toISOString()}]]){
  const t=await rig({saved:[{...series,qty:1}],deals:bad});
  assert.match(t.root.innerHTML,/class="total">\$6.00/);
 }
});
test('the new black propeller goes to 5, never borrows 99 from Finder and stays removable',async()=>{
 const t=await rig({saved:[{...black,price:.03,qty:1,storefrontUnit:true}]});
 assert.match(t.root.innerHTML,/5 shown in stock as of/);
 assert.match(t.root.innerHTML,/itemID=576608533/);
 for(let i=0;i<9;i++)t.press(black,'more');
 assert.equal(t.cart.read()[0].qty,5);
 assert.match(t.root.innerHTML,/class="total">\$0.10/);
 t.press(black,'less');
 assert.equal(t.cart.read()[0].qty,4);
 t.press(black,'remove'); assert.match(t.root.innerHTML,/Your cart is empty/);
});
test('stock fails closed at the exact age limit, or with different lot, duplicate or wrong variant',async()=>{
 const limit=360*60_000;
 const row=stock.rows[1];
 for(const cases of [{now:DAY+limit},{data:{...stock,rows:[stock.rows[2]]}},
   {data:{...stock,rows:[row,row]}},{data:{...stock,rows:[{...row,cond:'New'}]}},{failed:true}]){
  const t=await rig({saved:[{...black,qty:2}],...cases});
  assert.match(t.root.innerHTML,/Stock couldn’t be verified/);
  t.press(black,'more'); assert.equal(t.cart.read()[0].qty,2);
  t.press(black,'less'); assert.equal(t.cart.read()[0].qty,1);
  t.press(black,'less'); assert.match(t.root.innerHTML,/Your cart is empty/);
 }
 const t=await rig({saved:[{...black,qty:1}],now:DAY+limit-1});
 assert.match(t.root.innerHTML,/5 shown/);
 await t.advance(1);
 assert.match(t.root.innerHTML,/Stock couldn’t be verified/);
});
