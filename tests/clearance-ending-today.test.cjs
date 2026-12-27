const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const source = readFileSync(resolve(__dirname, "../clearance/storefront.js"), "utf8");

// Exercise the storefront's real mount/render/heartbeat with a small DOM stub.
class Element {
  constructor(tag, document) {
    this.tagName = tag; this.document = document; this.children = []; this.attributes = {};
    this.dataset = {}; this.listeners = {}; this.className = ""; this._text = ""; this.hidden = false;
    this.isConnected = true; this._value = undefined;
    this.classList = {
      add: n => { if (!this.classList.contains(n)) this.className += " " + n; },
      contains: n => this.className.trim().split(/\s+/).includes(n),
      toggle: (n, force) => {
        const add = force === undefined ? !this.classList.contains(n) : force;
        if (add) this.classList.add(n);
        else this.className = this.className.trim().split(/\s+/).filter(c => c !== n).join(" ");
        return add;
      }
    };
  }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(""); }
  set value(v) { this._value = v; }
  get value() { return this._value ?? (this.tagName === "select" ? this.children[0]?.value ?? "" : ""); }
  append(...nodes) { for (const n of nodes) { n.parentElement = this; this.children.push(n); } }
  replaceChildren(...nodes) { this.children = []; this._text = ""; this.append(...nodes); }
  setAttribute(k,v) { this.attributes[k] = String(v); }
  getAttribute(k) { return this.attributes[k]; }
  addEventListener(k,fn) { (this.listeners[k] ||= []).push(fn); }
  dispatch(k) { for (const fn of this.listeners[k] || []) fn(); }
  remove() { this.parentElement.children = this.parentElement.children.filter(c => c !== this); }
  focus() { this.document.activeElement = this; }
}

const deals = [
  { id: "1001", category: "parts", endsAt: "2026-12-27T04:30:00Z" }, // Dec 26, 11:30 p.m. ET
  { id: "1002", category: "sets", endsAt: "2026-12-27T04:59:59Z", regularCents: 1600, saleCents: 800 },
  { id: "1003", category: "parts", endsAt: "2026-12-27T05:00:00Z" }, // Dec 27, midnight ET
  { id: "1004", category: "parts", endsAt: "2026-12-27T07:00:00Z" }, // Dec 27, 2 a.m. ET
  { id: "1005", category: "parts", endsAt: "2026-12-27T04:00:00Z" }, // expired exactly now
  { id: "1006", category: "parts", endsAt: "2026-12-27T04:45:00Z", status: "hidden" }
].map(d => ({ name: "Item " + d.id, no: d.id, regularCents: 200, saleCents: 100,
  discountPct: 50, bricklinkUrl: "https://store.bricklink.com/PiecePavilion?itemID=" + d.id,
  status: "active", ...d }));

async function mount(initial, rows = deals) {
  let now = Date.parse(initial), beat;
  const doc = {
      activeElement: null,
      createElement: tag => new Element(tag, doc),
      createElementNS: (_,tag) => new Element(tag,doc),
      getElementById: () => null
  };
  const root = new Element("main",doc);
  const selected = new Set();
  const cart = { selected: p => selected.has(p.lot), toggle(p) {
      if(selected.has(p.lot)) selected.delete(p.lot); else selected.add(p.lot);
      return { selected: selected.has(p.lot) };
    }, read: () => Array.from(selected,lot=>({lot})) };
  const win = { ppCartItems: cart, addEventListener() {}, removeEventListener() {} };
  Function("window","document","location","setInterval","clearInterval",source)(
    win,doc,{href:"https://piecepavilion.com/clearance/",origin:"https://piecepavilion.com"},
    fn => { beat = fn; return 1; }, () => {}
  );
  const dispose = await win.PPClearanceStorefront.mount(root,{ list:async()=>rows,
    phase: item=>item.status, clock:()=>now });
  function descendants(elem) { return [elem,...elem.children.flatMap(descendants)]; }
  const all=()=>descendants(root);
  const one=fn=>all().find(fn);
  const today=()=>one(e=>e.tagName==="button"&&e.textContent.startsWith("Ending Today"));
  const category=key=>one(e=>e.dataset.category===key);
  const input=label=>one(e=>e.tagName==="label"&&e.children[0]?.textContent===label).children[1];
  const ids=()=>all().filter(e=>e.tagName==="article").map(e=>e.dataset.dealId);
  return { all, one, today, category, input, ids, selected, dispose,
    advance: t=>{ now=Date.parse(t); beat(); } };
}

