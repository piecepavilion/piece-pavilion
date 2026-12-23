/* Keep the homepage destinations, order and phone shortcuts in one place. */
(() => {
  const root = document.documentElement;
  const path = location.pathname.replace(/index\.html$/, '');
  if (root.dataset.ppPublicNavigation || /^\/(?:employees|minifigure-scan|links)(?:\/|$)/.test(path) || document.body.classList.contains('pp-embedded')) return;
  const home = path === '/';
  const newest = ['/new-items/', 'New Items'];
  const blog = ['/blog/', 'New Blog'];
  const routes = [
    ['/#shop', 'Shop'], ['/parts/', 'Our Inventory'], blog, ['/sell/', 'Sell'],
    ['/blog/coming-soon/', 'New Releases'], ['/clearance/', 'Clearance'], ['/minifigure-scan/', 'Minifigure Scan']
  ];
  const quick = [['/#product-finder','Find Parts'],['/#featured','Shop Picks'],blog,['/minifigure-scan/','Minifigure Scan']];
  const shop = [
    ['/lego-minifigures/', 'LEGO Minifigures'], ['/lego-star-wars-minifigures/','Star Wars Minifigures'],
    ['/retired-lego-sets/', 'Retired Sets'], ['/#shop', 'What We Carry'],
    ['https://store.bricklink.com/PiecePavilion?p=PiecePavilion#/shop','All Products on BrickLink →']
  ];
  const active = path.startsWith('/blog/coming-soon/') ? '/blog/coming-soon/' : path.startsWith('/blog/') ? '/blog/' :
    /^\/parts(?:\/|$)/.test(path) ? '/parts/' : path === '/clearance/' ? '/clearance/' : path === '/sell/' ? '/sell/' : '';
  const el = (tag, cls, text) => { const n=document.createElement(tag); if(cls)n.className=cls;if(text)n.textContent=text;return n; };
  function link([href,label]) {
    const a=el('a','',label);a.setAttribute('href',home&&href.startsWith('/#')?href.slice(1):href);
    if(href===active)a.setAttribute('aria-current','page');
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
    for(const r of shop){const a=link(r);if(r[0].startsWith('https://')){a.target='_blank';a.rel='noopener noreferrer';}list.append(a);}
    dd.append(list);return dd;
  }
  function buildLinks(dom,rows,list) {
    dom.replaceChildren(...rows.map(r=>{const a=link(r);if(!list)return a;const li=el('li');li.append(a);return li;}));
  }
  function primary(dom,dropdown,navRoutes=routes) {
    const links=navRoutes.slice(dropdown?1:0).map(r=>{
      const old=[...dom.querySelectorAll(':scope > a')].find(a=>a.getAttribute('href')===r[0] || (home&&r[0].startsWith('/#')&&a.getAttribute('href')===r[0].slice(1)));
      if(!old)return link(r);
      old.removeAttribute('aria-current');if(r[0]===active)old.setAttribute('aria-current','page');
      if(r[0]==='/blog/coming-soon/'&&old.querySelector('.nav-release-new')){
        old.replaceChildren(el('span','nav-release-new','New'),document.createTextNode(' Releases'));
        old.setAttribute('aria-label','New Releases');
      }else if(home&&r[0]===blog[0]&&old.id==='nav-blog'&&old.querySelector('.nav-blog-new')){
        // Preserve the word-level animation and its existing freshness state.
        old.setAttribute('aria-label',blog[1]);
      }else{old.textContent=r[1];}
      return old;
    });
    dom.setAttribute('aria-label','Main menu');dom.replaceChildren(...(dropdown?[dropdown]:[]),...links);
  }
  function quickBar(header) {
    const nav=header.querySelector('.pp-quick-nav')||el('nav','pp-quick-nav');
    nav.setAttribute('aria-label','Quick links');
    const showNewItems=header.querySelector('[data-pp-new-items]') || header.hasAttribute('data-pp-nav-new-items');
    const quickRoutes=home&&showNewItems ? [...quick.slice(0,3),routes[5],quick[3],newest] :
      showNewItems ? [...quick,newest] : quick;
    buildLinks(nav,quickRoutes,false);
    if(!nav.parentElement)header.append(nav);
  }
  function addStyles(){
    if(!document.querySelector('link[data-pp-nav-css]')) {
      const css=el('link');css.rel='stylesheet';css.href='/public-navigation.css?v=20261219-cart-fixes';css.dataset.ppNavCss='';document.head.append(css);
    }
  }
  // Route legacy Sell navigation/footer links to the dedicated page. Keep the home section for incoming bookmarks.
  document.querySelectorAll('a[href="/#sell"], a[href="#sell"]').forEach(a=>{
    if(/^sell(?:\s*\/\s*consign)?$/i.test(a.textContent.trim())) a.setAttribute('href','/sell/');
  });
  const header=document.querySelector('#site-header');
  if(header && header.querySelector('.header-inner')) {
    root.dataset.ppPublicNavigation='shared';addStyles();
    header.classList.add('ppn-existing');
    const oldNewest=header.querySelector('.header-actions > [data-pp-new-items]');
    const showNewItems=!!header.querySelector('[data-pp-new-items]')||header.hasAttribute('data-pp-nav-new-items');
    if(showNewItems)header.setAttribute('data-pp-nav-new-items','');
    const navRoutes=showNewItems?(home?[...routes,newest]:[...routes.slice(0,5),newest,...routes.slice(5)]):routes;
    const desktop=header.querySelector('.header-nav');
    if(desktop){const dd=desktop.querySelector('.nav-dropdown')||newDropdown(); const toggle=dd.querySelector('.nav-dropdown-toggle'); if(toggle)shopLabel(toggle); primary(desktop,dd,navRoutes);oldNewest?.remove();}
    const list=document.querySelector('#sidebar .sidebar-links');
    if(list){buildLinks(list,navRoutes,true);const drawer=document.querySelector('#sidebar');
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
  const showNewItems=marker.hasAttribute('data-pp-nav-new-items');
  const bar=el('header','ppn-standalone'),inner=el('div','ppn-inner');
  if(showNewItems)bar.setAttribute('data-pp-nav-new-items','');
  const brand=link(['/','']);brand.className='ppn-brand';brand.setAttribute('aria-label','Piece Pavilion home');
  const logo=el('img');logo.src='/logo-white.png';logo.alt='';logo.width=42;logo.height=42;
  brand.append(logo,el('span','','Piece\u200bPavilion'));
  const navRoutes=showNewItems?[...routes.slice(0,5),newest,...routes.slice(5)]:routes;
  const nav=el('nav','ppn-main');primary(nav,newDropdown(),navRoutes);
  const actions=el('div','ppn-actions'),burger=el('button','ppn-burger','☰');
  burger.type='button';burger.setAttribute('aria-label','Open menu');burger.setAttribute('aria-controls','ppn-drawer');burger.setAttribute('aria-expanded','false');
  const visitShop=link([shop[shop.length-1][0],'Shop Now →']);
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
  const list=el('ul');buildLinks(list,navRoutes,true);drawerNav.append(list);drawer.append(drawerHead,drawerNav);
  if(typeof drawer.showModal!=='function') { burger.hidden=true;nav.classList.add('ppn-no-dialog'); }
  burger.addEventListener('click',()=>{drawer.showModal();burger.setAttribute('aria-expanded','true');close.focus();});
  close.addEventListener('click',()=>drawer.close());
  drawer.addEventListener('close',()=>{burger.setAttribute('aria-expanded','false');if(burger.getClientRects().length)burger.focus();});
  drawer.addEventListener('click',e=>{if(e.target===drawer||e.target.closest('a[href]'))drawer.close();});
  const wide=matchMedia('(min-width:1161px)');wide.addEventListener?.('change',e=>{if(e.matches&&drawer.open)drawer.close();});
  const dropdown=nav.querySelector('.ppn-shop');
  document.addEventListener('click',e=>{if(!dropdown.contains(e.target))dropdown.open=false;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&dropdown.open){dropdown.open=false;dropdown.querySelector('summary').focus();}});
  marker.replaceWith(bar,drawer);
  document.querySelectorAll('[data-pp-nav-fallback]').forEach(n=>n.hidden=true);
})();
