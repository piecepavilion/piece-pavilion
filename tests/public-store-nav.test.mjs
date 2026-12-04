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
 insertBefore(x,b){x.parentNode=this;this.children.splice(b?this.children.indexOf(b):this.children.length,0,x);}
 get nextSibling(){return this.parentNode.children[this.parentNode.children.indexOf(this)+1]??null}
 closest(t){return this.tag===t?this:this.parentNode?.closest(t)??null}
 querySelector(ss){
  const allowed=[...ss.matchAll(/href="([^"]+)"/g)].map(m=>m[1]);
  return this.children.find(x=>allowed.includes(x.href))??this.children.map(c=>c.querySelector(ss)).find(Boolean)??null;
 }
}
function simulate(isList,existing=false){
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
 add('/employees/','Staff');
 const context={document:{querySelectorAll:sel=>sel.startsWith('nav.footer')?[]:[nav],createElement:t=>new Node(t)}};
 vm.runInNewContext(prefix+'\nsyncStoreNavigation();',context);
 return {nav,pulse,entries:nav.children.map(n=>isList?n.children[0]:n)};
}
for(const isList of [false,true])test('shared menu '+(isList?'mobile':'desktop')+' adds release next to newsroom, renames Finder, preserves pulse',()=>{
 for(const existing of [true,false]){
  const {pulse,entries}=simulate(isList,existing);
  assert.equal(entries.filter(a=>a.href==='/blog/coming-soon/').length,1);
  assert.equal(entries.filter(a=>a.href==='/parts/'&&a.textContent==='LEGO Database').length,1);
  const release=entries.findIndex(a=>a.href==='/blog/coming-soon/');
  assert.ok(release<entries.findIndex(a=>a.href==='/employees/'));
  assert.equal(entries[release-1].href,'/spotlight/');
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
  const home=text('index.html'), routes=['#shop','/parts/','/blog/','#sell','/spotlight/','/blog/coming-soon/','/employees/'];
  const drawer=home.split('<ul class="sidebar-links">')[1].split('</ul>')[0];
  const desktop=home.split('<nav class="header-nav">')[1].split('</nav>')[0]
    .replace(/<div class="nav-dropdown-menu">[\s\S]*?<\/div>/,'');
  for(const menu of [drawer,desktop])assert.deepEqual([...menu.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),routes);
  for(const old of ['featured','about'])assert.match(home,new RegExp('id="'+old+'"'));
  assert.match(text('parts/index.html'),/<h1>LEGO Database<\/h1>/);
});
test('old finder links directly to Database and category shortcuts are visible in order',()=>{
  assert.match(text('finder/index.html'),/<a href="\/parts\/"[^>]*>Open the LEGO Database/);
  const db=text('parts/index.html');
  const types=[...db.matchAll(/<button type="button" data-catalog-type="([^"]*)" aria-pressed=/g)].map(x=>x[1]);
  assert.deepEqual(types,['','SET','MINIFIG','PART','GEAR']);
});
test('blog landing, blog template and database share the short menu without modifying blog content',()=>{
 const routes=['/#shop','/parts/','/blog/','/#sell','/spotlight/','/blog/coming-soon/','/employees/'];
 for(const file of ['blog/index.html','blog/_template.html','parts/index.html']){
  const html=text(file);
  assert.match(html,/<body class="pp-compact-public-menu"/);
  const mobile=html.split(/<ul class="sidebar-links"[^>]*>/)[1].split('</ul>')[0];
  const desktop=html.split('<nav class="header-nav">')[1].split('</nav>')[0]
    .replace(/<div class="nav-dropdown-menu">[\s\S]*?<\/div>/,'');
  for(const menu of [mobile,desktop])assert.deepEqual([...menu.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),routes,file);
 }
 assert.match(text('style.css'),/\.pp-compact-public-menu \.sidebar-links \{[^}]+flex-wrap:nowrap;[^}]+overflow-x:auto;/s);
});
