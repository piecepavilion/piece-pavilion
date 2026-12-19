(() => {
  'use strict';
  const TARGET=25;
  const MAX_DRAFTS=30;
  const SESSION_KEY='pp-staff-clearance-calendar-v1';
  const CATEGORIES={minifigures:'Minifigures',parts:'Parts',keychains:'Keychains',sets:'Sets',other:'Other'};
  const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
  const prettyDate=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  const exactTime=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York',timeZoneName:'short'});
  const asDate=(id)=>new Date(id+'T12:00:00Z');
  const usd=(n)=>money.format(n/100);
  const dateOf=(t,core)=>core.toEasternInput(t).slice(0,10);
  const lotId=(value)=>/^\d{4,15}$/.test(value);
  const el=(tag, label, cls)=>{
    const node=document.createElement(tag);
    if(label !== null) node.textContent=label;
    if(cls) node.className=cls;
    return node;
  };
  function project(rows,t,core) {
    const today=dateOf(t,core);
    const active=rows.filter(row=>typeof row.endsAt==='string'&&Number.isFinite(Date.parse(row.endsAt))&&core.phase(row,t)==='active');
    const days=new Map([[today,[]]]);
    for (const row of rows) {
      if (typeof row.endsAt!=='string') continue;
      const end=Date.parse(row.endsAt);
      if(!Number.isFinite(end))continue;
      const day=dateOf(end,core);
      if(day<today)continue;
      if(!days.has(day))days.set(day,[]);
      days.get(day).push({...row,end,ended:end<=t});
    }
    let remaining=active.length;
    return {
      active:remaining,
      days:[...days].sort(([a],[b])=>a.localeCompare(b)).map(([date,deals])=>{
        deals.sort((a,b)=>a.end-b.end||String(a.id).localeCompare(String(b.id)));
        remaining-=deals.filter(d=>!d.ended).length;
        return {date,deals,remaining,open:Math.max(0,TARGET-remaining)};
      })
    };
  }
  function draftFrom(raw,core,t) {
    if(!raw||typeof raw.id!=='string'||!lotId(raw.id)||
      typeof raw.no!=='string'||!/^[a-z\d_.\-*]{1,60}$/i.test(raw.no)||
      typeof raw.name!=='string'||raw.name.length<1||raw.name.length>300||
      typeof raw.category!=='string'||!Object.hasOwn(CATEGORIES,raw.category)||
      !Number.isSafeInteger(raw.regularCents)||raw.regularCents<2||raw.regularCents>10_000_000||
      !Number.isInteger(raw.discountPct)||raw.discountPct<1||raw.discountPct>99||
      typeof raw.endsAt!=='string')throw Error('Choose an exact lot and enter a valid category, regular price and whole discount.');
    const end=Date.parse(raw.endsAt);
    if(!Number.isFinite(end)||end<=t||end>t+180*86400000)throw Error('Choose an end time in the next 180 days.');
    const sale=core.saleCents(raw.regularCents,raw.discountPct);
    if(sale<1||sale>=raw.regularCents)throw Error('The discount must lower the price by at least 1¢ without making it free.');
    const {id,no,name,category,regularCents,discountPct}=raw;
    return {id,no,name,category,regularCents,discountPct,endsAt:new Date(end).toISOString(),sale};
  }
  function reviewHref(d) {
    return '/employees/clearance/?review=calendar#'+new URLSearchParams({
      draft:'1',id:d.id,regularCents:String(d.regularCents),
      discountPct:String(d.discountPct),category:d.category,endsAt:d.endsAt
    });
  }
  function mount(root, api) {
    const host=root.querySelector('.pps-clearance');
    if(!host)return;
    const box=el('details',null,'pps-cal');
    box.append(el('summary','Deal calendar & replacement drafts'));
    const body=el('div',null,'pps-cal-body');
    const headline=el('h2','Deal calendar');
    const stat=el('p','Loading the Clearance schedule…','pps-cal-stat');
    const help=el('p','Dates are Eastern time. Projections use saved timer end dates, not future stock changes. Private drafts do not count toward 25.','pps-cal-muted');
    const days=el('div',null,'pps-cal-days');
    const draftPanel=el('section',null,'pps-cal-drafts');
    const stageHeading=el('h3','Stage a replacement');
    const stageHelp=el('p','Private to this browser tab. Preview a replacement here, then open it in the existing editor when ready. This calendar never posts deals or changes BrickLink.','pps-cal-muted');
    const form=el('form',null,'pps-cal-form');
    const lookupArea=el('div',null,'pps-cal-lookup');
    const input=el('input',null);input.type='text';input.inputMode='numeric';input.maxLength=15;input.autocomplete='off';input.placeholder='Exact BrickLink lot ID';
    const find=el('button','Find lot','pps-button');find.type='button';
    const idLabel=el('label','Exact BrickLink lot ID');idLabel.htmlFor=input.id='pps-cal-lot-id';
    lookupArea.append(idLabel,input,find);
    const selected=el('p','Find an exact lot to start.','pps-cal-muted');
    const fields=el('div',null,'pps-cal-fields');
    const category=el('select',null), price=el('input',null), discount=el('input',null), end=el('input',null);
    for(const [label,node,key] of [['Category',category,'category'],['Regular price ($)',price,'price'],['Discount (%)',discount,'discount'],['Ends (Eastern)',end,'end']]){
      const cell=el('div',null);const l=el('label',label);l.htmlFor=node.id='pps-cal-'+key;
      node.required=true;cell.append(l,node);fields.append(cell);
    }
    for(const [key,label] of Object.entries(CATEGORIES)){const opt=el('option',label);opt.value=key;category.append(opt);}
    Object.assign(price,{type:'number',inputMode:'decimal',min:'0.02',max:'100000.00',step:'0.01'});
    Object.assign(discount,{type:'number',inputMode:'numeric',min:'1',max:'99',step:'1',value:'10'});
    end.type='datetime-local';
    const add=el('button','Save private draft','pps-button pps-primary');add.type='submit';add.disabled=true;
    const feedback=el('p','','pps-cal-muted');feedback.setAttribute('role','status');
    const staged=el('div',null,'pps-cal-staged');
    form.append(lookupArea,selected,fields,add,feedback);
    draftPanel.append(stageHeading,stageHelp,form,el('h4','Replacement previews'),staged);
    body.append(headline,stat,help,days,draftPanel);
    box.append(body);
    host.querySelector('.pps-warning').after(box);
    let rows=null, picked=null, lookupVersion=0, lastView='', drafts=[];
    const now=()=>api.clock();
    const message=(value)=>{feedback.textContent=value;};
    try {
      const old=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'[]');
      if(Array.isArray(old)) drafts=old.slice(0,MAX_DRAFTS).flatMap(x=>{
        try{return [draftFrom(x,api,now())];}catch(_){return [];}
      });
    }catch(_){}
    function persist() {
      try { sessionStorage.setItem(SESSION_KEY,JSON.stringify(drafts)); return true; }
      catch (_) { return false; }
    }
    function renderDrafts() {
      staged.replaceChildren();
      if(!drafts.length){staged.append(el('p','No replacements staged yet.','pps-cal-muted'));return;}
      for(const d of drafts) {
        const card=el('article',null,'pps-cal-draft');
        const title=el('strong',d.name);
        const meta=el('p',CATEGORIES[d.category]+' · #'+d.no+' · Lot '+d.id);
        const prices=el('p',usd(d.regularCents)+' → '+usd(d.sale)+' · '+d.discountPct+'% off','pps-cal-prices');
        const ends=el('p','Ends '+prettyDate.format(asDate(dateOf(d.endsAt,api)))+' at '+exactTime.format(Date.parse(d.endsAt)));
        const actions=el('div',null,'pps-cal-actions');
        const remove=el('button','Remove draft','pps-button');remove.type='button';
        remove.setAttribute('aria-label','Remove draft for '+d.name);
        const isActive=rows?.some(row=>String(row.id)===d.id && api.phase(row,now())==='active');
        if(isActive) actions.append(el('span','This lot already has an active deal.','pps-cal-muted'));
        else if(rows===null) actions.append(el('span','Reload the live schedule before review.','pps-cal-muted'));
        else if(Date.parse(d.endsAt)<=now()) actions.append(el('span','Draft end time passed. Restage this lot with a future time.','pps-cal-muted'));
        else {const review=el('a','Review in editor','pps-button');review.href=reviewHref(d);actions.append(review);}
        remove.addEventListener('click',()=>{drafts=drafts.filter(x=>x.id!==d.id);const saved=persist();renderDrafts();add.focus();message(saved?'Private draft removed.':'Draft removed for now; this browser could not update saved drafts.');});
        actions.append(remove);card.append(title,meta,prices,ends,actions);staged.append(card);
      }
    }
    function update(next) {
      rows=Array.isArray(next)?next:null;
      renderSchedule();
    }
    function renderSchedule(){
      const t=now();
      const data=rows===null?null:project(rows,t,api);
      const view=JSON.stringify([data,drafts.map(d=>[d.id,Date.parse(d.endsAt)<=t])]);
      if(view===lastView)return;
      lastView=view; days.replaceChildren();
      renderDrafts();
      if(!data){stat.textContent='Live deal schedule unavailable. Refresh Staff to try again.';return;}
      const n=Math.max(0,TARGET-data.active);
      stat.textContent=data.active+' planned active now · '+(n?n+' '+(n===1?'opening':'openings')+' now':'target met');
      for(const d of data.days){
        const section=el('section',null,'pps-cal-day');
        const top=el('div',null,'pps-cal-day-top');
        const day=el('h3',prettyDate.format(asDate(d.date)));
        const count=el('span',d.remaining+' projected at day end'+(d.open?' · '+d.open+' to refill':' · target met'),d.open?'pps-cal-gap':'pps-cal-target');
        top.append(day,count);section.append(top);
        if(d.deals.length){
          const list=el('ul',null);
          for(const deal of d.deals) {
            const li=el('li',null);
            li.append(el('span',deal.name||deal.no||'Deal '+deal.id),el('span',(deal.ended?'Ended ':'Ends ')+exactTime.format(deal.end),'pps-cal-muted'));
            list.append(li);
          }
          section.append(list);
        } else section.append(el('p','No expiries scheduled.','pps-cal-muted'));
        days.append(section);
      }
    }
    function clearLookup() {
      lookupVersion++;
      picked=null;find.disabled=false;add.disabled=true;selected.textContent='Find an exact lot to start.';
      message('');
    }
    input.addEventListener('input',clearLookup);
    async function lookup(){
      const id=input.value.trim();
      if(!lotId(id)){message('Enter the exact numeric BrickLink lot ID.');return;}
      const token=++lookupVersion;
      picked=null;find.disabled=true;add.disabled=true;selected.textContent='Checking exact lot…';message('');
      try{
        const matches=await api.lookup(id);
        if(token!==lookupVersion) return;
        const lot=matches.find(x=>String(x.id)===id);
        if(!lot)throw Error('That exact lot is not available in the Staff inventory lookup.');
        picked=lot;selected.textContent=lot.name+' · #'+lot.no+' · Lot '+id;
        category.value=Object.hasOwn(CATEGORIES,lot.category)?lot.category:'other';
        price.value=Number(lot.regularCents)>0?(lot.regularCents/100).toFixed(2):'';
        discount.value=Number(lot.rate)>0&&Number(lot.rate)<100?lot.rate:10;
        end.value=api.toEasternInput(now()+7*86400000);
        const prior=drafts.find(d=>d.id===id);
        if(prior){category.value=prior.category;price.value=(prior.regularCents/100).toFixed(2);discount.value=prior.discountPct;end.value=api.toEasternInput(prior.endsAt);}
        add.disabled=false;category.focus();
      }catch(e){if(token===lookupVersion){selected.textContent='No lot selected.';message(e?.message||'Unable to look up this lot.');}}
      finally{if(token===lookupVersion)find.disabled=false;}
    }
    find.addEventListener('click',lookup);
    input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!find.disabled)lookup();}});
    form.addEventListener('submit',e=>{
      e.preventDefault();
      if(!picked)return;
      try{
        const draft=draftFrom({id:String(picked.id),no:picked.no,name:picked.name,category:category.value,
          regularCents:Math.round(Number(price.value)*100),discountPct:Number(discount.value),endsAt:api.fromEasternInput(end.value)},api,now());
        if(!drafts.some(row=>row.id===draft.id)&&drafts.length>=MAX_DRAFTS)throw Error('Remove an old draft before adding another.');
        drafts=[...drafts.filter(row=>row.id!==draft.id),draft];
        const saved=persist();
        lastView='';renderSchedule();
        message(saved?'Draft saved in this tab. Nothing was posted.':'Draft ready for this view, but browser storage is unavailable. Nothing was posted.');
      }catch(err){message(err?.message||'Couldn’t stage the draft.');}
    });
    renderDrafts();
    box.addEventListener('toggle',()=>{if(box.open)renderSchedule();});
    setInterval(()=>{if(box.open)renderSchedule();},15000);
    return {update};
  }
  const feature={mount,project,draftFrom,reviewHref};
  if(typeof window!=='undefined') window.PPClearanceDealCalendar=feature;
  if(typeof module!=='undefined') module.exports=feature;
})();
