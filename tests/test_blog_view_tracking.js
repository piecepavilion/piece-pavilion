// Run: node tests/test_blog_view_tracking.js
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const code = fs.readFileSync(require("node:path").join(__dirname, "../blog/view-tracking.js"), "utf8");

function tab(options = {}) {
  const origin = "https://piecepavilion.com";
  const session = options.session || new Map();
  const slug = options.slug || "test-part";
  const post = [], tags = [], winEvents = {}, docEvents = {};
  let now = 0, sequence = 0, timers = new Map();
  const storage = {
    getItem: key => session.has(key) ? session.get(key) : null,
    setItem: (key, val) => session.set(key,val),
    removeItem: key => session.delete(key)
  };
  const win = {
    location: {href: origin + "/blog/" + slug + "/" + (options.query || ""),origin},
    sessionStorage: storage,
    localStorage: {getItem: () => "granted"},
    scrollY: 0, innerHeight: 500,
    setTimeout: (f, ms) => { const n = ++sequence; timers.set(n,{at: now + ms, f}); return n; },
    clearTimeout: n => timers.delete(n),
    addEventListener: (name, f) => winEvents[name] = f,
    fetch: (url, args) => { post.push([url,args]); return Promise.resolve({ok:true}); }
  };
  const doc = {
    currentScript: {getAttribute: name => name === "data-slug" ? slug : String(options.readMin || 3)},
    referrer: options.referrer || "",
    visibilityState: options.hidden ? "hidden" : "visible",
    readyState: "complete",
    documentElement: {scrollHeight: 2000},
    head: {appendChild: node => tags.push(node)},
    createElement: name => ({tagName:name}),
    addEventListener: (name, f) => docEvents[name] = f
  };
  class FakeDate extends Date { static now(){return now;} }
  const ctx = vm.createContext({window:win,document:doc,Date:FakeDate,URL,Intl});
  vm.runInContext(code,ctx);
  function tick(ms) {
    const end = now + ms;
    for (;;) {
      const next = [...timers].sort((a,b)=>a[1].at-b[1].at).find(x=>x[1].at<=end);
      if (!next) break;
      now=next[1].at;timers.delete(next[0]);next[1].f();
    }
    now=end;
  }
  function visibility(state){doc.visibilityState=state;if(docEvents.visibilitychange)docEvents.visibilitychange();}
  function scroll(depth){win.scrollY=Math.round(depth*doc.documentElement.scrollHeight)-win.innerHeight;if(winEvents.scroll)winEvents.scroll();}
  return {post,tags,win,tick,visibility,scroll,session,run:()=>vm.runInContext(code,ctx)};
}
let n=0;
function test(name, fn){fn();n++;console.log("PASS",name);}
test("shallow three-second visit isn't a public counter view",()=>{
  const t=tab();t.tick(3000);t.visibility("hidden");
  assert.equal(t.post.length,0);assert.equal(t.tags.length,1);
});
test("end scroll triggers exactly one slug-only post",()=>{
  const t=tab();t.tick(1000);t.scroll(.949);assert.equal(t.post.length,0);
  t.scroll(.95);t.scroll(1);t.tick(120000);
  assert.equal(t.post.length,1);assert.equal(t.post[0][0],"/api/views/track");
  assert.equal(t.post[0][1].body,JSON.stringify({slug:"test-part"}));
});
test("60 seconds visible qualifies a three-minute article",()=>{
  const t=tab();t.tick(59999);assert.equal(t.post.length,0);
  t.tick(1);assert.equal(t.post.length,1);
});
test("30 seconds visible qualifies a one-minute article",()=>{
  const t=tab({readMin:1});t.tick(29999);assert.equal(t.post.length,0);t.tick(1);assert.equal(t.post.length,1);
});
test("background-only time never qualifies",()=>{
  const t=tab({hidden:true});t.tick(100000);t.scroll(1);assert.equal(t.post.length,0);
  t.visibility("visible");t.tick(59999);assert.equal(t.post.length,0);t.tick(1);assert.equal(t.post.length,1);
});
test("visible time pauses and resumes across hidden intervals",()=>{
  const t=tab();t.tick(12000);t.visibility("hidden");t.tick(100000);assert.equal(t.post.length,0);
  t.visibility("visible");t.tick(47999);assert.equal(t.post.length,0);t.tick(1);assert.equal(t.post.length,1);
});
test("same tab session refresh cannot add another custom view",()=>{
  const first=tab();first.scroll(1);assert.equal(first.post.length,1);
  const second=tab({session:first.session});second.scroll(1);second.tick(200000);assert.equal(second.post.length,0);
  assert.equal(second.tags.length,1); // normal GA pageviews remain distinct
});
test("another article in same tab can count separately",()=>{
  const a=tab();a.scroll(1);const b=tab({session:a.session,slug:"other-part"});b.scroll(1);assert.equal(b.post.length,1);
});
test("explicit QA blocks both tag and counter, persists across same tab",()=>{
  const a=tab({query:"?pp_qa=1"});a.scroll(1);a.tick(120000);
  assert.equal(a.post.length,0);assert.equal(a.tags.length,0);assert.equal(a.win["ga-disable-G-X3DK777DPM"],true);
  const b=tab({session:a.session});b.scroll(1);assert.equal(b.post.length,0);assert.equal(b.tags.length,0);
  const c=tab({session:a.session,query:"?pp_qa=0"});c.scroll(1);assert.equal(c.post.length,1);assert.equal(c.tags.length,1);
});
test("same-origin staff referrer QA, not external lookalike",()=>{
  const a=tab({referrer:"https://piecepavilion.com/employees/blog-review/"});a.scroll(1);assert.equal(a.post.length,0);assert.equal(a.tags.length,0);
  const b=tab({referrer:"https://other.example/employees/blog-review/"});b.scroll(1);assert.equal(b.post.length,1);assert.equal(b.tags.length,1);
});
test("ordinary cache-buster isn't treated as QA, only explicit switch",()=>{
  const a=tab({query:"?quiz-check=1234"});a.scroll(1);assert.equal(a.post.length,1);assert.equal(a.tags.length,1);
});
test("duplicate module injection cannot trigger duplicate tags or posts",()=>{
  const a=tab();a.run();a.scroll(1);assert.equal(a.post.length,1);assert.equal(a.tags.length,1);
});
console.log(n + " tracker tests passed");
