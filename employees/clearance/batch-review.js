(() => {
  'use strict';
  if (location.hash !== '#batch-review') return;
  addEventListener('DOMContentLoaded', () => {
    const api=window.PPClearanceStaffAPI, regular=document.getElementById('pp-clearance-staff');
    if (!api || !regular) return;
    const make=(tag,label)=>{const x=document.createElement(tag);if(label)x.textContent=label;return x;};
    const wrap=make('main'), heading=make('h1','Clearance batch review');
    wrap.style.cssText='max-width:64rem;margin:2rem auto;padding:0 1rem';
    const label=make('label','Draft rows (JSON)'), input=make('textarea');
    input.id='pps-batch-json'; input.rows=9; input.style.cssText='display:block;width:100%;max-width:100%;font-family:monospace;box-sizing:border-box';
    label.htmlFor=input.id;
    const review=make('button','Verify and preview batch'), apply=make('button','Post verified Clearance deals');
    review.type=apply.type='button';apply.disabled=true;
    review.style.marginRight='1rem';
    const status=make('p');status.setAttribute('role','status'); status.setAttribute('aria-live','polite');
    const list=make('ol'), help=make('p','Staff only. Verifies the exact lot and current sale price. Does not change or submit anything to BrickLink.');
    wrap.append(heading,help,label,input,review,apply,status,list);
    regular.replaceWith(wrap);
    let staged=[],working=false;
    const isSame=(a,b)=>a.id===b.id&&a.no.toLowerCase()===b.no.toLowerCase()&&a.regularCents===b.regularCents&&a.discountPct===b.discountPct&&a.category===b.category&&Date.parse(a.endsAt)===Date.parse(b.endsAt);
    const dollars=c=>'$'+(c/100).toFixed(2);
    function validate(value){
      const a=JSON.parse(value);
      if(!Array.isArray(a)||!a.length||a.length>30)throw Error('Provide 1–30 draft rows.');
      const ids=new Set(), modes=new Set(['minifigures','parts','keychains','sets','other']);
      return a.map(x=>{
        const {id,no,regularCents,discountPct,category,endsAt}=x||{};
        if(typeof id!=='string'||!/^\d{4,15}$/.test(id)||ids.has(id)||typeof no!=='string'||!/^[a-z\d_.\-*]{1,60}$/i.test(no)||!modes.has(category)||!Number.isInteger(regularCents)||regularCents<2||regularCents>1e7||!Number.isInteger(discountPct)||discountPct<1||discountPct>99||typeof endsAt!=='string'||!Number.isFinite(Date.parse(endsAt))||Date.parse(endsAt)<=api.clock()||Date.parse(endsAt)>api.clock()+180*86400000)throw Error('Duplicate or invalid draft row: '+String(id||'unknown'));
        ids.add(id);
        const sale=api.saleCents(regularCents,discountPct);
        if(sale<1||sale>=regularCents)throw Error('The price must drop by at least 1¢.');
        return {id,no,regularCents,discountPct,category,endsAt:new Date(endsAt).toISOString(),sale};
      });
    }
    input.addEventListener('input',()=>{staged=[];apply.disabled=true;list.replaceChildren();status.textContent='';});
    review.addEventListener('click',async()=>{
      if(working)return;working=true;input.disabled=review.disabled=apply.disabled=true;
      staged=[];list.replaceChildren();status.textContent='Checking the exact lots and their BrickLink prices…';
      try{
        const draft=validate(input.value), existing=await api.list(), checked=[];
        for (const d of draft){
          const prior=existing.find(x=>x.id===d.id);
          if(prior && !isSame(prior,d))throw Error('A different deal is already saved for lot '+d.id+'. This batch won’t replace it.');
          if(prior)continue;
          const rows=await api.lookup(d.id), lot=rows.find(x=>x.id===d.id&&x.no.toLowerCase()===d.no.toLowerCase());
          if(!lot||lot.actual!==d.sale||(lot.rate!==0&&(lot.rate!==d.discountPct||lot.regularCents!==d.regularCents)))throw Error('BrickLink does not match draft '+d.no+' (lot '+d.id+'). Nothing was posted.');
          checked.push(d);
          list.append(make('li',d.no+' · lot '+d.id+' · '+d.discountPct+'% · '+dollars(d.sale)+' · ends '+api.toEasternInput(d.endsAt).replace('T',' ')+' ET'));
        }
        const active=existing.filter(x=>api.phase(x,api.clock())==='active').length;
        if(active+checked.length>30)throw Error('This would go over 30 active deals.');
        staged=checked;
        status.textContent=checked.length?checked.length+' verified and ready to post. '+(draft.length-checked.length)+' already saved.':'All these deals are already saved.';
        apply.disabled=!checked.length;
      }catch(e){status.textContent=e?.message||'Couldn’t verify the batch.';}finally{working=false;input.disabled=review.disabled=false;}
    });
    apply.addEventListener('click',async()=>{
      if(working||!staged.length)return;
      working=true;input.disabled=review.disabled=apply.disabled=true;
      const planned=staged;staged=[];let completed=0;
      try{
        const existing=await api.list();
        for(const d of planned){
          const row=existing.find(x=>x.id===d.id);
          if(row && !isSame(row,d))throw Error('Another edit changed lot '+d.id+'.');
          if(!row){
            const saved=await api.save({...d,confirmBricklinkPrice:true});
            if(!saved||!isSame(saved,d))throw Error('Couldn’t verify saving lot '+d.id+'.');
          }
          completed++;
          status.textContent=completed+' of '+planned.length+' posted and verified.';
        }
        const after=await api.list();
        if(!planned.every(d=>after.some(x=>isSame(x,d))))throw Error('Could not confirm all items after saving. Review before retrying.');
        status.textContent='Complete: '+completed+' deals posted and verified.';
      }catch(e){
        status.textContent='Stopped after '+completed+' confirmed deals: '+(e?.message||'batch unavailable')+' Verify again before posting any remaining items.';
      }finally{working=false;input.disabled=review.disabled=false;}
    });
  });
})();
