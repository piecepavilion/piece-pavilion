'use strict';
const fs = require('node:fs');
const path = require('node:path');
const read = p => fs.readFileSync(path.join(__dirname,'..',p),'utf8');

async function test(script, cart, listing, latest) {
  const assert = (value, msg) => { if(!value) throw new Error(msg); };
  const chunk = (from,to) => {
    const start = script.indexOf(from), end = script.indexOf(to,start);
    assert(start >= 0 && end > start, 'source anchors not found');
    return script.slice(start,end);
  };
  // Execute the actual shared ticker code with a lightweight DOM and network
  // harness. The animation itself is deliberately stubbed; only content/links
  // and Staff visibility/selection behavior are under test.
  const tickerSource = chunk('const tickerState = {','function readJustAdded()');
  const render = chunk('function renderTicker() {','// Safety: if renderTicker never runs');
  const load = chunk('const loadLatestBlog = () =>','function bannerSelections(');
  new Function(script); // syntax check entire shared script

  const staticMatch = cart.match(/<a class="announcement-text"([^>]+)>\s*<strong>([^<]+)<\/strong>\s*<span>([^<]+)<\/span>/);
  assert(staticMatch && staticMatch[1].includes('data-pp-latest-blog-fallback'), 'Cart must opt into evergreen fallback');
  assert(/href="\/blog\/"/.test(staticMatch[1]) && !/New on the Blog:/.test(staticMatch[2]), 'No hardcoded date/headline');
  const realCards = Array.from(listing.matchAll(/<a href="(\/blog\/[a-z0-9-]+\/)" class="blog-card"[^>]*>[\s\S]*?<h2>([^<]+)<\/h2>/g), m => ({href:m[1],title:m[2]}));
  assert(realCards.length > 2, 'Published blog index has valid cards');
  const pointer = JSON.parse(latest);
  if (pointer.source === 'auto') assert(realCards[0].href === '/blog/'+pointer.slug+'/', 'Automatic published first card must match latest pointer');
  assert(realCards[0].title.trim(), 'Latest card has actual title metadata');

  async function run(config = {}, options = {}) {
    const hidden = new Set();
    const track = {style:{}};
    let html = '';
    let rendered = false;
    let dismissed = false;
    const anchor = {
      getAttribute: () => options.home ? '/blog/home-preview/' : '/blog/',
      hasAttribute: name => name === 'data-pp-latest-blog-fallback' && !options.home,
      querySelector: tag => ({innerHTML:tag==='strong' ? (options.home ? 'Home editorial notice' : staticMatch[2]) : staticMatch[3]})
    };
    const close = {addEventListener:() => {}};
    const banner = {
      classList:{add:x => hidden.add(x),remove:x => hidden.delete(x),contains:x => hidden.has(x)},
      querySelector: x => x === '.announcement-text' ? anchor : x === '.ticker-track' ? (rendered ? track : null) : x === '.ticker-viewport' ? {} : x === '.announcement-close' ? close : null,
      get innerHTML(){return html;},set innerHTML(value){html=value;rendered=true;}
    };
    const document = {querySelector:() => banner,getElementById:() => null};
    const sessionStorage = {getItem:() => options.dismissed ? 'ticker' : null,setItem:() => {dismissed=true;}};
    const cards = options.cards || realCards;
    const DOMParser = class {parseFromString(){return {querySelectorAll:() => cards.map(c=>({getAttribute:() => c.href,querySelector:() => ({textContent:c.title})}))};}};
    const fetch = () => options.failed ? Promise.reject(new Error('network error')) : Promise.resolve({ok:true,text:async() => listing});
    const result = new Function('document','sessionStorage','DOMParser','fetch','ResizeObserver','config',tickerSource+
      '\nlet tickerSourceMarkup="",tickerResizeObserver; const tickerOffset=()=>0, restoreTickerOffset=()=>{},fillTickerRuns=()=>{};'+render+load+
      '\ntickerState.hardcodedAnnouncement=readHardcodedAnnouncement();Object.assign(tickerState.cfg,config);renderTicker();const initial=tickerSourceMarkup;return loadLatestBlog().then(()=>({initial, final:tickerSourceMarkup, latest:tickerState.latestBlog, hidden:tickerBanner().classList.contains("hidden")}));')
      (document,sessionStorage,DOMParser,fetch,undefined,config);
    return result;
  }
  const current = await run();
  assert(current.initial.includes('From the Blog') && current.initial.includes('href="/blog/"'), 'Initial fallback should be evergreen');
  assert(current.final.includes(realCards[0].title) && current.final.includes(realCards[0].href), 'Automatic latest must use actual article title and link');
  assert(!current.final.includes('From the Blog'), 'Successful current load replaces redundant fallback');
  const failed = await run({}, {failed:true});
  assert(failed.final.includes('From the Blog') && !failed.final.includes('Latest Blog'), 'Network failure keeps only evergreen link');
  const malformed = await run({}, {cards:[{href:'javascript:bad',title:'Invalid'},{href:'/blog/example/',title:'   '}]});
  assert(malformed.final.includes('From the Blog') && !malformed.latest && !malformed.final.includes('Invalid'), 'Invalid link/title cannot replace fallback');
  const manualCards = [{href:'/blog/manual-a/',title:'Manual A'},{href:'/blog/manual-b/',title:'Manual B'}];
  const manual = await run({hasSavedConfig:true,showLatestBlog:false,selectedBlogUrls:[manualCards[1].href]}, {cards:manualCards});
  assert(manual.final.includes('Manual B') && !manual.final.includes('Manual A') && !manual.final.includes('From the Blog'), 'Staff manual selection is authoritative');
  const noBlogOrder = await run({order:['a0']});
  assert(noBlogOrder.final.includes('From the Blog') && !noBlogOrder.final.includes('Latest Blog'), 'Custom order without blog preserves fallback');
  const disabled = await run({enabled:false});
  const dismissed = await run({}, {dismissed:true});
  assert(disabled.hidden && dismissed.hidden, 'Staff master off and viewer dismissal preserved');
  const home = await run({}, {home:true});
  assert(home.final.includes('Home editorial notice') && home.final.includes(realCards[0].title), 'Home editorial content survives');
  return ['current title from actual first card: '+realCards[0].title,'evergreen fallback before fetch','current replaces stale/duplicate fallback','network failure','malformed metadata','staff manual selection','custom order','disabled and dismissed','homepage editorial untouched'];
}

if (require.main === module) test(read('script.js'),read('cart/index.html'),read('blog/index.html'),read('blog/latest.json')).then(results=>{ for (const result of results) console.log('PASS',result); }).catch(error=>{console.error(error);process.exitCode=1;});
module.exports = test;
