'use strict';
const assert = require('node:assert/strict');
const {inspect, inspectDraft, titleNotes, draftParagraphs} = require('../employees/blog-review/editorial-check.js');
function codes(d) { return inspect(d).notes.map(note => note.code); }
function contains(d, code) { assert.ok(codes(d).includes(code), code); }

assert.deepEqual(codes({title:'Guess the Part',thumb:'Guess the / Part',paragraphs:['Can you name these three LEGO pieces? We found them while sorting inventory.']}),[]);
assert.deepEqual(codes({title:'Where Did LEGO’s Year of the Goat Go?',thumb:'Year of / the Goat'}),[]);
assert.deepEqual(codes({title:'What’s Up with BrickLink?',thumb:'What’s Up / BrickLink'}),[]);
contains({title:'Big news!',thumb:'Where did Legos?'},'title-vague');
contains({title:'The Year of the Goat',thumb:'Where did Legos?'},'cover-vague');
contains({title:'Series 30 Update',thumb:''},'cover-empty');
contains({title:'BrickLink Holiday Sale',thumb:'Christmas Goat'},'cover-topic');
contains({title:'Super Mario Theme',thumb:'Super Mario Theme',measure:()=>1000},'cover-fit');
contains({title:'Holiday Sale',thumb:'Holiday / Sale / Offer'},'cover-lines');
assert.deepEqual(codes({title:'Set of the Day',thumb:'Set of the Day'}),[]);
contains({title:'Set of the Day',thumb:'Set of the Day',paragraphs:['Without further ado, let’s get started.']},'filler');
contains({title:'Set of the Day',thumb:'Set of the Day',paragraphs:[Array(37).fill('brick').join(' ')+'.']},'long-sentence');
contains({title:'Set of the Day',thumb:'Set of the Day',paragraphs:Array(2).fill('Here is an exact repeat of the same long sentence in the article.')},'duplicate-paragraph');
contains({title:'Set of the Day',thumb:'Set of the Day',paragraphs:Array(2).fill('Here is an exact repeat of the same long sentence in the article.')},'duplicate-sentence');
assert.ok(!codes({title:'Set of the Day',thumb:'Set of the Day',paragraphs:['This set costs $12.50. It was released in the U.S. on Jan 1.']}).includes('long-sentence'));

// Exercise browser entry point with a minimal inert-template DOM harness.
// No attached DOM, network, mutation of draft, or real publisher calls.
let created = [], removed = 0;
const doc = {
  fonts: {check: () => true},
  createElement(name) {
    created.push(name);
    if (name === 'canvas') return {getContext:()=>({font:'',measureText:s=>({width:s.length*50})})};
    assert.equal(name,'template');
    return {
      innerHTML:'',
      content:{
        querySelectorAll(selector){
          if(selector === 'p') return [{textContent:'The actual draft reads naturally.',parentElement:null}];
          assert.ok(selector.includes('script'));
          return [{remove(){removed++;}}];
        },
        textContent:'The actual draft reads naturally.'
      }
    };
  }
};
const d=Object.freeze({title:'Series 30',thumb_hint:'Series 30',body_html:'<p>The actual draft reads naturally.</p><script>alert(1)</script>',faq:[]});
assert.deepEqual(inspectDraft(d,doc).notes,[]);
assert.deepEqual(created,['canvas','template']);
assert.equal(removed,1);
assert.equal(d.body_html,'<p>The actual draft reads naturally.</p><script>alert(1)</script>');
console.log('16 editorial assertions passed (including draft entry point).');
