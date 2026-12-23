/* Piece Pavilion database: browser-only, stock-aware minifigure planner.
   Uses complete conventional torso and hip/leg assemblies, never a catalog-only item. */
(() => {
  'use strict';
  const w=window;
  const features=w.ppDBFeatures=w.ppDBFeatures||{};
  const slots=[
    {key:'head',title:'1. Head',optional:false,test:r=>/^3626(?:[a-z0-9]*)$/i.test(r.no)&&/^Minifigure, Head(?: |$)/i.test(r.name)},
    {key:'torso',title:'2. Torso with arms & hands',optional:false,test:r=>/^973[a-z0-9]+$/i.test(r.no)&&/^Torso\b/i.test(r.name)&&/\bArms\b/i.test(r.name)&&/\bHands\b/i.test(r.name)&&/\s\/\s/.test(r.name)},
    {key:'legs',title:'3. Hips & legs',optional:false,test:r=>/^970c00[a-z0-9]*$/i.test(r.no)&&/^Hips\s+and\s+Legs\b/i.test(r.name)},
    {key:'hair',title:'4. Hair or hat',optional:true,test:r=>/^Minifigure, (?:Hair|Headgear)\b/i.test(r.name)&&!(/\b(?:Accessory|Small Stud Size|Plume|Visor)\b/i.test(r.name))},
    {key:'accessory',title:'5. Accessory',optional:true,test:r=>/^Minifigure, (?:Utensil|Shield)\b/i.test(r.name)}
  ];
  function eligible(row,slot){
    return row?.type==='PART'&&/^\d{4,15}$/.test(String(row.lot))&&typeof row.name==='string'&&typeof row.no==='string'&&Number.isSafeInteger(Number(row.qty))&&Number(row.qty)>0&&Number.isFinite(Number(row.price))&&Number(row.price)>=0&&/^(new|used)$/i.test(row.cond||'')&&slot.test(row)&&(!row.cat||({head:/^Minifigure, Head$/,torso:/^Minifigure, Torso Assembly(?:,|$)/,legs:/^Minifigure, Legs(?:, Decorated)?$/,hair:/^Minifigure, (?:Hair|Headgear)$/,accessory:/^Minifigure, (?:Utensil(?:, Decorated)?|Shield)$/})[slot.key].test(row.cat));
  }
  const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
  const optionsFor=(rows,slot)=>rows.filter(r=>eligible(r,slot)).sort((a,b)=>Number(a.price)-Number(b.price)||String(a.name).localeCompare(b.name)||String(a.lot).localeCompare(b.lot));
  const labelFor=(r,ctx)=>r.name+' • '+(r.color||'Color not listed')+' • '+r.cond+' • '+ctx.money(Number(r.price))+' • #'+r.no;
  features.minifig=function(root,ctx){
    const heading=el('h3','Build Your Own Minifigure');
    const intro=el('p','Pick a head, torso and legs, then add optional hair or a hat and an accessory. Shop real pieces from Piece Pavilion. These are individual component photos, not a rendered assembled figure. Unusual combinations may not fit perfectly; check each part before ordering.');
    const status=el('p','','db-tool-message');status.setAttribute('aria-live','polite');
    const grid=el('div',undefined,'db-tool-grid');
    const total=el('p','Estimated pieces total: '+ctx.money(0),'db-tool-message');total.setAttribute('aria-live','polite');
    const note=el('p','Prices are inventory-snapshot estimates before shipping and applicable taxes. Checkout and final prices are on BrickLink.');
    const actions=el('div',undefined,'db-tool-row');
    const add=el('button','Add selected pieces to cart'); add.type='button';add.disabled=true;
    const reset=el('button','Start over');reset.type='button';
    const result=el('p','','db-tool-message');result.setAttribute('role','status');
    actions.append(add,reset);
    root.append(heading,intro,status,grid,total,note,actions,result);
    const controls=new Map(); let busy=false;
    for(const slot of slots){
      const card=el('article',undefined,'db-tool-card');card.style.minWidth='0';
      const label=el('label',slot.title+(slot.optional?' (optional)':''));
      const select=el('select');select.style.display='block';select.style.width='100%';select.style.maxWidth='100%';select.style.minHeight='44px';label.append(select);
      const detail=el('div');detail.style.marginTop='0.7rem';
      card.append(label,detail);grid.append(card);
      controls.set(slot.key,{slot,select,detail,rows:new Map()});
      select.addEventListener('change',()=>{result.textContent='';update();});
    }
    function getSelected(){return [...controls.values()].map(control=>control.rows.get(control.select.value)).filter(Boolean);}
    function update(){
      for(const control of controls.values()){
        const {slot,select,detail,rows}=control,r=rows.get(select.value);
        detail.replaceChildren();
        if(!r){detail.append(el('p',slot.optional?'Skip this piece, or choose one above.':'Choose a piece above.'));continue;}
        const img=el('img');img.src=ctx.img(r);img.alt=r.name;img.loading='lazy';img.style.width='100%';img.style.height='110px';img.style.objectFit='contain';
        img.addEventListener('error',()=>{const fallback=el('p','Photo unavailable for this listing.');img.replaceWith(fallback);},{once:true});
        const info=el('p',r.name);const meta=el('p',[r.color,r.cond,'#'+r.no,'Available: '+r.qty].filter(Boolean).join(' · '));
        const price=el('strong',ctx.money(Number(r.price)));
        const link=el('a','View exact BrickLink listing');link.href=ctx.link(r);link.target='_blank';link.rel='noopener noreferrer';
        detail.append(img,info,meta,price,el('br'),link);
      }
      const rows=getSelected(),sum=rows.reduce((n,r)=>n+Math.round(Number(r.price)*100),0)/100;
      total.textContent='Estimated pieces total: '+ctx.money(sum)+' ('+rows.length+' '+(rows.length===1?'piece':'pieces')+')';
      const ready=ctx.status()==='ready',required=[...controls.values()].filter(c=>!c.slot.optional).every(c=>!!c.rows.get(c.select.value));
      add.disabled=busy||!ready||!required;
      reset.disabled=busy;
      for(const {select} of controls.values())select.disabled=busy||!ready;
      if(ready&&!required)status.textContent='Choose the three required body pieces to make a minifigure.';
      else if(ready)status.textContent='Your selected pieces are ready to add to your Piece Pavilion cart.';
      else status.textContent=ctx.status()==='loading'?'Checking available inventory…':'Inventory cannot be verified right now. Adding pieces is disabled until a fresh check succeeds.';
    }
    function populate(){
      const rows=ctx.items()||[];
      for(const control of controls.values()){
        const {slot,select}=control,prior=select.value;
        const list=optionsFor(rows,slot),next=new Map(list.map(r=>[String(r.lot),r]));
        control.rows=next;
        const blank=el('option',list.length?(slot.optional?'None selected':'Choose a piece…'):'No verified listings available');blank.value='';
        select.replaceChildren(blank);
        for(const row of list){const opt=el('option',labelFor(row,ctx));opt.value=String(row.lot);select.append(opt);}
        select.value=next.has(prior)?prior:'';
      }
      update();
    }
    add.addEventListener('click',async()=>{
      if(busy||add.disabled)return;
      const rows=getSelected();
      busy=true;result.textContent='Checking selected pieces…';update();
      try{
        const reply=await ctx.addLots(rows.map(row=>({row,qty:1})));
        result.textContent=reply?.message||(reply?.ok?'Selected pieces added to your cart.':'Could not add the pieces. Check stock and try again.');
        if(reply?.ok)for(const c of controls.values())c.select.value='';
      }catch(_){result.textContent='Could not add the pieces. Check stock and try again.';}
      finally{busy=false;populate();}
    });
    reset.addEventListener('click',()=>{for(const c of controls.values())c.select.value='';result.textContent='';update();});
    root.addEventListener('pp:db-inventory',populate);
    populate();
  };
})();
