/* Keep the homepage destinations, order and phone shortcuts in one place. */
(() => {
  const root = document.documentElement;
  const path = location.pathname.replace(/index\.html$/, '');
  if (root.dataset.ppPublicNavigation || /^\/(?:employees)(?:\/|$)/.test(path) || document.body.classList.contains('pp-embedded')) return;
  const home = path === '/';
  const store = ['https://store.bricklink.com/PiecePavilion?p=PiecePavilion#/shop','Shop on BrickLink'];
  const inventory = ['/parts/', 'Our Inventory'];
  const blog = ['/blog/', 'Blog'];
  const releases = ['/blog/coming-soon/', 'New Releases'];
  const basics = ['/start-here/', 'LEGO 101'];
  const scan = ['/minifigure-scan/', 'Minifigure Scan'];
  const directory = ['/links/', 'Piece Pavilion Directory'];
  const penny = ['/penny-brick-shop/', 'Penny Brick Shop'];
  const newest = ['/new-items/', 'Just Added'];
  const clearance = ['/clearance/', 'Clearance'];
  const routes = [store, inventory, blog, basics, scan];
  const quick = [store, inventory, basics];
  const shop = [
    store, clearance, penny, newest,
    ['/lego-minifigures/', 'LEGO Minifigures'],
    ['/lego-star-wars-minifigures/', 'Star Wars Minifigures'],
    ['/retired-lego-sets/', 'Retired Sets']
  ];
  const active = path.startsWith('/blog/coming-soon/') ? '/blog/coming-soon/' : path.startsWith('/blog/') ? '/blog/' :
    /^\/parts(?:\/|$)/.test(path) ? '/parts/' : path === '/clearance/' ? '/clearance/' : path === '/sell/' ? '/sell/' : path === '/new-items/' ? '/new-items/' : path === '/start-here/' ? '/start-here/' : path === '/minifigure-scan/' ? '/minifigure-scan/' : path === '/links/' ? '/links/' : path === penny[0] ? penny[0] : '';
  const el = (tag, cls, text) => { const n=document.createElement(tag); if(cls)n.className=cls;if(text)n.textContent=text;return n; };
  function link([href,label]) {
    const a=el('a','',label);a.setAttribute('href',home&&href.startsWith('/#')?href.slice(1):href);
    if(href===active)a.setAttribute('aria-current','page');
    if(href.startsWith('https://')){a.target='_blank';a.rel='noopener noreferrer';}
    return a;
  }
  function icon(kind) {
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
    svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','2');
    svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
    p.setAttribute('d',kind==='cart'?'M1 1h4l2.5 13h13L23 6H6m3 15h.01m11 0h.01':'M5 11h14v10H5zM8 11V7a4 4 0 1 1 8 0v4m-4 8v-2');
    svg.append(p); return svg;
  }
  function action(href,label,kind,cls) {
    const a=link([href,'']); a.className=cls;a.setAttribute('aria-label',label);a.title=label;a.append(icon(kind));return a;
  }
  function attachCartBadge(a) {
    const badge=a.querySelector('.cart-count')||el('span','cart-count');
    badge.setAttribute('aria-hidden','true');
    if(!badge.parentElement)a.append(badge);
    const update=()=>{
      let count=0;
      try {
        const items=JSON.parse(localStorage.getItem('pp-cart'));
        if(Array.isArray(items))count=items.reduce((sum,i)=>{
          const qty=Number(i?.qty);return Number.isSafeInteger(qty)&&qty>0?sum+qty:sum;
        },0);
      } catch {}
      badge.textContent=count>99?'99+':String(count);
      badge.style.display=count?'flex':'none';
      a.setAttribute('aria-label',count?'View cart ('+count+' '+(count===1?'item':'items')+')':'View cart');
    };
    update();
    window.addEventListener('pp:cart-changed',update);
    window.addEventListener('pageshow',update);
    window.addEventListener('storage',e=>{if(e.key==='pp-cart'||e.key===null)update();});
  }
  function shopLabel(control) {
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 32 20');svg.setAttribute('aria-hidden','true');
    svg.setAttribute('fill','currentColor');svg.setAttribute('width','20');svg.setAttribute('height','13');
    for(const [x,y,w,h] of [[0,4,32,16],[4,0,6,6],[13,0,6,6],[22,0,6,6]]){
      const rect=document.createElementNS(ns,'rect');
      for(const [key,val] of Object.entries({x,y,width:w,height:h,rx:1}))rect.setAttribute(key,String(val));
      svg.append(rect);
    }
    control.replaceChildren(svg,el('span','','Shop'));
  }
  function newDropdown() {
    const dd=el('details','ppn-shop'),summary=el('summary');
    shopLabel(summary);dd.append(summary);
    const list=el('div','ppn-shop-menu');
    for(const r of shop){list.append(link(r));}
    dd.append(list);return dd;
  }
  function blogGroup(anchor) {
    const group=el('div','ppn-blog'),dd=el('details','ppn-blog-more');
    const summary=el('summary','','▾');summary.setAttribute('aria-label','More Blog links');
    const list=el('div','ppn-shop-menu');list.append(link(releases));dd.append(summary,list);
    group.append(anchor,dd);return group;
  }
  function attachDisclosures(nav) {
    const dropdowns=[...nav.querySelectorAll('details.ppn-shop, details.ppn-blog-more')];
    for(const dd of dropdowns) {
      dd.addEventListener('toggle',()=>{if(dd.open)for(const other of dropdowns)if(other!==dd)other.open=false;});
      dd.addEventListener('click',e=>{if(e.target.closest('a[href]'))dd.open=false;});
    }
    document.addEventListener('click',e=>{for(const dd of dropdowns)if(!dd.contains(e.target))dd.open=false;});
    document.addEventListener('keydown',e=>{if(e.key==='Escape')for(const dd of dropdowns)if(dd.open){dd.open=false;dd.querySelector('summary').focus();}});
  }
  function buildLinks(dom,rows,list) {
    dom.replaceChildren(...rows.map(r=>{const a=link(r);if(!list)return a;const li=el('li');li.append(a);return li;}));
  }
  function buildDrawer(list) {
    const group=el('li','ppn-drawer-section'),heading=el('strong','ppn-drawer-heading','Shop');
    const children=el('ul','ppn-drawer-subitems');buildLinks(children,shop,true);group.append(heading,children);
    const inv=el('li');inv.append(link(inventory));
    const blogItem=el('li','ppn-drawer-section');blogItem.append(link(blog));
    const blogChildren=el('ul','ppn-drawer-subitems');buildLinks(blogChildren,[releases],true);blogItem.append(blogChildren);
    const learn=el('li');learn.append(link(basics));
    const scanner=el('li');scanner.append(link(scan));
    const more=el('li','ppn-drawer-directory');more.append(link(directory));
    list.replaceChildren(group,inv,blogItem,learn,scanner,more);
  }
  function primary(dom,dropdown,navRoutes=routes) {
    const links=navRoutes.slice(dropdown?1:0).map(r=>{
      const old=[...dom.querySelectorAll(':scope > a')].find(a=>a.getAttribute('href')===r[0] || (home&&r[0].startsWith('/#')&&a.getAttribute('href')===r[0].slice(1)));
      if(!old)return r[0]===blog[0]?blogGroup(link(r)):link(r);
      old.removeAttribute('aria-current');if(r[0]===active)old.setAttribute('aria-current','page');
      if(r[0]==='/blog/coming-soon/'&&old.querySelector('.nav-release-new')){
        old.replaceChildren(el('span','nav-release-new','New'),document.createTextNode(' Releases'));
        old.setAttribute('aria-label','New Releases');
      }else if(home&&r[0]===blog[0]&&old.id==='nav-blog'&&old.querySelector('.nav-blog-new')){
        // Preserve the word-level animation and its existing freshness state.
        old.setAttribute('aria-label','New Blog');
      }else{old.textContent=r[1];}
      return r[0]===blog[0]?blogGroup(old):old;
    });
    dom.setAttribute('aria-label','Main menu');dom.replaceChildren(...(dropdown?[dropdown]:[]),...links);attachDisclosures(dom);
  }
  function quickBar(header) {
    const nav=header.querySelector('.pp-quick-nav')||el('nav','pp-quick-nav');
    nav.setAttribute('aria-label','Quick links');
    buildLinks(nav,quick,false);
    if(!nav.parentElement)header.append(nav);
  }
  function addStyles(){
    const href='/public-navigation.css?v=20261231-simplified-nav';
    const existing=document.querySelector('link[data-pp-nav-css]');
    if(existing){
      if(existing.getAttribute('href')!==href)existing.setAttribute('href',href);
      return;
    }
    const css=el('link');css.rel='stylesheet';css.href=href;css.dataset.ppNavCss='';document.head.append(css);
  }
  // Route legacy Sell navigation/footer links to the dedicated page. Keep the home section for incoming bookmarks.
  document.querySelectorAll('a[href="/#sell"], a[href="#sell"]').forEach(a=>{
    if(/^sell(?:\s*\/\s*consign)?$/i.test(a.textContent.trim())) a.setAttribute('href','/sell/');
  });
  // Keep the directory and dedicated Sell page reachable from existing public footers.
  for(const footer of document.querySelectorAll('footer .footer-links, footer nav.footer-links')){
    if(!footer.querySelector('a[href="/sell/"]'))footer.append(link(['/sell/','Sell']));
    if(!footer.querySelector('a[href="/links/"]'))footer.append(link(directory));
  }
  const header=document.querySelector('#site-header');
  if(header && header.querySelector('.header-inner')) {
    root.dataset.ppPublicNavigation='shared';addStyles();
    header.classList.add('ppn-existing');
    const oldNewest=header.querySelector('.header-actions > [data-pp-new-items]');
    header.setAttribute('data-pp-nav-new-items','');
    const navRoutes=routes;
    const desktop=header.querySelector('.header-nav');
    if(desktop){primary(desktop,newDropdown(),navRoutes);oldNewest?.remove();}
    const list=document.querySelector('#sidebar .sidebar-links');
    if(list){buildDrawer(list);const drawer=document.querySelector('#sidebar');
      list.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(a?.target==='_blank'&&drawer.classList.contains('open'))drawer.querySelector('#sidebar-close')?.click();});
      const right=matchMedia('(min-width:1161px)');right.addEventListener?.('change',e=>{if(e.matches&&drawer.classList.contains('open'))drawer.querySelector('#sidebar-close')?.click();});
    }
    quickBar(header);
    const actions=header.querySelector('.header-actions');
    if(actions){
      const burger=actions.querySelector('#header-burger');
      if(!actions.querySelector('a[href="/cart/"]'))actions.insertBefore(action('/cart/','View cart','cart','header-cart'),actions.firstChild);
      attachCartBadge(actions.querySelector('a[href="/cart/"]'));
      if(!actions.querySelector('a[href="/employees/"]'))actions.insertBefore(action('/employees/','Staff','lock','header-staff-lock'),burger||null);
    }
    return;
  }
  const marker=document.querySelector('[data-pp-nav-mount]');
  if(!marker)return;
  root.dataset.ppPublicNavigation='standalone';addStyles();
  const bar=el('header','ppn-standalone'),inner=el('div','ppn-inner');
  bar.setAttribute('data-pp-nav-new-items','');
  const brand=link(['/','']);brand.className='ppn-brand';brand.setAttribute('aria-label','Piece Pavilion home');
  const logo=el('img');logo.src='/logo-white.png';logo.alt='';logo.width=42;logo.height=42;
  brand.append(logo,el('span','','Piece\u200bPavilion'));
  const navRoutes=routes;
  const nav=el('nav','ppn-main');primary(nav,newDropdown(),navRoutes);
  const actions=el('div','ppn-actions'),burger=el('button','ppn-burger','☰');
  burger.type='button';burger.setAttribute('aria-label','Open menu');burger.setAttribute('aria-controls','ppn-drawer');burger.setAttribute('aria-expanded','false');
  const visitShop=link([store[0],'Shop Now →']);
  visitShop.className='ppn-shop-now';visitShop.target='_blank';visitShop.rel='noopener noreferrer';
  const cartAction=action('/cart/','View cart','cart','ppn-action ppn-cart');
  attachCartBadge(cartAction);
  actions.append(cartAction,visitShop,action('/employees/','Staff','lock','ppn-action'),burger);
  inner.append(brand,nav,actions);bar.append(inner);quickBar(bar);
  const drawer=el('dialog','ppn-drawer');drawer.id='ppn-drawer';drawer.setAttribute('aria-labelledby','ppn-drawer-label');
  const title=el('strong','','Menu');title.id='ppn-drawer-label';
  const close=el('button','ppn-close','×');close.type='button';close.setAttribute('aria-label','Close menu');
  const drawerHead=el('div','ppn-drawer-head');drawerHead.append(title,close);
  const drawerNav=el('nav','','');drawerNav.setAttribute('aria-label','Site navigation');
  const list=el('ul');buildDrawer(list);drawerNav.append(list);drawer.append(drawerHead,drawerNav);
  if(typeof drawer.showModal!=='function') { burger.hidden=true;nav.classList.add('ppn-no-dialog'); }
  burger.addEventListener('click',()=>{drawer.showModal();burger.setAttribute('aria-expanded','true');close.focus();});
  close.addEventListener('click',()=>drawer.close());
  drawer.addEventListener('close',()=>{burger.setAttribute('aria-expanded','false');if(burger.getClientRects().length)burger.focus();});
  drawer.addEventListener('click',e=>{if(e.target===drawer||e.target.closest('a[href]'))drawer.close();});
  const wide=matchMedia('(min-width:1161px)');wide.addEventListener?.('change',e=>{if(e.matches&&drawer.open)drawer.close();});
  marker.replaceWith(bar,drawer);
  document.querySelectorAll('[data-pp-nav-fallback]').forEach(n=>n.hidden=true);
})();

