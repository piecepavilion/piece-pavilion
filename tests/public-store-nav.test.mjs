import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const text = p => readFileSync(new URL('../'+p,import.meta.url),'utf8');
const prefix=text('script.js').split('// ===== SIDEBAR / DRAWER TOGGLE =====')[0];
class Node{
 constructor(tag,cls='',label=''){this.tag=tag;this.cls=cls;this.children=[];this.textContent=label;}
 classList={contains:n=>this.cls.split(' ').includes(n)};
 appendChild(x){x.parentNode=this;this.children.push(x);return x}
 insertBefore(x,b){if(x.parentNode===this)this.children.splice(this.children.indexOf(x),1);x.parentNode=this;this.children.splice(b?this.children.indexOf(b):this.children.length,0,x);}
 get nextSibling(){return this.parentNode.children[this.parentNode.children.indexOf(this)+1]??null}
 get nextElementSibling(){return this.nextSibling}
 setAttribute(k,v){this[k]=v}
 removeAttribute(k){delete this[k]}
 remove(){const i=this.parentNode?.children.indexOf(this)??-1;if(i!==-1)this.parentNode.children.splice(i,1);this.parentNode=null;}
 closest(t){return this.tag===t?this:this.parentNode?.closest(t)??null}
 querySelector(ss){
  const allowed=[...ss.matchAll(/href="([^"]+)"/g)].map(m=>m[1]);
  return this.children.find(x=>allowed.includes(x.href))??this.children.map(c=>c.querySelector(ss)).find(Boolean)??null;
 }
}
function simulate(isList,existing=false,oldNewsroom=false){
 const nav=new Node(isList?'ul':'nav',isList?'sidebar-links':'header-nav');
 const make=(href,content)=>{const a=new Node('a','',content);a.href=href;return a};
 const add=(href,label)=>{
   const a=make(href,label);
   if(isList)nav.appendChild(new Node('li')).appendChild(a);else nav.appendChild(a);
   return a;
 };
 add('/blog/','Blog'); add('/#sell','Sell');
 const pulse=existing?add('/blog/coming-soon/','New Releases'):null;
 if(existing){pulse.pulseMarkup='keep exact existing node';add('/parts/','Parts Database');}
 if(oldNewsroom)add('/spotlight/','Newsroom').setAttribute('aria-current','page');
 add('/employees/','Staff');
 const context={document:{querySelectorAll:sel=>sel.startsWith('nav.footer')?[]:[nav],createElement:t=>new Node(t)}};
 vm.runInNewContext(prefix+'\nsyncStoreNavigation();',context);
 return {nav,pulse,entries:nav.children.map(n=>isList?n.children[0]:n)};
}
for(const isList of [false,true])test('shared menu '+(isList?'mobile':'desktop')+' adds release next to Clearance, renames Finder, preserves pulse',()=>{
 for(const existing of [true,false]) for(const oldNewsroom of [true,false]){
  const {pulse,entries}=simulate(isList,existing,oldNewsroom);
  assert.equal(entries.filter(a=>a.href==='/clearance/'&&a.textContent==='Clearance').length,1);
  assert.ok(!entries.some(a=>a.href==='/spotlight/'));
  assert.ok(!entries.find(a=>a.href==='/clearance/')['aria-current']);
  assert.equal(entries.filter(a=>a.href==='/blog/coming-soon/').length,1);
  assert.equal(entries.filter(a=>a.href==='/parts/'&&a.textContent==='LEGO Database').length,1);
  const release=entries.findIndex(a=>a.href==='/blog/coming-soon/');
  assert.ok(release<entries.findIndex(a=>a.href==='/employees/'));
  assert.equal(entries[release+1].href,'/clearance/');
  assert.equal(entries[release+2].href,'/employees/');
  if(pulse)assert.equal(entries[release],pulse);
 }
});
test('custom pages link directly and homepage retains the pulse markup',()=>{
 for(const f of ['finder/index.html','spotlight/index.html','links/index.html'])
   assert.match(text(f),/<a[^>]+href="\/blog\/coming-soon\/"[^>]*>[\s\S]*?New Releases[\s\S]*?<\/a>/);
 assert.equal((text('index.html').match(/class="nav-release-new"/g)||[]).length,2);
 assert.match(text('blog/coming-soon/index.html'),/<h1>New Releases<\/h1>/);
});
test('homepage has exactly the requested menu sequence while sections remain',()=>{
  const home=text('index.html'), routes=['#shop','/parts/','/blog/','#sell','/blog/coming-soon/','/clearance/','/minifigure-scan/'];
  const drawer=home.split('<ul class="sidebar-links">')[1].split('</ul>')[0];
  const desktop=home.split('<nav class="header-nav">')[1].split('</nav>')[0]
    .replace(/<div class="nav-dropdown-menu">[\s\S]*?<\/div>/,'');
  for(const menu of [drawer,desktop])assert.deepEqual([...menu.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),routes);
  assert.match(home,/<a href="\/employees\/" class="header-staff-lock"/);
  for(const old of ['featured','about'])assert.match(home,new RegExp('id="'+old+'"'));
  assert.match(text('parts/index.html'),/<h1>LEGO Database<\/h1>/);
});
test('old finder links directly to Database and category shortcuts are visible in order',()=>{
  assert.match(text('finder/index.html'),/<a href="\/parts\/"[^>]*>Open the LEGO Database/);
  const db=text('parts/index.html');
  const types=[...db.matchAll(/<button type="button" data-catalog-type="([^"]*)"[^>]* aria-pressed=/g)].map(x=>x[1]);
  assert.deepEqual(types,['','SET','MINIFIG','PART','GEAR']);
});
test('blog landing, blog template and database share the short menu without modifying blog content',()=>{
 const routes=['/#shop','/parts/','/blog/','/#sell','/blog/coming-soon/','/clearance/','/employees/'];
 for(const file of ['blog/index.html','blog/_template.html','parts/index.html','cart/index.html']){
  const html=text(file);
  assert.match(html,/<body class="pp-compact-public-menu"/);
  const mobile=html.split(/<ul class="sidebar-links"[^>]*>/)[1].split('</ul>')[0];
  const desktop=html.split('<nav class="header-nav">')[1].split('</nav>')[0]
    .replace(/<div class="nav-dropdown-menu">[\s\S]*?<\/div>/,'');
  for(const menu of [mobile,desktop])assert.deepEqual([...menu.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),routes,file);
 }
 assert.match(text('style.css'),/#sidebar \.sidebar-links \{[^}]+flex-direction: column;[^}]+overflow: visible;/s);
 assert.match(text('style.css'),/#sidebar \.sidebar-links > li > a \{[^}]+min-height: 48px;[^}]+font-size: 1rem;/s);
});

test('Newsroom has the same desktop links and controls without replacing its magazine or slideshow',()=>{
 const newsroom=text('spotlight/index.html');
 const header=newsroom.match(/<header class="site-header"[\s\S]+?<\/header>/)[0];
 assert.match(header,/header-brand/);
 assert.match(header,/header-shop/);
 assert.match(header,/id="viewer-count"/);
 assert.match(header,/New<\/span> Releases<\/a>\s*<a [^>]*>Clearance<\/a>\s*<a [^>]*>Staff/);
 assert.match(newsroom,/<section id="pp-newsroom-magazine" hidden/);
 assert.match(newsroom,/function slideshow/);
 assert.match(newsroom,/window.self === window.top/);
});


test('Clearance teaser keeps the existing Mr. Gold image and a Shop way back',()=>{
 const clearance=text('clearance/index.html');
 assert.match(clearance,/<h1[^>]*>Clearance<\/h1>/);
 assert.match(clearance,/>Coming Soon<\/p>/);
 assert.match(clearance,/src="\/minifigure-scan\/mr-gold-teaser\.webp"/);
 assert.match(clearance,/<a[^>]+href="\/#shop"[^>]*>Back to Shop<\/a>/);
});