const cases = [
  ["active deals only; ET day boundary and midnight rollover", async () => {
    const p=await mount("2026-12-27T04:00:00Z");
    assert.deepEqual(p.ids().slice().sort(),["1001","1002","1003","1004"]);
    assert.equal(p.today().textContent,"Ending Today (2)");
    p.today().dispatch("click");
    assert.equal(p.today().getAttribute("aria-pressed"),"true");
    assert.deepEqual(p.ids(),["1001","1002"]);
    assert.ok(p.one(e=>e.tagName==="h2"&&e.textContent.includes("Ending Today (ET)")));
    p.advance("2026-12-27T04:30:00Z");
    assert.deepEqual(p.ids(),["1002"]); // exactly expired
    p.advance("2026-12-27T05:00:00Z");
    assert.deepEqual(p.ids(),["1004"]); // midnight ET, now expired 1003 must not appear
    p.dispose();
  }],
  ["category and price filters compose; sort and cart controls remain functional", async () => {
    const p=await mount("2026-12-27T04:00:00Z");
    p.today().dispatch("click");
    p.category("parts").dispatch("click");
    assert.deepEqual(p.ids(),["1001"]);
    const cart=p.one(e=>e.classList.contains("ppcl-cart-add"));
    assert.equal(cart.getAttribute("aria-pressed"),"false");
    cart.dispatch("click");
    assert.equal(cart.getAttribute("aria-pressed"),"true");
    assert.ok(p.selected.has("1001"));
    cart.dispatch("click"); assert.equal(p.selected.size,0);
    p.category("all").dispatch("click");
    p.input("Price").value="500"; p.input("Price").dispatch("change");
    assert.deepEqual(p.ids(),["1001"]);
    p.input("Price").value=""; p.input("Price").dispatch("change");
    p.input("Sort deals").value="ending-soon"; p.input("Sort deals").dispatch("change");
    assert.deepEqual(p.ids(),["1001","1002"]);
    p.today().dispatch("click");
    assert.deepEqual(p.ids(),["1001","1002","1003","1004"]);
    p.dispose();
  }],
  ["empty filter state allows resetting every filter", async () => {
    const p=await mount("2026-12-27T04:00:00Z");
    p.category("sets").dispatch("click");
    p.input("Price").value="500"; p.input("Price").dispatch("change");
    p.today().dispatch("click"); assert.deepEqual(p.ids(),[]);
    assert.ok(p.one(e=>e.textContent==="No matching deals ending today"));
    p.one(e=>e.tagName==="button"&&e.textContent==="View all deals").dispatch("click");
    assert.equal(p.today().getAttribute("aria-pressed"),"false");
    assert.equal(p.category("all").getAttribute("aria-pressed"),"true");
    assert.equal(p.input("Price").value,"");
    assert.equal(p.ids().length,4);
    p.dispose();
  }],
  ["summer midnight follows New York daylight time", async () => {
    const summer=[
      {...deals[0],endsAt:"2026-07-02T03:59:59Z"},
      {...deals[1],endsAt:"2026-07-02T04:00:00Z"},
      {...deals[2],endsAt:"2026-07-02T05:00:00Z"}
    ];
    const p=await mount("2026-07-02T03:00:00Z",summer);
    p.today().dispatch("click"); assert.deepEqual(p.ids(),["1001"]);
    p.advance("2026-07-02T04:00:00Z"); assert.deepEqual(p.ids(),["1003"]);
    p.dispose();
  }]
];
for(const [name,run] of cases) test(name,run);
