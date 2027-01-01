const assert = require('node:assert/strict');
const vm=require('node:vm'), fs=require('node:fs'), path=require('node:path');
const src=process.env.CART_TEST_SRC || fs.readFileSync(path.join(__dirname,'../cart-items.js'),'utf8');
const campaignEnd=Date.parse('2027-01-01T16:46:00Z');
const serverStart=Date.parse('2026-12-30T16:00:00Z');
const config={enabled:true,title:'Bricking into 2027 sale!!!!!!',endsAt:'2027-01-01T16:46:00.000Z'};
const manifest={version:2,verifiedAt:'2026-12-30T11:00:01Z',endsAt:'2027-01-01T16:46:00Z',
  rows:[['577396118','2431pb0499',24,'New'],['550510521','40923-1',3000,'New'],['529134082','col470',600,'Used'],
    ['577592050','4589',5,'New'],['515781752','60481-1',1600,'New'],['515782158','60482-1',1600,'Used']],rates:{New:10,Used:20}};
const tile={lot:'577396118',no:'2431pb0499',price:.24,cond:'New'},shrek={lot:'550510521',no:'40923-1',price:30,cond:'New'},
  bunny={lot:'529134082',no:'col470',price:6,cond:'Used'},cone={lot:'577592050',no:'4589',price:.05,cond:'New'},
  police={lot:'515781752',no:'60481-1',price:16,cond:'New'},fire={lot:'515782158',no:'60482-1',price:16,cond:'Used'};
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
 assert.equal(a.cart.activeOfferCents(tile),22);
 assert.equal(a.cart.campaignDeal(deal(tile,serverStart)).discountPct,10);
 assert.equal(a.cart.campaignDeal(deal(tile,serverStart)).saleCents,22);
 assert.equal(a.cart.activeOfferCents({...tile,cond:'Used'}),null);
 assert.equal(a.cart.activeOfferCents(shrek),2700);
 assert.equal(a.cart.estimatedCents({...tile,price:.22},24),22);
 assert.equal(a.cart.estimatedCents(tile,25),25);
 assert.equal(a.cart.activeOfferCents(bunny),480);
 assert.equal(a.cart.estimatedCents({...bunny,price:4.8},600),480);
 assert.equal(a.cart.activeOfferCents(cone),5);
 assert.equal(a.cart.activeOfferCents(police),1440);
 assert.equal(a.cart.activeOfferCents(fire),1280);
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
 assert.equal(b.cart.activeOfferCents(bunny),null);assert.equal(b.cart.activeOfferCents(tile),null);
 const c=make({cfg:null});await c.cart.loadOffers();
 assert.equal(c.cart.activeOfferCents(bunny),null);assert.equal(c.cart.activeOfferCents(shrek),null);
 const d=make({clearance:[deal(bunny,serverStart,600,35)]});await d.cart.loadOffers();
 assert.equal(d.cart.activeOfferCents(bunny),480); // stale former campaign override cannot survive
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
 const legacy={...deal(tile,serverStart),endsAt:'2027-01-02T17:00:00Z'};
 const legacyActive=make({clearance:[legacy]});await legacyActive.cart.loadOffers();
 assert.equal(legacyActive.cart.activeOfferCents(tile),22);
 assert.equal(legacyActive.cart.campaignDeal(legacy).endsAt,new Date(campaignEnd).toISOString());
 const legacyEnded=make({serverNow:campaignEnd,clearance:[{...legacy,verifiedUntil:new Date(campaignEnd+100000).toISOString()}]});await legacyEnded.cart.loadOffers();
 assert.equal(legacyEnded.cart.activeOfferCents(tile),null);assert.equal(legacyEnded.cart.campaignDeal(legacy),null);
 const previous={...deal(tile,serverStart),endsAt:'2027-01-01T18:00:00Z'};
 const previousActive=make({clearance:[previous]});await previousActive.cart.loadOffers();
 assert.equal(previousActive.cart.activeOfferCents(tile),22);
 assert.equal(previousActive.cart.campaignDeal(previous).endsAt,new Date(campaignEnd).toISOString());
 const previousEnded=make({serverNow:campaignEnd,clearance:[{...previous,verifiedUntil:new Date(campaignEnd+100000).toISOString()}]});await previousEnded.cart.loadOffers();
 assert.equal(previousEnded.cart.activeOfferCents(tile),null);assert.equal(previousEnded.cart.campaignDeal(previous),null);
  const noon={...deal(tile,serverStart),endsAt:'2027-01-01T17:00:00Z'};
 const noonActive=make({clearance:[noon]});await noonActive.cart.loadOffers();
 assert.equal(noonActive.cart.activeOfferCents(tile),22);
 const noonEnded=make({serverNow:campaignEnd,clearance:[{...noon,verifiedUntil:new Date(campaignEnd+100000).toISOString()}]});await noonEnded.cart.loadOffers();
 assert.equal(noonEnded.cart.activeOfferCents(tile),null);assert.equal(noonEnded.cart.campaignDeal(noon),null);
 console.log('PASS: exact price, scope, conflict, disabled, network, and expiry assertions');
})().catch(e=>{console.error(e);process.exit(1)});
