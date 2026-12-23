/* Piece Pavilion LEGO Database: match a pasted parts list against exact inventory lots. */
(() => {
  'use strict';
  const norm = s => String(s ?? '').trim().toLowerCase().replace(/\s+/g,' ').replace(/\bgrey\b/g,'gray');
  const condition = s => { const k=norm(s);return ['n','new'].includes(k)?'new':['u','used'].includes(k)?'used':['','either','any'].includes(k)?'either':null; };
  function parse(text) {
    if (text.length>20000) throw Error('Use a list of up to 20,000 characters.');
    const lines=text.split(/\r?\n/).map((value,index)=>({value:value.trim(),index:index+1})).filter(x=>x.value);
    if(lines.length>101) throw Error('Use a maximum of 100 rows at a time.');
    const requests=new Map();
    let total=0;
    for(const {value,index} of lines) {
      const fields=value.split(value.includes('\t')?'\t':',').map(s=>s.trim());
      if(index===lines[0].index && /^(part(?: id| number)?|item(?: id| number)?|id)$/i.test(fields[0]) && /^(color|colour)$/i.test(fields[1]||''))continue;
      if(fields.length<3||fields.length>4) throw Error('Line '+index+': use part ID, color, quantity, optionally new or used.');
      const [no,color,quantity,rawCondition]=fields, cond=condition(rawCondition);
      if(!/^[A-Za-z0-9_*-]{1,60}$/.test(no)||!color||color.length>80||!/^[1-9]\d{0,3}$/.test(quantity)||Number(quantity)>5000||!cond)throw Error('Line '+index+': check the exact part ID, color, quantity (1–5000) and condition.');
      total+=Number(quantity);
      if(total>10000)throw Error('Use a maximum of 10,000 pieces per list.');
      const key=JSON.stringify([norm(no),norm(color),cond]);
      const previous=requests.get(key);
      if(previous)previous.qty+=Number(quantity);
      else requests.set(key,{no,color,qty:Number(quantity),cond});
    }
    if(!requests.size)throw Error('Paste at least one part to match.');
    return [...requests.values()];
  }
  function match(reqs, inventory, cart) {
    // A single pool per exact lot avoids promising the same stock twice, including overlapping new/either requests.
    const remaining=new Map(), rows=[], duplicates=new Set(), added=new Map();
    for(const c of cart) {
      if(c && Number.isSafeInteger(Number(c.qty))&&Number(c.qty)>0)
        added.set(String(c.lot),(added.get(String(c.lot))||0)+Number(c.qty));
    }
    for(const row of inventory) {
      if(row?.type!=='PART'||!/^\d{4,15}$/.test(String(row.lot))||!Number.isSafeInteger(Number(row.qty))||Number(row.qty)<=0||!Number.isFinite(Number(row.price))||Number(row.price)<0||!['new','used'].includes(condition(row.cond)))continue;
      const lot=String(row.lot);
      if(remaining.has(lot)){duplicates.add(lot);continue;}
      rows.push(row);remaining.set(lot,Math.max(0,Number(row.qty)-(added.get(lot)||0)));
    }
    for(const lot of duplicates)remaining.delete(lot);
    const output=[], batches=new Map();
    let cents=0,wanted=0,found=0;
    // Match specific condition first, irrespective of input order.
    const ordered=reqs.map((r,index)=>({r,index})).sort((a,b)=>Number(a.r.cond==='either')-Number(b.r.cond==='either'));
    for(const {r,index} of ordered) {
      let left=r.qty;
      const matches=[];
      const variants=rows.filter(row=>remaining.has(String(row.lot))&&norm(row.no)===norm(r.no)&&
        (norm(row.color)===norm(r.color)||(/^\d{1,5}$/.test(r.color)&&String(row.color_id??'')===r.color))&&
        (r.cond==='either'||condition(row.cond)===r.cond));
      variants.sort((a,b)=>Math.round(Number(a.price)*100)-Math.round(Number(b.price)*100)||String(a.lot).localeCompare(String(b.lot)));
      for(const row of variants) {
        if(left<=0)break;
        const key=String(row.lot),qty=Math.min(left,remaining.get(key));
        if(!qty)continue;
        remaining.set(key,remaining.get(key)-qty);left-=qty;
        const cost=Math.round(Number(row.price)*100)*qty;
        matches.push({row,qty,cost});
        const prev=batches.get(key);
        if(prev)prev.qty+=qty;else batches.set(key,{row,qty});
        cents+=cost;
      }
      wanted+=r.qty;found+=r.qty-left;
      output[index]={r,matches,missing:left};
    }
    return {output,batches:[...batches.values()],cents,wanted,found};
  }
  const el=(tag,txt='',cls='')=>{const e=document.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e;};
  const button=txt=>{const b=el('button',txt);b.type='button';return b;};
  const api=window.ppDBFeatures ||= {};
  api.buildList=function(root,ctx) {
    const title=el('h3','Build List Matcher');
    const intro=el('p','Paste your parts list to find exact color matches in our store. Quantities are additional pieces, after accounting for your current Piece Pavilion cart.');
    const hints=el('p','One part per line: part ID, color (name or BrickLink color ID), quantity, condition (optional: new, used, either). Commas or tabs work. Example: 3001, Red, 4, new. We never substitute a different color or part.');
    const label=el('label','Your build list');
    const input=el('textarea');
    input.rows=6;input.maxLength=20000;input.placeholder='3001, Red, 4, new\n3023, White, 2, either';
    label.append(input);
    const controls=el('div','','db-tool-row'), find=button('Match my parts'), clear=button('Clear list');
    controls.append(find,clear);
    const status=el('p','','db-tool-message');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const results=el('div');
    root.append(title,intro,hints,label,controls,status,results);
    let plan=null,pending=false,reviewButton=null;
    const invalidate=(msg)=>{plan=null;reviewButton=null;results.replaceChildren();status.textContent=msg||'';};
    const ready=()=>ctx.status()==='ready';
    const statusCopy=()=>({loading:'Waiting for our inventory snapshot…',error:'Inventory is unavailable. Try refreshing the page.',stale:'Inventory is older than our safe shopping window. Refresh before adding pieces.'})[ctx.status()]||'';
    function sync() {find.disabled=pending||!['ready','stale'].includes(ctx.status());clear.disabled=pending;input.disabled=pending;if(reviewButton)reviewButton.disabled=pending||!ready();}
    function render() {
      results.replaceChildren();
      reviewButton=null;
      const {found,wanted,cents,output,batches}=plan;
      const summary=el('p',found+' of '+wanted+' pieces matched · Estimated parts: '+ctx.money(cents/100),'db-tool-message');
      results.append(summary,el('p','Stock and prices are from our latest verified snapshot. Shipping, taxes and final prices are calculated on BrickLink. No purchase or reservation happens here.'));
      for(const {r,matches,missing} of output) {
        const panel=el('section','','db-tool-card');
        panel.append(el('h4','#'+r.no+' · '+r.color+' · '+r.cond+' · '+r.qty+' needed'));
        panel.append(el('p',missing===0?'Fully matched':missing+' piece'+(missing===1?'':'s')+' not available to add from this snapshot'));
        for(const {row,qty,cost} of matches) {
          const entry=el('div','','db-tool-row');
          const image=el('img');image.src=ctx.img(row);image.alt=String(row.name||row.no);image.loading='lazy';image.width=54;image.height=54;
          image.addEventListener('error',()=>image.hidden=true,{once:true});
          const details=el('div');details.append(el('strong',row.name||row.no),el('p',row.color+' · '+row.cond+' · '+qty+' × '+ctx.money(Number(row.price))+' = '+ctx.money(cost/100)));
          const link=el('a','Check this exact lot on BrickLink');link.href=ctx.link(row);link.target='_blank';link.rel='noopener noreferrer';
          details.append(link);entry.append(image,details);panel.append(entry);
        }
        results.append(panel);
      }
      if(batches.length) {
        reviewButton=button('Add '+found+' matched piece'+(found===1?'':'s')+' to cart');
        if(found<wanted) results.append(el('p','Some items are missing. This button adds only the listed matches.'));
        const note=el('p','Review the exact lots, quantities and estimated total above before adding.');
        results.append(note,reviewButton);
        reviewButton.addEventListener('click',async()=>{
          if(pending||!plan||!ready())return;
          pending=true;sync();status.textContent='Rechecking these exact listings…';
          try{
            const reply=await ctx.addLots(batches);
            if(reply?.ok) {
              invalidate(reply.message||'Matched pieces added to your Piece Pavilion cart.');
              const cartLink=el('a','View cart');cartLink.href='/cart/';results.append(cartLink);
            }else{
              invalidate(reply?.message||'Stock could not be confirmed. Nothing was added. Match again.');
            }
          }catch(_){invalidate('Could not verify and add the list. Check your cart before trying again.');}
          finally{pending=false;sync();}
        });
      }
      status.textContent=statusCopy();
      sync();
    }
    find.addEventListener('click',()=>{
      if(pending||!['ready','stale'].includes(ctx.status()))return;
      invalidate();
      try {
        const cart=window.ppCartItems?.read?.()||[];
        plan=match(parse(input.value),ctx.items(),cart);
        render();
      }catch(err){invalidate(err.message||'Unable to match the list.');}
    });
    clear.addEventListener('click',()=>{if(pending)return;input.value='';invalidate(statusCopy());input.focus();});
    input.addEventListener('input',()=>{if(!pending)invalidate(statusCopy());});
    root.addEventListener('pp:db-inventory',()=>{if(!pending)invalidate(statusCopy()||(input.value?'Inventory updated. Match again to review current stock.':''));sync();});
    const changed=()=>{if(!pending&&plan){invalidate('Cart changed. Match again to review available quantities.');sync();}};
    window.addEventListener('pp:cart-changed',changed);
    window.addEventListener('storage',event=>{if(event.key==='pp-cart'||event.key===null)changed();});
    status.textContent=statusCopy();sync();
  };
})();