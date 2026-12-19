(() => {
  'use strict';
  const host=document.getElementById('part-compare');
  if(!host || host.dataset.ready) return;
  host.dataset.ready='true';
  const pairs=[
    ['1 × 1 taps','Look straight into the nozzle tip, not down at the handle.',[
      ['4599a','Nozzle with a hole','The tip has an opening.','tap',true],
      ['4599b','Solid nozzle','The center of the tip is filled in.','tap',false]]],
    ['1 × 2 jumper plates','Flip both plates over. The top stud and edge groove look alike.',[
      ['3794b','Grooved jumper','No dedicated center stud holder underneath.','jumper',false],
      ['15573','Grooved jumper with stud holder','Look for the round holder in the center underneath.','jumper',true]]],
    ['1 × 1 light-attachment plates','Look at the width of the plastic around the circular opening.',[
      ['4081a','Thin ring','The wall around the opening is narrow.','ring',false],
      ['4081b','Thick ring','The wall around the opening is wider.','ring',true]]]
  ];
  const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const style=el('style',`
    #part-compare{margin:1.25rem 0;padding:clamp(.75rem,2vw,1.25rem);border:1px solid #d7dee4;border-radius:16px;background:#fff;color:#18212a}
    #part-compare summary{min-height:44px;line-height:1.4;padding-block:10px;font-weight:900;cursor:pointer}
    #part-compare p{margin:.4rem 0 .7rem;line-height:1.45}
    #part-compare label{display:block;font-weight:800}
    #part-compare select{box-sizing:border-box;max-width:100%;min-height:44px;font:inherit;font-size:max(16px,1rem);border:1px solid #71828e;border-radius:8px;background:#fff;color:inherit;padding:.45rem .6rem}
    #part-compare .pp-compare-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(.45rem,1.5vw,.8rem)}
    #part-compare figure{min-width:0;margin:0;padding:clamp(.45rem,1.4vw,.8rem);border:1px solid #d7dee4;border-radius:12px;background:#f6f8fb;overflow-wrap:anywhere}
    #part-compare svg{display:block;width:min(100%,180px);height:auto;margin:0 auto .4rem}
    #part-compare figcaption strong,#part-compare figcaption span{display:block}
    #part-compare figcaption span{margin-top:.2rem}
    #part-compare a{display:inline-flex;align-items:center;min-height:44px;color:#114879;text-decoration:underline;text-underline-offset:2px}
    #part-compare :is(summary,select,a):focus-visible{outline:3px solid #114879;outline-offset:2px}
    #part-compare .pp-compare-note{font-size:.8rem;margin-bottom:0}
    @media(max-width:319px){#part-compare .pp-compare-grid{grid-template-columns:1fr}}
  `);
  document.head.append(style);
  const details=el('details');
  const summary=el('summary','Compare look-alike parts');summary.id='pp-compare-title';host.setAttribute('aria-labelledby',summary.id);
  const label=el('label','Choose a part family');label.htmlFor='pp-compare-select';
  const pick=el('select');pick.id=label.htmlFor;
  pairs.forEach((pair,i)=>{const option=el('option',pair[0]);option.value=String(i);pick.append(option);});
  const tip=el('p');tip.setAttribute('aria-live','polite');
  const grid=el('div');grid.className='pp-compare-grid';
  const note=el('p','Detail sketches are simplified and not to scale. Catalog links open the exact BrickLink variants.');note.className='pp-compare-note';
  details.append(summary,label,pick,tip,grid,note);host.append(details);
  function sketch(kind,flag){
    const n=(tag,attrs)=>{const o=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>o.setAttribute(k,v));return o;};
    const svg=n('svg',{viewBox:'0 0 132 82','aria-hidden':'true',focusable:'false'});
    const ink='#234361',tint='#cddcec',signal='#8a4d00';
    const circ=(cx,cy,r,fill,stroke=ink,width=2)=>n('circle',{cx,cy,r,fill,stroke,'stroke-width':width});
    const rect=(x,y,width,height,fill)=>n('rect',{x,y,width,height,rx:4,fill,stroke:ink,'stroke-width':2});
    if(kind==='tap'){
      svg.append(rect(23,35,51,14,tint),rect(29,49,20,20,tint),rect(18,22,39,12,tint),n('path',{d:'M78 42 H88',stroke:ink,'stroke-width':2}),circ(107,42,16,tint,signal,2));
      if(flag) svg.append(circ(107,42,7,ink));
    }else if(kind==='jumper'){
      svg.append(rect(23,17,86,48,tint),rect(29,23,74,36,'#fff'));
      if(flag) svg.append(circ(66,41,10,tint,signal,3),circ(66,41,5,'#fff',signal,1));
    }else{
      svg.append(rect(21,28,44,25,tint),circ(85,41,flag?25:20,tint,signal,2),circ(85,41,14,'#fff'));
    }
    return svg;
  }
  function render(){
    const [,hint,parts]=pairs[Number(pick.value)]||pairs[0];
    tip.textContent=hint;
    grid.replaceChildren(...parts.map(([id,name,clue,kind,flag])=>{
      const card=el('figure'),caption=el('figcaption'),link=el('a','BrickLink part '+id);
      link.href='https://www.bricklink.com/v2/catalog/catalogitem.page?P='+encodeURIComponent(id);
      caption.append(el('strong',name),el('span',clue),link);
      card.append(sketch(kind,flag),caption);
      return card;
    }));
  }
  pick.addEventListener('change',render);render();
})();
