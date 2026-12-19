(() => {
  'use strict';
  const by = id => document.getElementById(id);
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  const money = new Intl.NumberFormat('en-US', {style:'currency',currency:'USD'});
  const localDate = new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'});
  const previewLabels = {
    clearance:'Clearance card', release:'Coming Soon card', note:'Scanner note'
  };
  const sections = new Set(['Minifigures','Parts','Keychains','Sets','Other']);
  const imgHosts = new Set(['img.bricklink.com','www.lego.com','lego.com','piecepavilion.com','www.piecepavilion.com']);
  function https(raw) {
    if (!raw) return null;
    try {
      const url = new URL(raw, location.origin);
      if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
      return url;
    } catch { return null; }
  }
  function photo(raw) {
    const url = https(raw);
    if (!url || !imgHosts.has(url.hostname)) return null;
    if (/^(?:www\.)?piecepavilion\.com$/.test(url.hostname) &&
        (!/\.(?:png|jpe?g|webp|gif|avif)$/i.test(url.pathname) || /^\/employees(?:\/|$)/i.test(url.pathname))) return null;
    if (url.hostname === 'img.bricklink.com' && !/^\/ItemImage\//.test(url.pathname)) return null;
    if (/^(?:www\.)?lego\.com$/.test(url.hostname) && !/^\/cdn\/cs\/set\/assets\//.test(url.pathname)) return null;
    return url;
  }
  function target(kind, raw) {
    if (!raw) return {note:kind === 'clearance' ? 'Missing exact BrickLink listing link.' : 'Missing official LEGO product link.'};
    const url = https(raw);
    if (!url) return {note:'This link is not a valid HTTPS destination.'};
    if (kind === 'clearance') {
      if (url.hostname !== 'store.bricklink.com' || !/^\/PiecePavilion\/?$/i.test(url.pathname)) return {note:'Use the exact listing from the Piece Pavilion BrickLink store.'};
      const ids = url.searchParams.getAll('itemID');
      if (!/^\d+$/.test(ids[0] || '') || ids.length !== 1) return {note:'This link opens the general BrickLink store, not this exact listing.'};
      return {url:new URL('https://store.bricklink.com/PiecePavilion?itemID='+ids[0])};
    }
    if (!['www.lego.com','lego.com'].includes(url.hostname) || !/^\/en-us\/product\/[a-z0-9-]+\/?$/i.test(url.pathname)) {
      return {note:'Use the official LEGO U.S. product link, not a homepage or general store link.'};
    }
    return {url:new URL(url.pathname,'https://www.lego.com')};
  }
  function endTime(raw) {
    if (!raw) return 'End time not set';
    const formatted = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(raw);
    if (!formatted) return 'End time not set';
    const date = new Date(formatted[1]+'T00:00:00Z');
    const hh = Number(formatted[2]);
    if (!Number.isFinite(+date) || hh>23 || Number(formatted[3])>59) return 'End time not set';
    return 'Ends '+localDate.format(date)+' at '+(hh%12||12)+':'+formatted[3]+(hh<12?' AM':' PM')+' ET';
  }
  function markup(kind, read) {
    const wrap = el('details','pps-shopper');
    wrap.append(el('summary','','Preview as a Shopper'));
    const intro = el('p','pps-shopper-intro','Private preview of unsaved edits. Nothing is saved or published here.');
    const sizes = el('div','pps-shopper-sizes');
    sizes.setAttribute('role','group');
    sizes.setAttribute('aria-label','Preview screen size');
    const viewport = el('div','pps-shopper-viewport');
    viewport.setAttribute('role','region');
    viewport.setAttribute('aria-label','Scrollable shopper preview');
    viewport.tabIndex=0;
    const canvas = el('div','pps-shopper-canvas');
    const output = el('div','pps-shopper-checks');
    const phone = el('button','','Phone');
    const desktop = el('button','','Desktop');
    let size = 'phone';
    let loadURL = '';
    let verified = '';
    let photoFailed = '';
    function chooseSize(next) {
      size=next;
      canvas.dataset.size=size;
      viewport.scrollLeft=0;
      phone.setAttribute('aria-pressed',String(size==='phone'));
      desktop.setAttribute('aria-pressed',String(size==='desktop'));
    }
    for(const [button,next] of [[phone,'phone'],[desktop,'desktop']]) {
      button.type='button';
      button.addEventListener('click',() => chooseSize(next));
      sizes.append(button);
    }
    const side = el('span','pps-shopper-size-hint','Swipe or scroll sideways to see the wider preview.');
    sizes.append(side);
    viewport.append(canvas);
    wrap.append(intro,sizes,viewport,output);
    chooseSize(size);
    function draw() {
      if (!wrap.open) return;
      const data=read();
      canvas.dataset.kind=kind;
      const article=el('article','pps-shopper-card');
      const top=el('p','pps-shopper-card-label',previewLabels[kind]);
      canvas.replaceChildren(top,article);
      output.replaceChildren(el('strong','','Before you publish'));
      const warnings=[];
      if (kind==='note') {
        article.classList.add('pps-shopper-note');
        article.append(el('strong','','Scanner Notes'),el('p','pps-shopper-note-text',data.note||'No public note will be shown.'));
        output.append(el('p','',data.note ? 'Plain text only. No photo or shop link is needed.' : 'Publishing an empty note removes it from the scanner.'));
        return;
      }
      const pic=photo(data.image);
      const picURL=pic?.href||'';
      if (!pic) warnings.push(data.image ? 'Photo link is not supported in this preview.' : 'Missing photo: shoppers may see a placeholder.');
      if (!data.name) warnings.push(kind==='release'?'Set name is blank.':'Choose a listing to preview.');
      const link=target(kind,data.link);
      if (link.note) warnings.push(link.note);
      if (kind==='clearance') {
        article.classList.add('pps-shopper-deal');
        const exact=endTime(data.end);
        let remaining=null;
        try {
          const end=window.PPClearanceCore?.fromEasternInput(data.end);
          const ms=new Date(end).getTime();
          if (Number.isFinite(ms)) remaining=Math.ceil((ms-Date.now())/60000);
        } catch { warnings.push('Check the end time. This Eastern time is not valid.'); }
        let clock=exact;
        if(remaining!==null) {
          const mins=Math.max(0,remaining), days=Math.floor(mins/1440), hrs=Math.floor(mins%1440/60);
          clock=remaining<=0?'Over · Deal ended':'Time left · '+(days?days+'d ':'')+hrs+'h '+(mins%60)+'m';
        }
        const display=el('p','pps-shopper-clock',clock);
        display.title=exact;
        article.append(display);
      }
      const media=el('div','pps-shopper-media');
      const frame=el('div','pps-shopper-photo');
      const fallback=el('span','pps-shopper-fallback',data.number||'Photo placeholder');
      frame.append(fallback);
      if (picURL && loadURL===picURL) {
        const img=el('img');
        img.alt=''; img.referrerPolicy='no-referrer';
        img.addEventListener('error',() => {
          if (!img.isConnected || loadURL!==picURL) return;
          img.remove(); photoFailed=picURL;
          if (verified===picURL) verified='';
          feedback.textContent='Photo did not load. Check the image link.';
        },{once:true});
        img.addEventListener('load',() => {
          if (!img.isConnected || loadURL!==picURL) return;
          fallback.hidden=true; verified=picURL; photoFailed='';
          feedback.textContent='Photo loaded.';
        },{once:true});
        img.src=picURL;
        frame.append(img);
      }
      media.append(frame);
      if (kind==='clearance' && /^\d{1,2}$/.test(data.percent) && Number(data.percent)>0) {
        media.append(el('span','pps-shopper-badge',data.percent+'% OFF'));
      }
      article.append(media);
      const body=el('div','pps-shopper-card-body');
      const category=kind==='clearance' ? (sections.has(data.category)?data.category:'Other') : data.category;
      body.append(el('p','pps-shopper-meta',[category,data.number?'#'+data.number:''].filter(Boolean).join(' · ')),
        el('h3','',data.name||'Item name'));
      if(kind==='release') {
        const date=new Date((data.date||'invalid')+'T00:00:00Z');
        body.append(el('p','',Number.isFinite(+date)?localDate.format(date):'Release date TBA'));
      }
      if(data.price) body.append(el('strong','pps-shopper-price',data.price));
      if(kind==='clearance' && data.regular) body.append(el('del','pps-shopper-regular',data.regular));
      body.append(el('span','pps-shopper-chip',kind==='clearance'?'Shop on BrickLink':'Official LEGO listing'));
      article.append(body);
      const list=el('ul');
      for(const warning of warnings) list.append(el('li','',warning));
      if (warnings.length) output.append(list);
      const feedback=el('p','pps-shopper-feedback',picURL&&verified===picURL?'Photo loaded.':picURL&&photoFailed===picURL?'Photo did not load. Check the image link.':picURL?'Photo URL is present. Click Load photo to check it.':'No photo was loaded.');
      feedback.setAttribute('role','status'); output.append(feedback);
      const actions=el('div','pps-shopper-check-actions');
      if(picURL && loadURL!==picURL) {
        const load=el('button','','Load photo');
        load.type='button';
        load.addEventListener('click',() => { loadURL=picURL; draw(); });
        actions.append(load);
      }
      if(link.url) {
        const open=el('a','','Open destination ↗');
        open.href=link.url.href; open.target='_blank'; open.rel='noopener noreferrer';
        actions.append(open);
      }
      if(actions.childElementCount) output.append(actions);
    }
    wrap.addEventListener('toggle',draw);
    return {wrap,draw};
  }
  function install(kind, form, read, trigger = null) {
    if (!form || form.querySelector('.pps-shopper')) return;
    const {wrap,draw}=markup(kind,read);
    const submit=form.querySelector('[type="submit"]');
    if (submit && submit.parentElement===form) form.insertBefore(wrap,submit);
    else if(submit && submit.parentElement?.parentElement===form) form.insertBefore(wrap,submit.parentElement);
    else form.append(wrap);
    form.addEventListener('input',draw);
    form.addEventListener('change',draw);
    if(trigger) trigger.addEventListener('change',() => queueMicrotask(draw));
    if(kind==='clearance') {
      const picked=by('pps-picked');
      if(picked) new MutationObserver(() => queueMicrotask(draw)).observe(picked,{childList:true});
    }
  }
  function boot() {
    const note = by('scannerNoteForm'), releases=by('set-details'), clearance=by('pp-clearance-staff');
    if(note) install('note',note,() => ({note:by('scannerNoteText')?.value.trim()||''}));
    if(releases) {
      const form=by('form');
      const value=k=>form?.elements.namedItem(k)?.value.trim()||'';
      install('release',form,() => ({
        name:value('title'),number:value('number'),date:value('date'),category:value('theme'),
        image:value('image'),link:value('official'),
        price:value('price')&&Number.isFinite(Number(value('price')))?money.format(Number(value('price'))):''
      }),by('picker'));
    }
    if(clearance) {
      let observer;
      const attach=() => {
        const form=by('pps-form');
        if (!form) return;
        install('clearance',form,() => {
          const picked=by('pps-picked');
          const val=id=>by(id)?.value||'';
          const line=picked?.querySelector('.pps-small')?.textContent||'';
          const actualCategory=by('pps-category')?.selectedOptions[0]?.textContent||'';
          const priceByFields=Number(val('pps-price'));
          return {
            name:picked?.querySelector('strong')?.textContent||'',
            number:line.replace(/^#/,'').split(' · ')[0],
            category:actualCategory,
            image:picked?.querySelector('img')?.getAttribute('src')||'',
            link:picked?.querySelector('a')?.getAttribute('href')||'',
            percent:val('pps-off'),end:val('pps-end'),
            regular:priceByFields>0?money.format(priceByFields):'',
            price:by('pps-deal-price')?.textContent.trim().replace(/^—$/,'')||''
          };
        });
        observer?.disconnect();
      };
      observer=new MutationObserver(attach);
      observer.observe(clearance,{childList:true,subtree:true});
      attach();
    }
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
})();