/* Discreet return-to-top action on long public pages. */
(() => {
  const path = location.pathname.replace(/index\.html$/, '');
  if (!document.documentElement.dataset.ppPublicNavigation || /^\/(?:employees|cart|minifigure-scan)(?:\/|$)/.test(path) || document.body.classList.contains('pp-embedded') || document.querySelector('.pp-back-to-top')) return;
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'pp-back-to-top'; button.hidden = true;
  button.setAttribute('aria-label', 'Back to top'); button.title = 'Back to top';
  const arrow = document.createElement('span'); arrow.setAttribute('aria-hidden','true'); arrow.textContent = '↑';
  button.append(arrow, document.createTextNode(' Top'));
  document.body.append(button);
  const update = () => { button.hidden = window.scrollY < 600; };
  window.addEventListener('scroll', update, {passive:true});
  window.addEventListener('pageshow', update);
  button.addEventListener('click', () => {
    const target = document.querySelector('main h1, main .hero h1, main, h1') || document.body;
    const addedTabIndex = !target.hasAttribute('tabindex');
    if (addedTabIndex) { target.setAttribute('tabindex','-1'); target.addEventListener('blur', () => target.removeAttribute('tabindex'), {once:true}); }
    target.focus({preventScroll:true});
    window.scrollTo({top:0, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  });
  update();
})();
