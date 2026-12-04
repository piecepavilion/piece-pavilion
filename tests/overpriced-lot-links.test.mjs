import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../employees/overpriced/app.js',import.meta.url),'utf8');
class Node{
 constructor(tag){this.tag=tag;this.children=[];this.events={};this.textContent='';}
 append(...nodes){this.children.push(...nodes)}
 addEventListener(event,fn){this.events[event]=fn}
 remove(){this.removed=true}
}
function testApi(){
 const ids=new Map(), context={URL,URLSearchParams,Intl,location:{origin:'https://piecepavilion.test',search:''},document:{
   getElementById: id=>ids.get(id)??(ids.set(id,new Node(id)),ids.get(id)),createElement:tag=>new Node(tag)
 }};
 vm.runInNewContext(src.replace(/\}\)\(\);\s*$/,'globalThis.renderForFixture=rendered;})();'),context);
 return context.renderForFixture;
}
const fixture={type:'P',no:'3005',title:'Brick 1 x 1',color:85,colorName:'Dark Bluish Gray',condition:'N',
 lot:'123456789',qty:2,listed:1,avg:.2,weighted:.21,pct:375,delta:.79,suggested:.21,sales:12,units:15,evidenceAt:'2026-12-04T18:00:00Z'};
const flatten=(n)=>[n,...n.children.flatMap(flatten)];
test('exact color appears in the vendor average link, Staff link, and same inventory image endpoint',()=>{
 const nodes=flatten(testApi()(fixture));const photo=nodes.find(x=>x.tag==='img');assert.equal(photo.src,'/employees/api/inventory/img/P/85/3005.png');
 assert.match(photo.alt,/Dark Bluish Gray/);
 const external=new URL(nodes.find(x=>x.textContent==='BrickLink sold averages').href);
 assert.equal(external.origin,'https://www.bricklink.com');assert.equal(external.pathname,'/catalogPG.asp');
 assert.equal(external.searchParams.get('P'),'3005');assert.equal(external.searchParams.get('colorID'),'85');
 const staff=new URL(nodes.find(x=>x.textContent==='Open this lot in Staff LEGO Database').href);
 assert.equal(staff.pathname,'/employees/inventory/');
 assert.deepEqual(Object.fromEntries(staff.searchParams),{lot:'123456789',item:'3005',kind:'P',condition:'N',color:'85'});
 photo.events.error();assert.equal(photo.removed,true);assert(flatten(nodes[0]).some(x=>x.textContent==='Photo unavailable'));
});
test('unverified lot ID is never turned into a Staff deep link',()=>{
 const nodes=flatten(testApi()({...fixture,lot:'not-a-lot'}));
 assert(!nodes.some(x=>x.textContent==='Open this lot in Staff LEGO Database'));
});

test('Overpriced displays exactly two decimal places while keeping prices unmodified',()=>{
 const prices={...fixture,listed:.2344,avg:.2000,weighted:.2051,delta:.0293,suggested:.0051};
 const cells=flatten(testApi()(prices)).filter(x=>x.tag==='dd').map(x=>x.textContent);
 assert.deepEqual(cells,['$0.23','$0.20 / $0.21','375% • $0.03','$0.01']);
 assert.equal(prices.listed,.2344);
});
