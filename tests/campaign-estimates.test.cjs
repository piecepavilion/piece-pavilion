const assert = require('node:assert/strict');
const vm=require('node:vm'), fs=require('node:fs'), path=require('node:path');
const src=process.env.CART_TEST_SRC || fs.readFileSync(path.join(__dirname,'../cart-items.js'),'utf8');
const campaignEnd=Date.parse('2027-01-02T17:00:00Z');
const serverStart=Date.parse('2026-12-28T20:33:00Z');
const config={enabled:true,title:'Bricking into 2027 sale!!!!!!',endsAt:'2027-01-02T17:00:00.000Z'};
const manifest={version:1,verifiedAt:'2026-12-28T20:29:00Z',endsAt:'2027-01-02T17:00:00Z',
  rows:[['577396118','2431pb0499',24],['550510521','40923-1',3000],['529134082','col470',600],
    ['577592050','4589',5],['515781752','60481-1',1600],['515782158','60482-1',1600]],
  exceptions:[['515781752','60481-1',1600,30],['515782158','60482-1',1600,30]]};
const tile={lot:'577396118',no:'2431pb0499',price:.24},shrek={lot:'550510521',no:'40923-1',price:30},
  bunny={lot:'529134082',no:'col470',price:6},cone={lot:'577592050',no:'4589',price:.05},
  police={lot:'515781752',no:'60481-1',price:16},fire={lot:'515782158',no:'60482-1',price:16};
const deal=(p,server,regular=Math.round(p.price*100),pct=20)=>({id:p.lot,no:p.no,status:'active',
  regularCents:regular,discountPct:pct,endsAt:new Date(campaignEnd).toISOString(),
  verifiedUntil:new Date(server+100000).toISOString(),hideAt:new Date(campaignEnd+100000).toISOString(),
  bricklinkUrl:'https://store.bricklink.com/PiecePavilion?itemID='+p.lot});
function make(overrides={}){
 let elapsed=0, calls=[], state={serverNow:serverStart,cfg:config,data:manifest,clearance:[deal(tile,serverStart),deal(shrek,serverStart)],...overrides};
 const c={URL,Date,AbortSignal,performance:{now:()=>elapsed},location:{pathname:'/'},
  window:{addEventListener(){},dispatchEvent(){}},document:{addEventListener(){}},
  localStorage:{getItem:()=>null},sessionStorage:{getItem:()=>null},fetch:async url=>{
    calls.push(url);
    if(state.fail||url==='/countdown/config.json' && state.cfg===null)return {ok:false};
    const data=url.startsWith('/spotlight')?{serverNow:state.serverNow,deals:state.clearance}:
      url==='/countdown/config.json'?state.cfg:url==='/cart/campaign-2027-estimates.json'?state.data:null;
    return {ok:!!data,json:async()=>data};
  }};
 vm.runInNewContext(src,c);
 return {cart:c.window.ppCartItems,state,calls,time:n=>elapsed=n};
}
(async()=>{
 const a=make();await a.cart.loadOffers();
 assert.equal(a.cart.activeOfferCents(tile),19);
 assert.equal(a.cart.activeOfferCents(shrek),2400);
 assert.equal(a.cart.estimatedCents({...tile,price:.19},24),19);
 assert.equal(a.cart.estimatedCents(tile,25),25);
 assert.equal(a.cart.activeOfferCents(bunny),480);
 assert.equal(a.cart.estimatedCents({...bunny,price:4.8},600),480);
 assert.equal(a.cart.activeOfferCents(cone),4);
 assert.equal(a.cart.activeOfferCents(police),1120);
 assert.equal(a.cart.activeOfferCents(fire),1120);
 assert.equal(a.cart.activeOfferCents({...bunny,lot:'999999999'}),null);
 assert.equal(a.cart.activeOfferCents({...bunny,no:'wrong'}),null);
 assert.equal(a.cart.activeOfferCents({...bunny,price:4.8}),null);
 assert.equal(a.cart.activeOfferCents({...bunny,price:7}),null);
 assert.equal(a.cart.estimatedCents(bunny,700),700);
 assert.equal(a.cart.estimatedCents({...bunny,price:4.8}),480);
 a.time(60001);assert.equal(a.cart.activeOfferCents(bunny),null);
 a.state.serverNow+=60001; await a.cart.loadOffers(true);
 assert.equal(a.cart.activeOfferCents(bunny),480);
 assert.equal(a.calls.filter(p=>p.includes('estimates.json')).length,1);
 a.state.cfg={...config,enabled:false};await a.cart.loadOffers(true);
 assert.equal(a.cart.activeOfferCents(bunny),null);
 const b=make({cfg:{...config,title:'Other sale'}});await b.cart.loadOffers();
 assert.equal(b.cart.activeOfferCents(bunny),null);assert.equal(b.cart.activeOfferCents(tile),19);
 const c=make({cfg:null});await c.cart.loadOffers();
 assert.equal(c.cart.activeOfferCents(bunny),null);assert.equal(c.cart.activeOfferCents(shrek),2400);
 const d=make({clearance:[deal(bunny,serverStart,600,35)]});await d.cart.loadOffers();
 assert.equal(d.cart.activeOfferCents(bunny),390); // no stacked discount
 const e=make({clearance:[deal(bunny,serverStart),deal(bunny,serverStart)]});await e.cart.loadOffers();
 assert.equal(e.cart.activeOfferCents(bunny),null);
 const f=make({serverNow:campaignEnd-1000,clearance:[]});await f.cart.loadOffers();
 assert.equal(f.cart.activeOfferCents(bunny),480); f.time(1000); assert.equal(f.cart.activeOfferCents(bunny),null);assert.equal(f.cart.estimatedCents(bunny,600),600);
 const g=make({serverNow:campaignEnd,clearance:[]});await g.cart.loadOffers();
 assert.equal(g.cart.estimatedCents(bunny,600),600);assert.equal(g.calls.length,1);
 const h=make({data:{...manifest,rows:[...manifest.rows,manifest.rows[0]]}});await h.cart.loadOffers();
 assert.equal(h.cart.activeOfferCents(bunny),null);
 const i=make({fail:true,clearance:[]}); await i.cart.loadOffers();
 assert.equal(i.cart.estimatedCents(bunny,600),600);
 console.log('PASS: 29 exact price, scope, conflict, disabled, network, and expiry assertions');
})().catch(e=>{console.error(e);process.exit(1)});
