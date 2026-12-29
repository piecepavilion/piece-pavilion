(function (global) {
  'use strict';
  const postPath = /^\/blog\/([a-z0-9]+(?:-[a-z0-9]+)*)\/$/;
  // The published index may append a version query after a cover is updated.
  const thumbPath = /^\/(?:thumb|images|img|assets)\/[A-Za-z0-9_./-]+\.(?:png|jpe?g|webp|gif|avif)(?:\?v=[A-Za-z0-9_-]+)?$/i;
  const make=(tag,cls,value)=>{
    const el=document.createElement(tag);
    if(cls) el.className=cls;
    if(value) el.textContent=value;
    return el;
  };
  async function blogs() {
    const res=await fetch('/blog/',{cache:'no-cache',credentials:'omit'});
    if(!res.ok) throw new Error('Published blogs could not be loaded.');
    const doc=new DOMParser().parseFromString(await res.text(),'text/html');
    const items=new Map();
    for(const card of doc.querySelectorAll('a.blog-card')){
      const href=card.getAttribute('href') || '';
      const match=href.match(postPath), title=card.querySelector('h2')?.textContent.trim();
      if(!match || !title || items.has(match[1])) continue;
      const rawImage=card.querySelector('img')?.getAttribute('src')||'';
      const image=thumbPath.test(rawImage) && !rawImage.split('?')[0].split('/').includes('..') ? rawImage : '';
      const publishedDate=card.getAttribute('data-published-date')||'';
      items.set(match[1],{id:match[1],href,title,image,publishedDate,summary:card.querySelector('.blog-card-body p')?.textContent.trim()||''});
    }
    if(!items.size) throw new Error('No published blog posts are available.');
    return [...items.values()];
  }
  const easternDay=value=>new Date(value).toLocaleDateString('sv-SE',{timeZone:'America/New_York'});
  function validDay(day){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day||''))return false;
    const d=new Date(day+'T12:00:00Z');
    return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===day;
  }
  // Staff's selected blog stays in place until a newer, publicly listed
  // article is published. Custom text/covers belong only to the saved story.
  // Hidden and release selections are handled separately and never overridden.
  function chooseFeaturedBlog(feature,posts,latest,now=new Date()){
    const selected=posts.find(post=>post.id===feature?.id)||null;
    const manual={post:selected,automatic:false};
    const savedAt=Date.parse(feature?.updatedAt||'');
    if(feature?.kind!=='blog'||!Number.isFinite(savedAt))return manual;
    const today=easternDay(now);
    const published=posts.filter(post=>validDay(post.publishedDate)&&post.publishedDate<=today)
      .sort((a,b)=>b.publishedDate.localeCompare(a.publishedDate));
    const first=published[0];
    if(!first)return manual;
    const marked=published.find(post=>post.id===latest?.slug);
    const markedAt=Date.parse(latest?.published||'');
    // The exact timestamp in latest.json resolves multiple publishes on the
    // same day. The index is still authoritative: an unlisted slug is ignored.
    const useMarker=marked&&marked.publishedDate===first.publishedDate&&
      Number.isFinite(markedAt)&&markedAt<=now.getTime()&&easternDay(markedAt)===marked.publishedDate;
    const newest=useMarker?marked:first;
    if(newest.id===feature.id)return manual;
    const newer=useMarker?markedAt>savedAt:newest.publishedDate>easternDay(savedAt);
    return newer?{post:newest,automatic:true}:manual;
  }
  async function featuredBlog(feature,posts){
    let latest=null;
    try{
      const res=await fetch('/blog/latest.json',{cache:'no-store',credentials:'omit'});
      if(res.ok)latest=await res.json();
    }catch{}
    return chooseFeaturedBlog(feature,posts,latest);
  }
  // Wire format keeps the existing feature API and its revision checks unchanged.
  const releaseSetId=/^pp-release-set-([0-9]{3,8})$/;
  function releaseNumber(state) { return state?.kind==='blog' ? releaseSetId.exec(state.id||'')?.[1] || '' : ''; }
  const roundupId=/^pp-release-roundup-([0-9]{3,8}(?:-[0-9]{3,8}){0,2})$/;
  function roundupNumbers(state){
    const parts=state?.kind==='blog'?roundupId.exec(state.id||'')?.[1]?.split('-')||[]:[];
    return new Set(parts).size===parts.length?parts:[];
  }
  function roundupKey(ids){
    if(!ids.length||ids.length>3||new Set(ids).size!==ids.length||ids.some(id=>!/^\d{3,8}$/.test(id)))return '';
    return 'pp-release-roundup-'+ids.join('-');
  }
  function renderReleaseRoundup(root,items,summary){
    renderBlog(root,{title:'New Releases',href:'/blog/coming-soon/',summary:summary||'A closer look at upcoming LEGO sets.'});
    root.querySelector('.pp-magazine-masthead b').textContent='NEW RELEASES';
    root.querySelector('.pp-magazine-kicker').textContent='UPCOMING LEGO SETS';
    root.querySelector('.pp-feature-link').textContent='See all new releases →';
    const lead=root.querySelector('.pp-magazine-lead'), gallery=make('div','pp-new-releases-gallery');
    gallery.setAttribute('aria-label','Featured LEGO sets');
    gallery.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,112px),1fr));gap:.55rem;min-width:0';
    for(const item of items){
      const link=make('a','pp-new-releases-item');
      const img=make('img');
      link.href=item.href;link.style.cssText='display:grid;align-content:start;gap:.25rem;color:inherit;text-align:center;text-decoration:none;background:#fff;border:1px solid #e4d8cd;border-radius:8px;padding:.35rem;min-width:0';
      img.src=item.image;img.alt=item.title;img.loading='lazy';img.style.cssText='width:100%;aspect-ratio:4/3;object-fit:contain';
      img.addEventListener('error',()=>img.remove(),{once:true});link.append(img,make('span','',item.title));gallery.append(link);
    }
    lead.classList.add('has-image');
    lead.append(gallery);
  }
  async function releaseSets(upcomingOnly=true){
    const res=await fetch('/api/blog-hearts/releases',{cache:'no-store',credentials:'omit'});
    if(!res.ok)throw new Error('New Releases could not be loaded.');
    const data=await res.json();
    if(!Array.isArray(data?.items))throw new Error('New Releases could not be loaded.');
    const now=new Date().toLocaleDateString('sv-SE',{timeZone:'America/New_York'});
    const safeUrl=(v,image)=>{
      try{
        const u=new URL(v);
        if(u.protocol!=='https:'||u.port||u.username||u.password)return '';
        if(image && u.hostname==='www.lego.com' && u.pathname.startsWith('/cdn/cs/'))return u.href;
        if(image && u.hostname==='assets.lego.com')return u.href;
        if(!image && u.hostname==='www.lego.com' && u.pathname.startsWith('/en-us/product/'))return u.href;
      }catch{}
      return '';
    };
    const entries=new Map();
    for(const i of data.items){
      if(i?.kind==='gwp'||typeof i?.number!=='string'||!/^\d{3,8}$/.test(i.number)||typeof i.title!=='string'||
         !i.title.trim()||typeof i.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(i.date)||(upcomingOnly&&i.date<now))continue;
      const image=safeUrl(i.image,true), href=safeUrl(i.official,false);
      if(!image||!href)continue;
      const summary='LEGO set #'+i.number+' · U.S. release '+new Date(i.date+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
      entries.set(i.number,{id:'pp-release-set-'+i.number,number:i.number,title:i.title.trim().slice(0,240),date:i.date,image,href,summary});
    }
    return [...entries.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title));
  }
  function renderRelease(root,item) {
    renderBlog(root,item);
    root.querySelector('.pp-magazine-masthead b').textContent='NEW RELEASES';
    root.querySelector('.pp-magazine-kicker').textContent='FEATURED LEGO SET';
    root.querySelector('.pp-feature-link').textContent='View set on LEGO.com →';
    const image=root.querySelector('.pp-magazine-photo img');
    if(image){image.alt=item.title;image.style.objectFit='contain';}
  }
  function renderBlog(root,post) {
    const story=make('article','pp-magazine');
    const top=make('div','pp-magazine-masthead','PIECE PAVILION');
    top.append(make('b','', 'BLOG'));
    const lead=make('div','pp-magazine-lead'+(post.image?' has-image':''));
    const heading=make('header','pp-magazine-heading');
    heading.append(make('div','pp-magazine-kicker','FEATURED STORY'));
    const title=make('h2'), link=make('a','',post.title);
    link.href=post.href;title.append(link);heading.append(title);
    if(post.summary) heading.append(make('p','pp-magazine-dek',post.summary));
    const action=make('a','pp-feature-link','Read the blog →');action.href=post.href;
    heading.append(action);lead.append(heading);
    if(post.image){
      const wrap=make('figure','pp-magazine-photo');
      const img=make('img');img.src=post.image;img.alt='';img.loading='lazy';
      img.addEventListener('error',()=>{wrap.remove();lead.classList.remove('has-image');},{once:true});
      wrap.append(img);lead.append(wrap);
    }
    story.append(top,lead);root.replaceChildren(story);root.hidden=false;
  }
  function caption(root,value) {
    if(typeof value==='string' && value.trim() && !root.hidden) root.append(make('p','pp-feature-caption',value.trim()));
  }
  const cardFields={
    mastLeft:['Top left label',90],mastRight:['Top right label',90],kicker:['Small label above headline',90],
    headline:['Headline',240],summary:['Description under headline',300],linkText:['Read link wording',100],
    byline:['Byline',180],date:['Date label',60],coverCaption:['Cover caption',300],coverAlt:['Cover description for screen readers',300]
  };
  function cardElements(root,kind,ensure) {
    const mast=root.querySelector('.pp-magazine-masthead'),head=root.querySelector('.pp-magazine-heading');
    if(!mast || !head) return {};
    if((kind==='blog'||kind==='new-set'||kind==='new-releases') && !mast.querySelector('span')){
      const label=make('span','',mast.firstChild?.nodeValue || '');
      if(mast.firstChild?.nodeType===3) mast.firstChild.replaceWith(label); else mast.prepend(label);
    }
    const heading=head.querySelector('h2');
    const get=(selector,tag,cls,value,parent,after)=>{
      let el=parent.querySelector(selector);
      if(!el && ensure){el=make(tag,cls,value);if(after)after.after(el);else parent.append(el);}
      return el;
    };
    let link=head.querySelector('.pp-feature-link');
    if(!link && ensure){
      link=make('a','pp-feature-link','Read the article →');
      const href=heading.querySelector('a')?.getAttribute('href');
      if(href) link.href=href;
      head.append(link);
    }
    const meta=head.querySelector('.pp-magazine-meta');
    return {
      mastLeft:mast.firstElementChild, mastRight:mast.lastElementChild,
      kicker:head.querySelector('.pp-magazine-kicker'),
      headline:heading.querySelector('a')||heading,
      summary:get('.pp-magazine-dek','p','pp-magazine-dek','',head,heading),
      linkText:link,
      ...(meta?{byline:get('span','span','','',meta),date:get('time','time','','',meta)}:{})
    };
  }
  function applyCover(root,card) {
    const lead=root.querySelector('.pp-magazine-lead');
    if(!lead) return;
    let figure=lead.querySelector('figure'), img=figure?.querySelector('img');
    if(card.coverImage==='none'){figure?.remove();lead.classList.remove('has-image');return;}
    if(/^\/magazine\/img\/[a-f0-9-]{36}$/.test(card.coverImage||'')){
      if(!figure){figure=make('figure','pp-magazine-photo');lead.append(figure);}
      if(!img){img=make('img');figure.prepend(img);}
      img.src=card.coverImage;img.loading='lazy';img.alt='';
      img.addEventListener('error',()=>{if(img.isConnected && img.getAttribute('src')===card.coverImage){figure.remove();lead.classList.remove('has-image');}},{once:true});
      lead.classList.add('has-image');
    }
    if(!img) return;
    if(typeof card.coverAlt==='string') img.alt=card.coverAlt;
    if(typeof card.coverCaption==='string'){
      let cap=figure.querySelector('figcaption');
      if(!card.coverCaption){cap?.remove();return;}
      if(!cap){cap=make('figcaption');figure.append(cap);}
      cap.textContent=card.coverCaption;
    }
  }
  function applyCard(root,kind,card) {
    if(!card || !Object.keys(card).length) return;
    const slots=cardElements(root,kind,Object.hasOwn(card,'linkText')||Object.hasOwn(card,'byline')||Object.hasOwn(card,'date'));
    for(const [key,el] of Object.entries(slots)){
      if(el && Object.hasOwn(card,key) && typeof card[key]==='string'){
        el.textContent=card[key];
        if(key==='headline' && !card[key]) el.closest('h2').hidden=true;
        else if(!card[key]) el.hidden=true;
      }
    }
    if(!Object.hasOwn(card,'linkText') && kind==='newsroom' && slots.linkText)slots.linkText.remove();
    applyCover(root,card);
  }
  global.PPFeatured={blogs,chooseFeaturedBlog,featuredBlog,renderBlog,caption,cardFields,cardElements,applyCard,applyCover,releaseNumber,releaseSets,renderRelease,roundupNumbers,roundupKey,renderReleaseRoundup};
})(window);
