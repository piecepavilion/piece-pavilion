(function () {
  'use strict';
  const categories = [['minifigures','Minifigures'],['parts','Parts'],['keychains','Keychains'],['sets','Sets'],['other','Other']];
  const categoryLabels = Object.fromEntries(categories);
  const currency = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
  const eastern = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  const dollars = n => currency.format(Number(n) / 100);
  const create = (tag, cls, value) => {
    const element = document.createElement(tag);
    if (cls) element.className = cls;
    if (value !== undefined) element.textContent = value;
    return element;
  };
  function allowedURL(value, image = false) {
    try {
      const u = new URL(value, document.baseURI);
      const host = u.hostname;
      if (u.protocol !== 'https:' || u.username || u.password || u.port) return '';
      if (host === 'bricklink.com' || host.endsWith('.bricklink.com') ||
        (image && (u.origin === location.origin || host === 'piecepavilion.com' || host === 'www.piecepavilion.com'))) return u.href;
    } catch (_) {}
    return '';
  }
  function previewImage(value) {
    const img = create('img','pps-image');
    img.alt = '';
    const url = allowedURL(value,true);
    if (!url) { img.hidden = true; return img; }
    img.src = url;
    img.addEventListener('error',()=> { img.hidden = true; },{once:true});
    return img;
  }
  function mount(root, api) {
    root.innerHTML = '<section class="pps-clearance" aria-label="Clearance Staff editor">' +
      '<header class="pps-header"><div><p class="pps-eyebrow">PIECE PAVILION STAFF</p><h1>Clearance editor</h1><p>Choose listings, price each deal, and decide when it ends.</p></div><div id="pps-count" class="pps-count" aria-live="polite">Checking deals…</div></header>' +
      '<div class="pps-warning"><strong>BrickLink prices are manual.</strong> Update the exact BrickLink lot to the sale price before you save here. This editor never changes BrickLink; restore the regular price there yourself when the deal ends.</div>' +
      '<div class="pps-columns"><section class="pps-panel" aria-labelledby="pps-form-title"><h2 id="pps-form-title">Add a deal</h2>' +
      '<form id="pps-lookup" class="pps-lookup"><label for="pps-id">BrickLink catalog or lot number</label><div class="pps-search"><input id="pps-id" placeholder="Example: 71051-1" maxlength="64" autocomplete="off" required><button id="pps-find" type="submit" class="pps-button pps-primary">Find item</button></div><p class="pps-small">A catalog number can match several listings. Pick the exact lot and check that it’s active and in stock on BrickLink.</p></form>' +
      '<p id="pps-status" class="pps-status" role="status" aria-live="polite"></p><div id="pps-matches" hidden></div><div id="pps-picked" class="pps-picked" hidden></div>' +
      '<form id="pps-form" hidden><div class="pps-fields"><div><label for="pps-category">Category</label><select id="pps-category" required></select></div>' +
      '<div><label for="pps-off">Percent off</label><input id="pps-off" type="number" inputmode="numeric" min="1" max="99" step="1" value="10" required></div>' +
      '<div><label for="pps-price">Regular price ($)</label><input id="pps-price" type="number" inputmode="decimal" min="0.01" step="0.01" required></div>' +
      '<div><label for="pps-end">Ends (New York time)</label><input id="pps-end" type="datetime-local" required></div></div>' +
      '<p class="pps-small">Enter the price this lot normally sells for, not the price you just set on BrickLink.</p><div class="pps-price-strip"><span>Deal price</span><strong id="pps-deal-price">—</strong></div>' +
      '<p class="pps-small">The card says “Over” when its clock runs out and drops off at the next midnight Eastern.</p>' +
      '<label class="pps-confirm-price" for="pps-confirm-price"><input id="pps-confirm-price" type="checkbox" required><span>I matched this deal price on the exact BrickLink lot and verified the regular price above is accurate.</span></label><div class="pps-actions"><button id="pps-save" class="pps-button pps-primary" type="submit">Save Clearance Deal</button><button id="pps-cancel" class="pps-button" type="button">Cancel</button></div></form></section>' +
      '<section class="pps-panel" aria-labelledby="pps-list-title"><h2 id="pps-list-title">Manage deals</h2><p class="pps-small">Aim for 20–30 active deals. Ended deals don’t count toward the limit.</p><p id="pps-list-error" class="pps-status" role="status"></p><div id="pps-list"></div></section></div></section>';
    const get = id => root.querySelector('#pps-' + id);
    const findForm=get('lookup'), search=get('id'), find=get('find'), matches=get('matches'), picked=get('picked'), form=get('form');
    const status=get('status'), category=get('category'), off=get('off'), price=get('price'), ends=get('end'), save=get('save'), list=get('list');
    const listError=get('list-error'), count=get('count'), title=get('form-title'), priceConfirmed=get('confirm-price');
    let rows=[], selected=null, pending=false, confirmId=null, searchVersion=0, listVersion=0, disposed=false, signature='';
    for (const [key,label] of categories) { const option=create('option','',label); option.value=key; category.append(option); }
    function say(msg, error=false) {
      status.textContent=msg;
      status.classList.toggle('pps-error',error);
    }
    const now = () => typeof api.clock === 'function' ? api.clock() : Date.now();
    const phase = (deal, t=now()) => api.phase(deal,t);
    const activeCount = (t=now()) => rows.filter(d=>phase(d,t)==='active').length;
    function itemLink(url) {
      const href=allowedURL(url);
      if (!href) return null;
      const a=create('a','pps-link','View exact lot on BrickLink');
      a.href=href; a.target='_blank'; a.rel='noopener noreferrer';
      return a;
    }
    function showPrice() {
      const cents=Math.round(Number(price.value)*100), pct=Number(off.value);
      get('deal-price').textContent = price.value && off.value && Number.isSafeInteger(cents) && cents>0 && Number.isInteger(pct) && pct>=1 && pct<=99
        ? dollars(api.saleCents(cents,pct)) : '—';
    }
    function clearSelection() {
      selected=null;
      picked.replaceChildren();
      picked.hidden=true;
      form.hidden=true;
      title.textContent='Add a deal';
      priceConfirmed.checked=false;
      save.textContent='Save Clearance Deal';
    }
    function choose(item, edit=false) {
      if (pending) return;
      selected=item;
      matches.hidden=true;
      matches.replaceChildren();
      if (edit) search.value=item.no;
      picked.hidden=false;
      const details=create('div','pps-picked-details');
      details.append(create('strong','',item.name),create('span','pps-small','#'+item.no+(item.condition?' · '+item.condition:'')+(item.qty>0?' · '+item.qty+' in snapshot':'')));
      const a=itemLink(item.bricklinkUrl);
      if (a) details.append(a);
      picked.replaceChildren(previewImage(item.imageUrl),details);
      category.value=Object.hasOwn(categoryLabels,item.category) ? item.category : 'other';
      off.value=edit ? item.discountPct : 10;
      price.value=Number(item.regularCents)>0 ? (item.regularCents/100).toFixed(2) : '';
      ends.value=edit ? api.toEasternInput(item.endsAt) : api.toEasternInput(new Date(now()+7*86400000).toISOString());
      title.textContent=edit ? 'Edit deal' : 'Add a deal';
      save.textContent='Save Clearance Deal';
      priceConfirmed.checked=false;
      form.hidden=false;
      showPrice();
      say(edit ? 'Editing the saved deal. Confirm the BrickLink price again before saving.' : 'Exact listing selected. Check the regular price, sale price, and end time.');
      category.focus();
    }
    findForm.addEventListener('submit',async e=>{
      e.preventDefault();
      const query=search.value.trim();
      if (!query || pending) return;
      const revision=++searchVersion;
      clearSelection(); matches.replaceChildren();matches.hidden=true;
      say('Looking up '+query+'…');
      find.disabled=true;
      try {
        const results=await api.lookup(query);
        if (disposed || revision!==searchVersion) return;
        if (!Array.isArray(results) || !results.length) { say('No matching listings. Try the exact BrickLink number or a lot ID.',true);return; }
        if (results.length===1) { choose(results[0]);return; }
        matches.hidden=false;
        matches.append(create('p','pps-small','Choose the exact listing. Prices and conditions may differ.'));
        const choices=create('div','pps-choices');
        for (const item of results) {
          const b=create('button','pps-button pps-choice');
          b.type='button';
          b.append(create('strong','',item.name),create('span','pps-small',
            '#'+item.no+' · '+(item.condition||'Condition not listed')+' · '+dollars(item.regularCents)+' · Lot '+item.id+
            (item.qty!=null&&Number.isFinite(Number(item.qty))?' · Qty '+item.qty:'')));
          b.addEventListener('click',()=>choose(item));
          choices.append(b);
        }
        matches.append(choices);
        say(results.length+' listings match this number.');
        choices.querySelector('button')?.focus();
      } catch (err) { if (revision===searchVersion) say(err?.message||'Couldn’t look up this item. Try again.',true); }
      finally { if (revision===searchVersion) find.disabled=false; }
    });
    search.addEventListener('input',()=> {
      if(pending) return;
      if(find.disabled) {searchVersion++;find.disabled=false;}
      if(selected) clearSelection();
      matches.hidden=true; matches.replaceChildren(); say('');
    });
    function updatePrice(){ priceConfirmed.checked=false; showPrice(); }
    off.addEventListener('input',updatePrice);price.addEventListener('input',updatePrice);
    get('cancel').addEventListener('click',()=>{ if (pending) return; clearSelection();say('Edit canceled.');search.focus(); });
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      if (!selected || pending) return;
      if(!priceConfirmed.checked){say('Confirm that the exact BrickLink lot shows this deal price before saving.',true);priceConfirmed.focus();return;}
      const cents=Math.round(Number(price.value)*100), pct=Number(off.value);
      if (!price.value || !Number.isSafeInteger(cents) || cents<1 || !Number.isInteger(pct)||pct<1||pct>99) { say('Enter a regular price above zero and a whole discount from 1% to 99%.',true);return; }
      if (!Object.hasOwn(categoryLabels,category.value)) {say('Select a valid category.',true);return;}
      if (!allowedURL(selected.bricklinkUrl)) {say('This listing is missing its exact BrickLink link.',true);return;}
      if (api.saleCents(cents,pct)>=cents || api.saleCents(cents,pct)<1) {say('Choose a discount that produces a sale price at least one cent below the regular price, but above zero.',true);return;}
      let endIso;
      try {endIso=api.fromEasternInput(ends.value);}
      catch (err) {say(err?.message||'Enter a valid New York end date and time.',true);return;}
      if (!Number.isFinite(Date.parse(endIso)) || Date.parse(endIso)<=now()) {say('The deal must end in the future.',true);return;}
      if (activeCount()>=30&&!rows.some(row=>String(row.id)===String(selected.id)&&phase(row)==='active')) {say('There are already 30 active deals. Let one end or remove one before adding another.',true);return;}
      pending=true; save.disabled=true;
      say('Checking the exact BrickLink price and saving the deal…');
      try {
        const result=await api.save({...selected,category:category.value,regularCents:cents,discountPct:pct,endsAt:endIso,confirmBricklinkPrice:true});
        if (disposed) return;
        clearSelection();
        await refresh();
        say('Clearance deal saved at '+dollars(api.saleCents(cents,pct))+'. No change was made on BrickLink.');
        if (result?.id) search.value=result.no||search.value;
        search.focus();
      }catch(err){priceConfirmed.checked=false;say(err?.message||'Couldn’t save. Your edits are still here.',true);}
      finally { pending=false; save.disabled=false; }
    });
    function render(force=false) {
      const t=now();
      const shown=rows.filter(d=>phase(d,t)!=='hidden').sort((a,b)=>{
        const order=Number(phase(a,t)!=='active')-Number(phase(b,t)!=='active');
        return order||Date.parse(a.endsAt)-Date.parse(b.endsAt);
      });
      const used=activeCount(t);
      const next=JSON.stringify([used,confirmId,shown.map(d=>[d.id,phase(d,t),d.endsAt,d.category,d.regularCents,d.discountPct,d.name,d.bricklinkUrl])]);
      const countLabel=used+' / 30 active';
      if (count.textContent!==countLabel) count.textContent=countLabel;
      if (next===signature&&!force) return;
      signature=next;
      list.replaceChildren();
      if (!shown.length) {list.append(create('p','pps-empty','No deals to manage yet. Find an item above to start.'));return;}
      for (const d of shown) {
        const item=create('article','pps-row'), info=create('div','pps-row-info'), actions=create('div','pps-actions');
        const state=phase(d,t), chip=create('span','pps-chip'+(state==='over'?' is-over':''),state==='over'?'OVER':'ACTIVE');
        const name=create('strong','pps-row-title',d.name);
        info.append(chip,name,create('p','pps-small',(categoryLabels[d.category]||'Other')+' · #'+d.no+' · '+ d.discountPct+'% off · '+dollars(api.saleCents(d.regularCents,d.discountPct))));
        if(Number.isFinite(Date.parse(d.endsAt))) info.append(create('p','pps-small',(state==='over'?'Ended ':'Ends ')+eastern.format(Date.parse(d.endsAt))));
        const edit=create('button','pps-button','Edit');
        edit.type='button'; edit.setAttribute('aria-label','Edit '+d.name);
        edit.addEventListener('click',()=>{choose(d,true);});
        if (state !== 'over') actions.append(edit);
        if (String(confirmId)===String(d.id)) {
          const never=create('button','pps-button','Keep deal'), remove=create('button','pps-button pps-danger','Confirm remove');
          never.type=remove.type='button';
          never.addEventListener('click',()=>{confirmId=null;render();});remove.addEventListener('click',async()=>{
            if(pending)return;
            pending=true;remove.disabled=true;never.disabled=true;
            try {await api.remove(d.id);if(selected&&String(selected.id)===String(d.id))clearSelection();confirmId=null;await refresh();say('Deal removed from Clearance. BrickLink was not changed.');}
            catch(err){say(err?.message||'Couldn’t remove the deal. Try again.',true);remove.disabled=false;never.disabled=false;}
            finally{pending=false;}
          });
          actions.append(never,remove);
        } else {
          const remove=create('button','pps-button','Remove');
          remove.type='button';remove.setAttribute('aria-label','Remove '+d.name);
          remove.addEventListener('click',()=>{if(pending)return;confirmId=d.id;render();list.querySelector('.pps-danger')?.focus();});
          actions.append(remove);
        }
        if (state==='over') { const a=itemLink(d.bricklinkUrl);if(a)info.append(a);info.append(create('p','pps-small','Restore the regular price on BrickLink if you haven’t already.')); }
        item.append(info,actions);
        list.append(item);
      }
    }
    async function refresh() {
      const version=++listVersion;
      try {
        const listing=await api.list();
        if(disposed||version!==listVersion)return;
        if(!Array.isArray(listing))throw new Error('Unexpected deal list.');
        rows=listing;
        listError.textContent='';
        render();
      }catch(err){
        if(disposed||version!==listVersion)return;
        listError.textContent='Couldn’t load the deal list. Refresh the Staff page to try again.';
      }
    }
    // A private scheduling link can prefill exactly one deal in Staff. It cannot
    // confirm the BrickLink price or save/publish anything.
    async function loadDraftLink() {
      const q=new URLSearchParams(location.hash.slice(1));
      if (!q.has('draft')) return;
      const keys=['draft','id','regularCents','discountPct','category','endsAt'];
      if (q.get('draft')!=='1' || keys.some(k=>q.getAll(k).length!==1) ||
        Array.from(q.keys()).some(k=>!keys.includes(k))) {
        say('This draft link is incomplete. Find an exact BrickLink listing to fill in the deal manually.',true);
        return;
      }
      const id=q.get('id'), rawPrice=q.get('regularCents'), rawPct=q.get('discountPct'),
        draftCategory=q.get('category'), rawEnd=q.get('endsAt');
      const cents=Number(rawPrice), pct=Number(rawPct), endMs=Date.parse(rawEnd);
      if (!/^\d{1,16}$/.test(id) || !/^[1-9]\d*$/.test(rawPrice) || !Number.isSafeInteger(cents) ||
        !/^[1-9]\d?$/.test(rawPct) || !Object.hasOwn(categoryLabels,draftCategory) ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d:00(?:\.000)?Z$/.test(rawEnd) || !Number.isFinite(endMs) ||
        new Date(endMs).toISOString() !== rawEnd.replace(/:00Z$/,':00.000Z') ||
        api.saleCents(cents,pct)<1 || api.saleCents(cents,pct)>=cents) {
        say('This draft link has an invalid deal detail. Find the listing and enter the details manually.',true);
        return;
      }
      if (endMs<=now()) {say('This draft deal has already ended. Look up the lot and choose a new end time.',true);return;}
      search.value=id;
      const revision=++searchVersion;
      find.disabled=true;
      say('Checking exact BrickLink lot '+id+'…');
      try {
        const results=await api.lookup(id);
        if (disposed || revision!==searchVersion) return;
        const exact=Array.isArray(results)?results.filter(item=>String(item.id)===id):[];
        if (exact.length!==1 || !allowedURL(exact[0].bricklinkUrl)) {
          say('The exact BrickLink lot could not be verified. Nothing was loaded or saved.',true);
          return;
        }
        const localEnd=api.toEasternInput(new Date(endMs).toISOString());
        if (!localEnd || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(localEnd)) {
          say('The draft end time couldn’t be loaded. Enter it manually in New York time.',true);
          return;
        }
        // Fall-back hours can represent two UTC instants. Never silently move a
        // scheduled expiry when the existing date picker cannot unambiguously represent it.
        try {
          if (Date.parse(api.fromEasternInput(localEnd))!==endMs) throw Error('Ambiguous local time');
        } catch (_) {
          say('The draft end time couldn’t be loaded. Enter an unambiguous New York end time.',true);
          return;
        }
        choose(exact[0]);
        category.value=draftCategory;
        price.value=(cents/100).toFixed(2);
        off.value=String(pct);
        ends.value=localEnd;
        priceConfirmed.checked=false;
        showPrice();
        say('Draft loaded, not saved. Match the sale price on BrickLink, then check the confirmation and save.');
      } catch (err) {
        if (!disposed && revision===searchVersion) say(err?.message||'Couldn’t check the draft’s exact BrickLink lot. Nothing was saved.',true);
      } finally {
        if (revision===searchVersion) find.disabled=false;
      }
    }
    const unsubscribe=typeof api.subscribe==='function'?api.subscribe(refresh):null;
    const interval=setInterval(()=>render(),1000);
    refresh();
    loadDraftLink();
    return () => {disposed=true;clearInterval(interval);if(typeof unsubscribe==='function')unsubscribe();};
  }
  window.PPClearanceStaff={mount};
})();
