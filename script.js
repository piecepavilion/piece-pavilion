// ===== SHARED CLEARANCE NAVIGATION =====
// Public pages share this script even when their static header is older.
// Keep the desktop navigation and mobile drawer aligned with the homepage.
function syncClearanceNavigation() {
  document.querySelectorAll('.header-nav, .sidebar-links').forEach(nav => {
    const existing = nav.querySelector('a[href="/clearance/"]');
    const old = nav.querySelector('a[href="/spotlight/"]');
    if (old && existing) {
      const row = nav.classList.contains('sidebar-links') ? old.closest('li') : old;
      row?.remove();
    } else if (old) {
      old.setAttribute('href', '/clearance/');
      old.removeAttribute('aria-current');
      old.textContent = 'Clearance';
      return;
    }
    if (existing) {
      existing.textContent = 'Clearance';
      return;
    }
    const link = document.createElement('a');
    link.href = '/clearance/';
    link.textContent = 'Clearance';
    const isList = nav.classList.contains('sidebar-links');
    const item = isList ? document.createElement('li') : link;
    if (isList) item.appendChild(link);
    const previous = nav.querySelector('a[href="#sell"], a[href="/#sell"]') ||
      nav.querySelector('a[href="/blog/"]');
    const previousItem = previous && (isList ? previous.closest('li') : previous);
    if (previousItem && previousItem.parentNode === nav) {
      nav.insertBefore(item, previousItem.nextSibling);
    } else {
      nav.appendChild(item);
    }
  });
}
syncClearanceNavigation();

// Keep desktop and mobile public menus consistent, including older pages.
function syncStoreNavigation() {
  const releasePath = '/blog/coming-soon/';
  const finderPath = '/parts/';
  document.querySelectorAll('.header-nav, .sidebar-links').forEach(nav => {
    const isList = nav.classList.contains('sidebar-links');
    const row = link => link && (isList ? link.closest('li') : link);
    const make = (href, label) => {
      const link = document.createElement('a');
      link.href = href;
      link.textContent = label;
      if (!isList) return link;
      const item = document.createElement('li');
      item.appendChild(link);
      return item;
    };
    const clearance = row(nav.querySelector('a[href="/clearance/"]'));
    if (clearance && clearance.parentNode === nav) {
      const staff = row(nav.querySelector('a[href="/employees/"]'));
      if (staff?.parentNode === nav && clearance.nextElementSibling !== staff)
        nav.insertBefore(clearance, staff);
      const release = row(nav.querySelector('a[href="' + releasePath + '"]'));
      if (!release) nav.insertBefore(make(releasePath, 'New Releases'), clearance);
      else if (release.parentNode === nav && release.nextElementSibling !== clearance)
        nav.insertBefore(release, clearance);
    }
    const finder = nav.querySelector('a[href="' + finderPath + '"]');
    if (finder) {
      finder.textContent = 'Our Inventory';
    } else {
      const blog = row(nav.querySelector('a[href="/blog/"]'));
      if (blog && blog.parentNode === nav) nav.insertBefore(make(finderPath, 'Our Inventory'), blog);
    }
  });
  document.querySelectorAll('nav.footer-links a[href="/parts/"]').forEach(a => {
    if (/^(?:parts|parts database|lego parts database|lego database|our inventory)$/i.test(a.textContent.trim())) a.textContent = 'Our Inventory';
  });
}
syncStoreNavigation();

// Older articles have their original inline navigation. Align their menu
// without touching the article body, the blog list, or the publishing job.
function compactBlogMenu() {
  if (typeof location === 'undefined' || !/^\/blog(?:\/|$)/.test(location.pathname)) return;
  document.body?.classList.add('pp-compact-public-menu');
  const main = document.querySelector('.header-nav');
  if (main) main.querySelectorAll(':scope > a[href="/#featured"], :scope > a[href="/#about"]').forEach(x => x.remove());
  document.querySelectorAll('.footer-links > a[href="/#featured"], .footer-links > a[href="/#about"]').forEach(x => x.remove());
  const drawer = document.querySelector('.sidebar-links');
  if (!drawer) return;
  const routes = [['/#shop','Shop'],['/parts/','Our Inventory'],['/blog/','Blog'],['/#sell','Sell'],
    ['/blog/coming-soon/','New Releases'],['/clearance/','Clearance'],['/employees/','Staff']];
  const saved = routes.map(([href,label], i) => {
    const existing = drawer.querySelector('a[href="' + href + '"]');
    const a = existing || document.createElement('a');
    a.href = href;
    if (a.textContent.trim() !== label) a.textContent = label;
    const item = existing?.closest('li') || document.createElement('li');
    if (!existing) item.appendChild(a);
    if (i === routes.length-1) item.classList.add('sidebar-staff');
    return item;
  });
  drawer.replaceChildren(...saved);
}
compactBlogMenu();

// Share the homepage's public menu without loading storefront code on standalone pages.
if (document.getElementById('site-header') && !document.querySelector('script[data-pp-public-menu]')) {
  const menu = document.createElement('script');
  menu.src = '/public-navigation.js?v=20261223-our-inventory';
  menu.dataset.ppPublicMenu = '';
  document.head.append(menu);
}

// ===== SIDEBAR / DRAWER TOGGLE =====
const headerBurger   = document.getElementById('header-burger');   // header hamburger
const sidebar        = document.getElementById('sidebar');
const sidebarOverlay = document.getElementById('sidebar-overlay');
const sidebarClose   = document.getElementById('sidebar-close');

let lastFocusBeforeSidebar = null;
function openSidebar() {
  lastFocusBeforeSidebar = headerBurger || document.activeElement;
  sidebar.removeAttribute('inert');
  sidebar.removeAttribute('aria-hidden');
  sidebar.classList.add('open');
  sidebarOverlay?.classList.add('open');
  // Lock body scroll so the user doesn't accidentally scroll the page
  // under the sidebar on mobile.
  document.body.style.overflow = 'hidden';
  document.documentElement.style.overflow = 'hidden';
  // ARIA dialog semantics for screen readers
  sidebar.setAttribute('role', 'dialog');
  sidebar.setAttribute('aria-modal', 'true');
  sidebar.setAttribute('aria-label', 'Site navigation');
  if (headerBurger) headerBurger.setAttribute('aria-expanded', 'true');
  const main = document.querySelector('.main-content');
  if (sidebarClose) sidebarClose.focus({ preventScroll: true });
  if (main) {
    main.setAttribute('inert', '');
    main.setAttribute('aria-hidden', 'true');
  }
}

function closeSidebar() {
  sidebar.classList.remove('open');
  sidebarOverlay?.classList.remove('open');
  document.body.style.overflow = '';
  document.documentElement.style.overflow = '';
  if (headerBurger) headerBurger.setAttribute('aria-expanded', 'false');
  const main = document.querySelector('.main-content');
  if (main) {
    main.removeAttribute('inert');
    main.removeAttribute('aria-hidden');
  }
  // Move focus out of the drawer before hiding it from keyboard and assistive technology.
  if (lastFocusBeforeSidebar && lastFocusBeforeSidebar.focus) {
    lastFocusBeforeSidebar.focus({ preventScroll: true });
  }
  sidebar.setAttribute('inert', '');
  sidebar.setAttribute('aria-hidden', 'true');
  lastFocusBeforeSidebar = null;
}

// Escape closes the sidebar
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sidebar && sidebar.classList.contains('open')) closeSidebar();
});

function toggleSidebar() {
  sidebar.classList.contains('open') ? closeSidebar() : openSidebar();
}

if (sidebar) {
  // Shared by older pages that do not yet mark the closed drawer inert in HTML.
  sidebar.setAttribute('inert', '');
  sidebar.setAttribute('aria-hidden', 'true');
  if (headerBurger) {
    headerBurger.setAttribute('aria-controls', sidebar.id);
    headerBurger.setAttribute('aria-expanded', 'false');
    headerBurger.addEventListener('click', toggleSidebar);
  }
  if (sidebarClose)  sidebarClose.addEventListener('click', closeSidebar);
  if (sidebarOverlay) sidebarOverlay.addEventListener('click', closeSidebar);

  // Older public pages can carry homepage-only anchors in their drawer.
  // Resolve those links to the homepage when that section isn't on this page.
  sidebar.querySelectorAll('a[href^="#"]').forEach(link => {
    const hash = link.getAttribute('href');
    if (['#hero', '#shop', '#sell'].includes(hash) && !document.getElementById(hash.slice(1))) {
      link.href = '/' + hash;
    }
  });
  // Unlock the page before native navigation. Keep native link behavior for
  // same-page anchors, regular URLs and modifier/new-tab clicks.
  sidebar.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (link && !event.defaultPrevented && event.button === 0 &&
        !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey &&
        (!link.target || link.target === '_self')) closeSidebar();
  });
}

// ===== STICKY HEADER SHRINK ON SCROLL =====
// Hysteresis: turn ON above 60, OFF below 20. Prevents the class
// from flapping every frame of a slow scroll near a single threshold,
// which otherwise causes the sticky-head to resize repeatedly and
// the ticker inside to visibly shake.
const siteHeader = document.getElementById('site-header');
if (siteHeader) {
  let scrolledClass = false;
  const onScroll = () => {
    const y = window.scrollY;
    if (!scrolledClass && y > 60) { siteHeader.classList.add('scrolled'); scrolledClass = true; }
    else if (scrolledClass && y < 20) { siteHeader.classList.remove('scrolled'); scrolledClass = false; }
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
}

// ===== TICKER (staff-controllable) =====
// Pattern lifted from the MSW Hub intranet (hub.mswalker.com). A single
// marquee band below the sticky header shows, in order:
//   1. Up to N custom announcement rows (from staff Google Sheet)
//   2. The most recent blog post (fetched from /blog/)
//   3. The first 3 "Just Added" listings (homepage only, read from the
//      #newest grid that pp-ops regenerates hourly)
//
// Every piece is staff-controllable via the "PiecePavilion Site Banner"
// Google Sheet (edited from /employees). Supported fields:
//
//   enabled           YES/NO — master on/off for the whole ticker
//   message           Custom announcement text (shows as a "News" pill)
//   link              URL or LATEST (= auto-link to newest blog post)
//   link_text         CTA label on the custom item ("Read more →")
//   message_2 / link_2 / link_text_2       Second custom row (optional)
//   message_3 / link_3 / link_text_3       Third custom row (optional)
//   show_latest_blog  YES/NO (default YES)
//   show_just_added   YES/NO (default YES)
//   just_added_count  Integer, 1–8 (default 3)
//
// On non-homepage pages, "Just Added" items are automatically skipped
// (there's no #newest grid to read from) — the ticker still shows
// announcements + latest blog, falls back to the single hardcoded item
// if everything else is empty.

const tickerState = {
  // Hardcoded fallback — read from the original HTML during initial render.
  hardcodedAnnouncement: null,
  latestBlog: null,                // {title, href} once fetched
  blogCatalog: new Map(),
  handpicked: [],
  bannerPicks: null,               // null uses the existing automatic setting
  justAdded: [],                   // {name, price, img, href}[]
  cfg: {
    enabled: true,
    announcements: [],             // [{message, href, cta, visible}]
    hasSavedConfig: false,
    showLatestBlog: true,
    selectedBlogUrls: [],
    selectedInventoryLots: [],
    showJustAdded: true,
    justAddedCount: 3,
    scrollSpeed: 100,
  },
};

const esc = (s) => (s || '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function tickerBanner() { return document.querySelector('.announcement-banner'); }

// One holiday treatment for every existing public ticker. Keep its track,
// contents, links, visibility and animation untouched. Local time zone is irrelevant.
(function holidayTickerColor() {
  // December and January are EST (UTC-05). Retain the 2026 start date;
  // every subsequent season starts December 28 and ends January 3 at midnight ET.
  function holidayWindow(now) {
    const year = new Date(now).getUTCFullYear();
    const season = year >= 2027 && now < Date.UTC(year, 0, 3, 5)
      ? year - 1 : Math.max(2026, year);
    return [Date.UTC(season, 11, season === 2026 ? 31 : 28, 5),
      Date.UTC(season + 1, 0, 3, 5)];
  }
  const gold = 'linear-gradient(105deg,#c18a29 0%,#f5d87a 19%,#fff0b6 38%,#d5a23e 58%,#fce49b 79%,#c69532 100%)';
  let timer;
  function refresh() {
    clearTimeout(timer);
    // Inline properties ensure a matching gold treatment with existing stylesheet versions.
    const banner = tickerBanner();
    if (!banner) return;
    const now = Date.now();
    const [start, end] = holidayWindow(now);
    if (now >= start && now < end) {
      banner.dataset.nyGold = 'true';
      banner.style.background = gold;
      banner.style.boxShadow = 'inset 0 1px 0 #fff7d5,inset 0 -2px 0 #95631e,0 2px 10px #9f74232e';
      timer = setTimeout(refresh, end - now);
    } else {
      if (banner.dataset.nyGold === 'true') {
        banner.style.removeProperty('background');
        banner.style.removeProperty('box-shadow');
        delete banner.dataset.nyGold;
      }
      // Browsers clamp very long delays; wake periodically until the next season.
      if (now < start) timer = setTimeout(refresh, Math.min(start - now, 2147483647));
    }
  }
  refresh();
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', refresh);
})();

function readHardcodedAnnouncement() {
  // The HTML ships with a baseline announcement — grab it before the
  // ticker overwrites that markup.
  const banner = tickerBanner();
  if (!banner) return null;
  const a = banner.querySelector('.announcement-text');
  if (!a) return null;
  const strong = a.querySelector('strong');
  const span = a.querySelector('span');
  return {
    message: strong ? strong.innerHTML : 'New on the blog',
    href: a.getAttribute('href') || '/blog/',
    cta: span ? span.innerHTML : 'Read the latest &rarr;',
    latestBlogFallback: a.hasAttribute('data-pp-latest-blog-fallback'),
  };
}

// Shopping-friendly display names; exact lot links and catalog names remain unchanged.
function compactProductLabel(name, href) {
  const lot = /[?&]itemID=(\d+)(?:&|$)/.exec(String(href || ''))?.[1];
  const aliases = {
    '577900374': 'Mrs. Claus - Pearl Gold',
    '577900375': 'Pink Reindeer',
    '577900376': 'Gold Owl',
    '577900377': 'Koala',
    '577900378': 'Baseball Tile',
    '577900379': 'Ghost Tile'
  };
  if (lot && Object.prototype.hasOwnProperty.call(aliases, lot)) return aliases[lot];
  const clean = String(name || '').replace(/\s*\(BAM\)\s*$/i, '').replace(/…\s*$/, '').trim();
  if (clean.length <= 38) return clean;
  const prefix = clean.slice(0, 38);
  const boundary = prefix.lastIndexOf(' ');
  return (boundary > 14 ? prefix.slice(0, boundary) : prefix) + '…';
}

function readJustAdded() {
  // Read the pp-ops-generated #newest grid. Non-homepage pages won't have
  // this section and will return [].
  return Array.from(document.querySelectorAll('#newest .featured-item'))
    .slice(0, 8)
    .map(a => {
      const h4 = a.querySelector('h4');
      const priceEl = a.querySelector('.featured-price');
      const imgEl = a.querySelector('img');
      const href = a.getAttribute('href');
      if (!h4 || !priceEl || !imgEl || !href) return null;
      const name = a.querySelector('.add-cart-btn')?.dataset.name || h4.textContent.trim();
      return {
        name,
        price: priceEl.textContent.trim(),
        img: imgEl.getAttribute('src'),
        href,
      };
    })
    .filter(Boolean);
}

// Compare the source markup, not the animated DOM (which has inline timing
// and might have had a broken thumbnail replaced by the image fallback).
let tickerSourceMarkup = '';
let tickerResizeObserver;
function tickerOffset(track) {
  const animation = track && track.getAnimations?.().find(a => a.animationName === 'ticker-scroll');
  const progress = animation?.effect?.getComputedTiming().progress;
  return typeof progress === 'number' ? progress * (track.getBoundingClientRect().width / 2) : 0;
}
function restoreTickerOffset(track, offset) {
  const runWidth = track.getBoundingClientRect().width / 2;
  const animation = track.getAnimations?.().find(a => a.animationName === 'ticker-scroll');
  const duration = animation?.effect?.getComputedTiming().duration;
  if (animation && offset && runWidth > 0 && typeof duration === 'number' && duration > 0) {
    animation.currentTime = offset % runWidth / runWidth * duration;
  }
}
function fillTickerRuns(viewport, track, offset) {
  const [first, second] = track.children;
  const cycle = first.firstElementChild;
  const width = cycle.getBoundingClientRect().width;
  if (!width) return;
  // Both runs must cover the viewport, even for a short, single message.
  const count = Math.max(1, Math.ceil(viewport.clientWidth / width));
  if (first.children.length === count && second.children.length === count) return;
  const distance = offset ?? tickerOffset(track);
  const copy = () => {
    const clone = cycle.cloneNode(true);
    clone.setAttribute('aria-hidden', 'true');
    clone.querySelectorAll('a').forEach(a => { a.tabIndex = -1; });
    return clone;
  };
  while (first.children.length > count) first.lastElementChild.remove();
  while (second.children.length > count) second.lastElementChild.remove();
  while (first.children.length < count) first.appendChild(copy());
  while (second.children.length < count) second.appendChild(copy());
  restoreTickerOffset(track, distance);
}

function renderTicker() {
  const banner = tickerBanner();
  if (!banner) return;

  // Master off switch (sheet-driven) and per-session dismissal.
  if (!tickerState.cfg.enabled || sessionStorage.getItem('banner-dismissed')) {
    banner.classList.add('hidden');
    return;
  }

  // Move the banner below the sticky header AND wrap both in a sticky
  // container so the header + ticker stack stays locked to the top of the
  // viewport as a single unit on scroll. Idempotent — we check for the
  // wrapper before creating it again.
  const header = document.getElementById('site-header');
  if (header) {
    let wrapper = header.closest('.sticky-head');
    if (!wrapper) {
      wrapper = document.createElement('div');
      wrapper.className = 'sticky-head';
      header.parentNode.insertBefore(wrapper, header);
      wrapper.appendChild(header);
    }
    if (banner.parentNode !== wrapper) {
      wrapper.appendChild(banner);
    }
  }

  // Build items, honoring Dad's custom order from the staff editor.
  // Keys: a0/a1/a2 = announcement slots, blog = Latest Blog chip,
  // added = Just Added products. If tickerState.cfg.order isn't set
  // (older sheet/banner.txt source), we fall back to the historical
  // announcements -> latest blog -> just added order.
  // The Cart ships an evergreen blog fallback rather than a dated headline.
  // Once a verified latest-blog card is available AND allowed by staff's
  // existing toggle/order, use that card instead of duplicating the fallback.
  // Other pages' static and manually curated announcements remain unchanged.
  const fallback = tickerState.hardcodedAnnouncement;
  const order = tickerState.cfg.order;
  const latestBlogVisible = tickerState.cfg.showLatestBlog && tickerState.latestBlog &&
    (!Array.isArray(order) || !order.length || order.includes('blog'));
  const hideBlogFallback = fallback && fallback.latestBlogFallback && latestBlogVisible;
  const cfgAnnouncements = tickerState.cfg.hasSavedConfig || tickerState.cfg.announcements.some(Boolean)
    ? tickerState.cfg.announcements
    : (fallback && !hideBlogFallback ? [fallback] : []);
  const htmlFor = (key) => {
    if (/^a\d+$/.test(key)) {
      const a = cfgAnnouncements[+key.slice(1)];
      if (!a || a.visible === false || !a.message) return '';
      const cta = a.cta ? ' <span style="color:rgba(255,255,255,0.7);font-weight:600;">' + a.cta + '</span>' : '';
      return '<a class="ticker-item" href="' + esc(a.href) + '">' +
        '<span class="ticker-pill hot">News</span>' +
        '<span class="ticker-text">' + a.message + cta + '</span>' +
      '</a>';
    }
    if (key === 'blog') {
      const automatic = tickerState.cfg.showLatestBlog;
      const posts = automatic ? [tickerState.latestBlog] : tickerState.cfg.selectedBlogUrls.map(url => tickerState.blogCatalog.get(url));
      return posts.filter(Boolean).map(b => '<a class="ticker-item" href="' + esc(b.href) + '">' +
        '<span class="ticker-pill blog">' + (automatic ? 'Latest Blog' : 'Blog') + '</span>' +
        '<span class="ticker-text">' + esc(b.title) + '</span></a>').join('');
    }
    if (key === 'added') {
      const manual = tickerState.bannerPicks !== null && tickerState.cfg.selectedInventoryLots.length === 0;
      if (!manual && !tickerState.cfg.showJustAdded) return '';
      return (manual ? tickerState.bannerPicks : tickerState.justAdded.slice(0, tickerState.cfg.justAddedCount))
        .map(p =>
          '<a class="ticker-item" href="' + esc(p.href) + '" target="_blank" rel="noopener">' +
            '<img src="' + esc(p.img) + '" alt="" loading="lazy">' +
            '<span class="ticker-pill">' + (manual ? 'From our store' : 'Just added') + '</span>' +
            '<span class="ticker-text" title="' + esc(p.name) + '">' + esc(compactProductLabel(p.name, p.href)) + '<span class="price">' + esc(p.price) + '</span></span>' +
          '</a>')
        .join('');
    }
    if (key === 'manual') {
      return tickerState.handpicked.map(p =>
        '<a class="ticker-item" href="' + esc(p.href) + '" target="_blank" rel="noopener">' +
        '<img src="' + esc(p.img) + '" alt="" loading="lazy">' +
        '<span class="ticker-pill">From our store</span>' +
        '<span class="ticker-text" title="' + esc(p.name) + '">' + esc(compactProductLabel(p.name, p.href)) + '</span></a>').join('');
    }
    return '';
  };
  const items = [];
  const orderKeys = Array.isArray(tickerState.cfg.order) && tickerState.cfg.order.length
    ? tickerState.cfg.order
    : ['a0','a1','a2','blog','added','manual'];
  if (tickerState.cfg.selectedInventoryLots.length && !orderKeys.includes('manual')) orderKeys.push('manual');
  orderKeys.forEach(k => { const h = htmlFor(k); if (h) items.push(h); });

  if (!items.length) {
    banner.classList.add('hidden');
    return;
  }

  const sep = '<span class="ticker-sep" aria-hidden="true">•</span>';
  const singleRun = items.join(sep) + sep;
  const duration = (55 * 100 / tickerState.cfg.scrollSpeed) + 's';
  const prior = banner.querySelector('.ticker-track');
  if (prior && singleRun === tickerSourceMarkup && prior.style.animationDuration === duration) {
    // An unchanged blog, store or staff response must not restart the scroll.
    banner.classList.remove('hidden');
    return;
  }

  const offset = tickerOffset(prior);
  if (!prior || singleRun !== tickerSourceMarkup) {
    tickerResizeObserver?.disconnect();
    banner.innerHTML =
      '<div class="ticker-viewport"><div class="ticker-track">' +
      '<div class="ticker-run"><div class="ticker-cycle">' + singleRun + '</div></div>' +
      '<div class="ticker-run" aria-hidden="true"></div></div></div>' +
      '<button class="announcement-close" aria-label="Dismiss">&times;</button>';
    tickerSourceMarkup = singleRun;
    banner.querySelector('.announcement-close').addEventListener('click', (e) => {
      e.preventDefault();
      banner.classList.add('hidden');
      sessionStorage.setItem('banner-dismissed', 'ticker');
      tickerResizeObserver?.disconnect();
    });
  }
  banner.classList.add('ticker');
  banner.classList.remove('hidden');
  const viewport = banner.querySelector('.ticker-viewport');
  const track = banner.querySelector('.ticker-track');
  track.style.animationDuration = duration;
  fillTickerRuns(viewport, track, offset);
  restoreTickerOffset(track, offset);
  if (track !== prior && typeof ResizeObserver === 'function') {
    tickerResizeObserver = new ResizeObserver(() => fillTickerRuns(viewport, track));
    tickerResizeObserver.observe(viewport);
    tickerResizeObserver.observe(track.firstElementChild.firstElementChild);
  }
}

// Safety: if renderTicker never runs (script error, bad network), reveal the
// banner anyway after 1.5s so visitors still see the hardcoded fallback.
setTimeout(() => {
  document.querySelectorAll('.announcement-banner:not(.hidden):not(.is-ready)')
    .forEach(b => b.classList.add('is-ready'));
}, 1500);

// --- Boot sequence ---

// Early session-dismiss guard
if (sessionStorage.getItem('banner-dismissed')) {
  document.querySelectorAll('.announcement-banner').forEach(b => b.classList.add('hidden'));
}

// Capture hardcoded announcement BEFORE first render (otherwise it'd be
// gone after the ticker markup replaces it).
tickerState.hardcodedAnnouncement = readHardcodedAnnouncement();
tickerState.justAdded = readJustAdded();
renderTicker();

// Welcome-back greeting pill. Fires on the homepage only. First visit
// says "Welcome to Piece Pavilion"; every return visit says "Welcome
// back, friend". The flag is stored in localStorage so it survives
// across sessions (not just tabs). Set BEFORE revealBanner so the pill
// fades in roughly in sync with the drop-down banner.
(function welcomeGreeting() {
  const pill = document.getElementById('hero-welcome');
  if (!pill) return;
  let returning = false;
  try { returning = !!localStorage.getItem('pp-visited'); } catch (_) { /* private mode */ }
  pill.textContent = returning
    ? (pill.dataset.return || 'Welcome back!')
    : (pill.dataset.first  || 'Welcome');
  try { localStorage.setItem('pp-visited', '1'); } catch (_) {}
  requestAnimationFrame(() => pill.classList.add('is-ready'));
})();

// Reveal the banner immediately on first render. Simple drop-in via
// the .is-ready class -- no welcome sequence, no pop, no spin. Dad
// reverted to the earlier simple banner behaviour on 2026-11-04.
let bannerRevealed = false;
const revealBanner = () => {
  if (bannerRevealed) return;
  bannerRevealed = true;
  const b = tickerBanner();
  if (!b || b.classList.contains('hidden')) return;
  requestAnimationFrame(() => b.classList.add('is-ready'));
};
const loadLatestBlog = () => fetch('/blog/?_=' + Date.now())
  .then((r) => { if (!r.ok) throw new Error('blog index'); return r.text(); })
  .then((html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const cards = [...doc.querySelectorAll('a.blog-card')];
    const catalog = new Map();
    for (const card of cards) {
      const href = card.getAttribute('href') || '';
      const title = card.querySelector('h2')?.textContent?.trim();
      if (/^\/blog\/[a-z0-9-]+\/$/.test(href) && title && !catalog.has(href)) catalog.set(href,{title,href});
    }
    tickerState.blogCatalog = catalog;
    tickerState.latestBlog = catalog.values().next().value || null;
    renderTicker();
  })
  .catch(() => {});

function bannerSelections(raw, pattern, limit) {
  return Array.isArray(raw) ? [...new Set(raw.filter(v => typeof v === 'string' && pattern.test(v)))].slice(0,limit) : [];
}
// Join exact authoritative stock with descriptive metadata, accepting a newly
// added lot only when the recent feed agrees on its lot, item, color, condition,
// quantity and price. The finder catalog may lag a fresh inventory upload.
function verifiedBannerInventory(finder, stock, latest, now=Date.now()) {
  const stockAt=Date.parse(stock?.observedAt), age=now-stockAt;
  const result=new Map(), recentRows=[];
  if(!Array.isArray(stock?.rows)||!Number.isFinite(age)||age < -300000||age>21600000)return {result,recentRows};
  const exact=new Map(),duplicates=new Set();
  for(const row of stock.rows) {
    const id=String(row?.lot||'');
    if(!/^\d{5,20}$/.test(id))continue;
    if(exact.has(id)){duplicates.add(id);continue;}
    exact.set(id,row);
  }
  const imageTypes={PART:'P',SET:'S',MINIFIG:'M',GEAR:'G',BOOK:'B',INSTRUCTION:'I'};
  const matches=(x,strict)=>{
    const id=String(x?.lot||''),s=exact.get(id),color=String(x?.color_id??'');
    if(!s||duplicates.has(id)||!imageTypes[x?.type]||!/^\d+$/.test(color)||
       typeof x.no!=='string'||!x.no||x.no!==s.no||x.color!==s.color||x.cond!==s.cond||
       !Number.isSafeInteger(s.qty)||s.qty<=0||!Number.isSafeInteger(s.cents)||s.cents<0)return null;
    if(strict&&(x.qty!==s.qty||x.cents!==s.cents))return null;
    const imageColor=x.type==='PART'?color:'0';
    return [id,{...x,qty:s.qty,cents:s.cents,price:s.cents/100,img:'https://img.bricklink.com/ItemImage/'+imageTypes[x.type]+'N/'+imageColor+'/'+encodeURIComponent(x.no)+'.png'}];
  };
  for(const x of Array.isArray(finder?.items)?finder.items:[]){const m=matches(x,false);if(m)result.set(...m);}
  const latestAt=Date.parse(latest?.observedAt);
  if(Array.isArray(latest?.rows)&&Number.isFinite(latestAt)&&latestAt<=stockAt&&latestAt>=now-21600000){
    const recentIds=new Set(),conflicts=new Set();
    for(const x of latest.rows){
      const m=matches(x,true);if(!m)continue;
      const [id,row]=m, prior=result.get(id);
      if(recentIds.has(id)||conflicts.has(id)||(prior&&(prior.type!==row.type||String(prior.color_id)!==String(row.color_id)))){
        result.delete(id);conflicts.add(id);continue;
      }
      recentIds.add(id);result.set(id,row);recentRows.push(x);
    }
    return {result,recentRows:recentRows.filter(x=>!conflicts.has(String(x.lot)))};
  }
  return {result,recentRows};
}
async function readBannerInventory() {
  async function json(path){try{const r=await fetch(path,{cache:'no-store'});return r.ok?await r.json():null;}catch(_){return null;}}
  const [finder,stock,latest]=await Promise.all([json('/finder-data.json'),json('/cart/stock.json'),json('/new-items/latest.json')]);
  return verifiedBannerInventory(finder,stock,latest);
}
async function loadHandpickedBanner(lots) {
  tickerState.handpicked = [];
  if (!lots.length) return;
  try {
    const {result}=await readBannerInventory();
    if(JSON.stringify(tickerState.cfg.selectedInventoryLots)!==JSON.stringify(lots))return;
    tickerState.handpicked=lots.flatMap(lot=>{
      const x=result.get(lot);if(!x)return [];
      return [{name:String(x.name||x.no),img:x.img,href:'https://store.bricklink.com/PiecePavilion?itemID='+encodeURIComponent(lot)}];
    });
    renderTicker();
  }catch(_){}
}
const loadBannerConfig = () => {
  const banner = tickerBanner();
  if (!banner) return Promise.resolve();

  // Site Tracker 2.0: Dad's staff editor at /employees/banner-editor/ saves
  // the config to Cloudflare KV, which the pp-partout worker exposes here.
  // Falls back to the Google Sheet, then to /banner.txt, then to the
  // hardcoded fallback — so an older browser tab or a worker outage still
  // renders *something*.
  const KV_URL = '/banner/config.json';
  const SHEET_CSV = 'https://docs.google.com/spreadsheets/d/1XPxYTHrGU3DyIWGWcyfRhylGV--6P7WmaMWuXrUozts/gviz/tq?tqx=out:csv&sheet=Banner';

  // Translate the KV-native payload into the flat cfg shape apply() expects.
  const parseKv = (data) => {
    const cfg = {};
    if (typeof data !== 'object' || !data) return cfg;
    cfg.__kv = true;
    if (data.enabled === false) cfg.enabled = 'NO';
    const a = Array.isArray(data.announcements) ? data.announcements : [];
    if (a[0]) { cfg.message = a[0].message || ''; cfg.link = a[0].link || ''; cfg.link_text = a[0].link_text || ''; cfg.visible = a[0].visible !== false; }
    if (a[1]) { cfg.message_2 = a[1].message || ''; cfg.link_2 = a[1].link || ''; cfg.link_text_2 = a[1].link_text || ''; cfg.visible_2 = a[1].visible !== false; }
    if (a[2]) { cfg.message_3 = a[2].message || ''; cfg.link_3 = a[2].link || ''; cfg.link_text_3 = a[2].link_text || ''; cfg.visible_3 = a[2].visible !== false; }
    if (data.show_latest_blog === false) cfg.show_latest_blog = 'NO';
    cfg.__blogs = bannerSelections(data.selected_blog_urls,/^\/blog\/[a-z0-9-]+\/$/,5);
    cfg.__manual = bannerSelections(data.selected_inventory_lots,/^\d{5,20}$/,10);
    if (data.show_just_added === false)  cfg.show_just_added  = 'NO';
    if (data.just_added_count) cfg.just_added_count = String(data.just_added_count);
    cfg.scroll_speed = data.scroll_speed;
    // Carry Dad's custom item order from KV through to apply().
    if (Array.isArray(data.order) && data.order.length) cfg.__order = data.order.slice();
    return cfg;
  };

  const parseSheetCsv = (txt) => {
    const cfg = {};
    txt.split(/\r?\n/).forEach((line) => {
      const m = line.match(/^"((?:[^"]|"")*)","((?:[^"]|"")*)"/);
      if (!m) return;
      const key = m[1].replace(/""/g, '"').trim();
      const val = m[2].replace(/""/g, '"').trim();
      if (key && key !== 'field' && key !== 'HOW TO USE') cfg[key] = val;
    });
    return cfg;
  };

  const parseTxt = (txt) => {
    const cfg = {};
    txt.split(/\r?\n/).forEach((line) => {
      if (!line || line.charAt(0) === '#') return;
      const i = line.indexOf('=');
      if (i > 0) cfg[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    });
    return cfg;
  };

  const yesish = (v) => v === undefined || v === '' || (v || '').trim().toUpperCase() === 'YES';
  const trueOnly = (v) => (v || '').trim().toUpperCase() === 'YES';

  const resolveLink = (link) => {
    if (!link) return '/blog/';
    const t = link.trim();
    if (t.toUpperCase() === 'LATEST') return tickerState.latestBlog ? tickerState.latestBlog.href : '/blog/';
    // Scheme whitelist — a compromised banner-sheet editor could otherwise
    // slip a javascript: URL into every pageview's href.
    if (!/^(https?:|\/|#|mailto:)/i.test(t)) return '/blog/';
    return t;
  };

  const apply = (cfg) => {
    // Master off switch — treat missing `enabled` as YES (so a brand-new
    // sheet with just announcement rows still works), but an explicit NO
    // suppresses the whole ticker.
    tickerState.cfg.enabled = (cfg.enabled || '').trim().toUpperCase() !== 'NO';

    // Up to 3 announcement rows: message / message_2 / message_3
    const rows = [
      { msg: cfg.message, link: cfg.link, cta: cfg.link_text, visible: cfg.visible !== false },
      { msg: cfg.message_2, link: cfg.link_2, cta: cfg.link_text_2, visible: cfg.visible_2 !== false },
      { msg: cfg.message_3, link: cfg.link_3, cta: cfg.link_text_3, visible: cfg.visible_3 !== false },
    ];
    // Keep slot indexes stable when an earlier announcement is empty or hidden.
    tickerState.cfg.announcements = rows.map(r => r.msg ? {
      message: esc(r.msg),
      href: resolveLink(r.link),
      cta: r.cta ? esc(r.cta) : '',
      visible: r.visible,
    } : null);
    tickerState.cfg.hasSavedConfig = cfg.__kv === true;

    // Section toggles — default YES unless explicit NO.
    tickerState.cfg.showLatestBlog = (cfg.show_latest_blog || '').trim().toUpperCase() !== 'NO';
    tickerState.cfg.selectedBlogUrls = cfg.__blogs || [];
    tickerState.cfg.selectedInventoryLots = cfg.__manual || [];
    loadHandpickedBanner(tickerState.cfg.selectedInventoryLots.slice());
    tickerState.cfg.showJustAdded = (cfg.show_just_added || '').trim().toUpperCase() !== 'NO';
    const n = parseInt(cfg.just_added_count, 10);
    tickerState.cfg.justAddedCount = (isFinite(n) && n > 0 && n <= 8) ? n : 3;
    const speed = typeof cfg.scroll_speed === 'number' || typeof cfg.scroll_speed === 'string'
      ? Number(cfg.scroll_speed) : NaN;
    tickerState.cfg.scrollSpeed = Number.isFinite(speed) && speed >= 25 && speed <= 200 ? speed : 100;

    // Custom item order (KV-only). Sheet/banner.txt sources leave this
    // undefined, which renderTicker falls back to the historical layout.
    tickerState.cfg.order = Array.isArray(cfg.__order) ? cfg.__order : undefined;

    renderTicker();
  };

  // Primary: KV staff editor (instant). Fallback chain: Sheet -> banner.txt.
  return fetch(KV_URL + '?_=' + Date.now(), { cache: 'no-store' })
    .then((r) => { if (!r.ok) throw new Error('kv unavailable'); return r.json(); })
    .then(parseKv)
    .catch(() => fetch(SHEET_CSV + '&_=' + Date.now())
      .then((r) => { if (!r.ok) throw new Error('sheet unavailable'); return r.text(); })
      .then(parseSheetCsv))
    .catch(() => fetch('/banner.txt?_=' + Date.now())
      .then((r) => { if (!r.ok) throw new Error('no banner.txt'); return r.text(); })
      .then(parseTxt))
    .then(apply)
    .catch(() => { /* both failed — keep the hardcoded fallback banner */ });
};

// Reveal right away; refreshes that change the ticker preserve its offset.
loadLatestBlog();
loadBannerConfig();
revealBanner();

// ===== HOMEPAGE "FROM THE BLOG" — auto-fill the 3 newest posts from /blog/ =====
// Reads the blog index (newest-first) and rebuilds the preview grid, so the
// homepage never shows stale posts. Falls back to the hardcoded cards on error.
/* ---------- Blog nav "fresh" indicator ----------
 * If the newest blog post was published within the N-hour window declared
 * on the Blog nav link (data-fresh-window-hours, default 6), add .is-fresh
 * so the dot pulses and the link reads "New Blog". Reads /blog/latest.json
 * which build_blog_latest.py writes with each pp-ops run.
 */
(function markBlogFreshness() {
  const nav = document.getElementById('nav-blog');
  // Nav may be absent on some pages, but we still want the homepage
  // banner's "Latest Blog" pill to pulse when a fresh post lands.
  const windowHours = (nav && parseFloat(nav.dataset.freshWindowHours)) || 6;
  fetch('/blog/latest.json?t=' + Date.now(), { cache: 'no-store' })
    .then(r => r.ok ? r.json() : null)
    .then(data => {
      if (!data || !data.published) return;
      const t = Date.parse(data.published);
      if (!isFinite(t)) return;
      const ageHours = (Date.now() - t) / 3_600_000;
      if (ageHours < windowHours) {
        // BrickLink-prefix posts (bricklink-seller-guide-*, bricklink-blog-*,
        // bricklink-vlog-*, bricklink-guide-* — anything starting with
        // "bricklink-") pulse BLUE. Everything else pulses RED.
        const slug = (data.slug || '').toLowerCase();
        const isBl = /^bricklink-/.test(slug);
        if (nav) nav.classList.add(isBl ? 'is-fresh-bl' : 'is-fresh');
        document.body.classList.add(isBl ? 'blog-fresh-bl' : 'blog-fresh');
      }
    })
    .catch(() => {});
})();

(function loadBlogPreview() {
  const grid = document.querySelector('.blog-preview-grid');
  if (!grid) return;
  const esc = (s) => (s || '').replace(/[&<>"]/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  fetch('/blog/?_=' + Date.now())
    .then((r) => { if (!r.ok) throw new Error('blog index'); return r.text(); })
    .then((html) => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const cards = Array.from(doc.querySelectorAll('a.blog-card')).slice(0, 3);
      if (!cards.length) return;
      grid.innerHTML = cards.map((c) => {
        const href = c.getAttribute('href') || '/blog/';
        const img = c.querySelector('.blog-card-thumb img');
        const thumb = img ? img.getAttribute('src') : '';
        const date = (c.querySelector('.blog-card-date') || {}).textContent || '';
        const title = (c.querySelector('h2') || {}).textContent || '';
        const desc = (c.querySelector('.blog-card-body p') || {}).textContent || '';
        return '<a href="' + esc(href) + '" class="blog-preview-card">' +
          '<div class="blog-preview-thumb"' + (thumb
            ? ' style="background-image:url(\'' + esc(thumb) + '\');background-size:cover;background-position:center;"'
            : '') + '></div>' +
          '<div class="blog-preview-body">' +
            '<span class="blog-preview-date">' + esc(date) + '</span>' +
            '<h3>' + esc(title) + '</h3>' +
            '<p>' + esc(desc) + '</p>' +
            '<span class="blog-preview-link">Read More &rarr;</span>' +
          '</div></a>';
      }).join('');
    })
    .catch(() => { /* keep the hardcoded fallback cards */ });
})();

// ===== FADE-IN ON SCROLL =====
// Removed: .feature + .contact-inner selectors referred to a former homepage
// section that no longer exists. .card is unused too but kept harmlessly in
// case any legacy page still uses it.
const fadeEls = document.querySelectorAll('.card, .featured-item, .blog-preview-card, .section-header');
fadeEls.forEach(el => el.classList.add('fade-in'));

const observer = new IntersectionObserver((entries) => {
  entries.forEach((entry, i) => {
    if (entry.isIntersecting) {
      setTimeout(() => entry.target.classList.add('visible'), i * 80);
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.15 });

fadeEls.forEach(el => observer.observe(el));

// ===== BRICKLINK OUTBOUND CLICK TRACKING =====
// Fires a `bricklink_click` GA4 event on any link to the BrickLink store.
// Mark this event as a Key Event in GA4 (Admin > Events) to measure conversions.
document.addEventListener('click', (e) => {
  if (e.target.closest('.add-cart-btn')) return; // cart adds tracked separately
  const a = e.target.closest('a[href*="store.bricklink.com"]');
  if (!a || typeof gtag !== 'function') return;
  const href = a.getAttribute('href') || '';
  const itemMatch = href.match(/itemID=(\d+)/);
  gtag('event', 'bricklink_click', {
    link_url: href,
    item_id: itemMatch ? itemMatch[1] : '',
    link_text: (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
    click_location: itemMatch ? 'featured_product' : 'shop_cta',
    page_path: location.pathname
  });
}, { capture: true });

// ===== FEATURED FILTER TABS =====
const filterTabs = document.querySelectorAll('.filter-tab');

function applyFeaturedFilter() {
  const selected = document.querySelector('#filter-tabs .filter-tab.active');
  const filter = selected ? selected.dataset.filter : 'all';
  // Staff featured picks can replace the grid after the page initializes.
  // Re-query current nodes rather than filtering a detached initial list.
  document.querySelectorAll('#featured-grid .featured-item').forEach(item => {
    item.classList.toggle('hidden', filter !== 'all' && item.dataset.category !== filter);
  });
}

filterTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    filterTabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    applyFeaturedFilter();
  });
});
window.addEventListener('pp:cart-buttons-rendered', applyFeaturedFilter);

// ===== CART (localStorage; checkout hands off to BrickLink) =====
const CART_KEY = 'pp-cart';
const STORE_URL = 'https://store.bricklink.com/PiecePavilion';

const cartGet = () => {
  try {
    const items = JSON.parse(localStorage.getItem(CART_KEY));
    return Array.isArray(items) ? items : [];
  } catch (e) { return []; }
};
function cartBadge() {
  const n = cartGet().reduce((s, i) => s + i.qty, 0);
  document.querySelectorAll('.cart-count').forEach((b) => {
    b.textContent = n;
    b.style.display = n ? 'flex' : 'none';
  });
}
cartBadge();
window.addEventListener('pp:cart-changed', cartBadge);
window.addEventListener('storage', e => { if(e.key === CART_KEY || e.key === null)cartBadge(); });

// These buttons live inside product links: a cart click must not open BrickLink.
const cartProduct = ({lot,no,name,price,img}) => ({lot,no,name,price:parseFloat(price)||0,img});
function paintHomeCartButtons() {
  const cart=window.ppCartItems;
  if(!cart?.paintButton) return;
  const items=cart.read();
  for(const btn of document.querySelectorAll('.add-cart-btn')) {
    cart.paintButton(btn,cartProduct(btn.dataset),'+ Cart',items);
  }
}
paintHomeCartButtons();
window.addEventListener('pp:cart-buttons-rendered',paintHomeCartButtons);
window.addEventListener('pp:cart-changed',paintHomeCartButtons);
window.addEventListener('pageshow',paintHomeCartButtons);
window.addEventListener('storage',e=>{if(e.key===CART_KEY||e.key===null)paintHomeCartButtons();});
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('.add-cart-btn');
  if (!btn) return;
  e.preventDefault();
  e.stopPropagation();
  if(btn.dataset.cartPending)return;
  const cart=window.ppCartItems;
  if(!cart?.toggle)return;
  const product=cartProduct(btn.dataset);
  btn.dataset.cartPending='true';
  let notice;
  try {
    const wasSelected=cart.selected(product);
    if(!wasSelected) await cart.loadSnapshot();
    if(cart.selected(product)!==wasSelected) return;
    const result=cart.toggle(product);
    notice=result.notice;
    if(result.selected && !notice && typeof gtag==='function') {
      gtag('event','cart_add',{item_id:product.no,lot_id:product.lot,price:product.price});
    }
  } catch (_) {notice="Couldn't save your cart";}
  finally {delete btn.dataset.cartPending;}
  clearTimeout(btn._cartTimer);
  btn._cartTimer=null;
  cart.paintButton(btn,product,'+ Cart');
  if(notice) {
    btn.textContent=notice;
    btn._cartTimer=setTimeout(()=>{btn._cartTimer=null;cart.paintButton(btn,product,'+ Cart');},2000);
  }
}, true);

// ----- cart page -----
const cartRoot = document.getElementById('cart-root');
if (cartRoot && window.ppCartItems) {
  const cart = window.ppCartItems;
  const money = (n) => '$' + n.toFixed(2);
  const escapeText = value => esc(String(value??''));
  let exactRequest, exactStock=null, exactState='unchecked', stockAttempt=0;
  // This is a timestamped BrickLink snapshot, not reserved stock. Normal
  // Actions refreshes sometimes arrive hours apart; never use a snapshot over 6h old.
  const maxStockAge=6*60*60*1000;
  function loadExactStock(force=false) {
    if(exactRequest) return exactRequest;
    if(!force && exactState!=='unchecked' && Date.now()-stockAttempt<60_000) return Promise.resolve();
    stockAttempt=Date.now(); exactState='checking';
    exactRequest=fetch('/cart/stock.json',{cache:'no-cache',credentials:'omit',signal:AbortSignal.timeout?.(8000)})
      .then(r=>{if(!r.ok)throw Error('Stock unavailable');return r.json();})
      .then(data=>{
        const observed=typeof data.observedAt==='string' ? Date.parse(data.observedAt) : NaN, now=Date.now();
        if(data.version!==1 || !Array.isArray(data.rows) || data.rows.length>8000 ||
          !Number.isFinite(observed)||observed>now||now-observed>=maxStockAge)throw Error('Stale stock');
        const rows=new Map();
        for(const row of data.rows) {
          const lot=row?.lot;
          if(typeof lot!=='string'||!/^\d{4,15}$/.test(lot))throw Error('Invalid lot');
          if(rows.has(lot)){rows.set(lot,null);continue;}
          const valid=typeof row.no==='string'&&row.no.length>0&&row.no.length<=64&&
            typeof row.color==='string'&&row.color.length<=80&&['New','Used'].includes(row.cond)&&
            Number.isSafeInteger(row.qty)&&row.qty>0&&Number.isSafeInteger(row.cents)&&row.cents>0;
          rows.set(lot,valid?row:null);
        }
        exactStock={rows,observed,expires:observed+maxStockAge};exactState='ready';
      }).catch(()=>{exactState='failed';}).finally(()=>{exactRequest=null;});
    return exactRequest;
  }
  function stockFor(item) {
    const prior={color:item.color||'',cond:item.cond||''};
    const row=exactStock && Date.now()<exactStock.expires ? exactStock.rows.get(String(item.lot)) : null;
    if(row && row.lot===String(item.lot) && row.no===String(item.no) && (!prior.cond||row.cond===prior.cond) && (!prior.color||row.color===prior.color)) {
      return {color:row.color,cond:row.cond,stockLimit:row.qty,stockState:'exact',unitCents:row.cents,observed:exactStock.observed};
    }
    return {color:prior.color,cond:prior.cond,stockLimit:null,stockState:exactState==='checking'?'checking':'unverified'};
  }
  const stockStamp=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});

  const status = document.getElementById('cart-action-status');
  const announce = message => { if(status)status.textContent=message; };
  function sameRow(item, node) {
    return node && String(item.lot)===node.dataset.cartLot && String(item.no)===node.dataset.cartNo;
  }

  const reserveMailto = (items) => {
    const lines = items.map((i) =>
      '- ' + i.name + ' (' + i.no + ') x' + i.qty + '  ' + STORE_URL + '?itemID=' + i.lot);
    const body = 'Hi Piece Pavilion,\n\nPlease reserve my cart:\n\n' + lines.join('\n') +
      '\n\nMy BrickLink username:\n\nWhen I plan to check out:\n\nThanks!';
    return 'mailto:piecepavilion@gmail.com?subject=' + encodeURIComponent('Reserve My Cart') +
      '&body=' + encodeURIComponent(body);
  };

  let renderedCartMarkup=null;
  // Keep rows interactive, but wait for the initial clearance/stock reconciliation
  // before displaying a numeric estimate. Otherwise the base stock price briefly
  // replaces an active clearance price while the offers request is still in flight.
  let pricingReady=false;
  let pricingCycle=0;
  const render = (preferred=null) => {
    const focused=document.activeElement;
    const row=focused?.closest?.('[data-cart-lot]');
    const action=focused?.dataset?.cartAction;
    const items = cart.read();
    if (!items.length) {
      const emptyMarkup=
        '<div class="cart-empty"><div class="big">🧱</div>' +
        '<p>Your cart is empty &mdash; let’s fix that.</p><br>' +
        '<a class="btn-primary" href="/#featured">Browse the Store &rarr;</a></div>';
      if(emptyMarkup===renderedCartMarkup) return;
      cartRoot.innerHTML=renderedCartMarkup=emptyMarkup;
      if(preferred || row)cartRoot.querySelector('.cart-empty a')?.focus({preventScroll:true});
      return;
    }
    let totalCents=0;
    const rows = items.map((i, idx) => {
      const {color,cond,stockLimit,stockState,unitCents,observed} = stockFor(i);
      const lineCents=pricingReady ? cart.estimatedCents(i,unitCents)*i.qty : null;
      if(lineCents!==null)totalCents+=lineCents;
      const stockText = stockState==='checking' ? 'Checking the inventory snapshot…'
        : stockState==='absent' || stockLimit===null ? 'Stock couldn’t be verified. Check BrickLink before adding more.'
        : stockLimit===0 ? 'Not available in our inventory snapshot'
        : i.qty>stockLimit ? 'Only '+stockLimit+' shown in stock. Lower the quantity.'
        : stockLimit+' shown in stock as of '+stockStamp.format(observed);
      return '<div class="cart-row" data-cart-lot="' + escapeText(i.lot) +
        '" data-cart-no="' + escapeText(i.no) + '">' +
        '<img src="' + escapeText(i.img) + '" alt="" loading="lazy" />' +
        '<div class="cart-row-info"><h4>' + escapeText(i.name||i.no) + '</h4>' +
        '<span class="cart-row-id">' + escapeText([i.no,color,cond].filter(Boolean).join(' · ')) + '</span>' +
        '<small class="cart-row-id" id="cart-stock-' + idx + '" style="display:block">' + escapeText(stockText) + '</small>' +
        '<button class="cart-save-wish" type="button" data-cart-action="wish">Save to wishlist</button></div>' +
        '<span class="cart-qty" role="group" aria-label="Quantity for ' + escapeText(i.name||i.no) + '">' +
        '<button type="button" data-cart-action="less" aria-label="' + (i.qty===1?'Remove last one':'Decrease quantity') + '">&minus;</button>' +
        '<span data-cart-quantity data-cart-action="quantity" tabindex="-1" aria-label="Quantity: ' + i.qty + '">' + i.qty + '</span>' +
        '<button type="button" data-cart-action="more" aria-label="Increase quantity" aria-describedby="cart-stock-' + idx + '"' +
        (stockLimit===null||i.qty>=stockLimit?' disabled':'') + '>+</button></span>' +
        '<span class="cart-row-price"'+(lineCents===null?' aria-label="Checking price"':'')+'>' + (lineCents===null?'Checking price…':money(lineCents/100)) + '</span>' +
        '<a class="cart-bl-link" href="' + STORE_URL + '?itemID=' + encodeURIComponent(i.lot) + '" target="_blank" rel="noopener">Open on BrickLink ↗</a>' +
        '<button type="button" class="cart-remove" data-cart-action="remove" aria-label="Remove ' + escapeText(i.name||i.no) + '" title="Remove item">&times;</button>' +
      '</div>';
    }).join('');

    const markup=rows +
      '<div class="cart-summary"><span>' + items.length + ' item' + (items.length > 1 ? 's' : '') +
      '</span><span class="total" role="status">' + (pricingReady?money(totalCents/100):'Checking total…') + '</span></div>' +
      '<div class="cart-checkout">' +
        '<h3>Ready to check out?</h3>' +
        '<p>Open each item on BrickLink. Enter the quantity you want and check available stock before adding it there. Review shipping and the final total before paying on BrickLink.</p>' +
        '<a class="btn-primary" href="' + STORE_URL + '?p=PiecePavilion#/cart" target="_blank" rel="noopener">Open My BrickLink Cart →</a>' +
        '<div class="or-divider">or</div>' +
        '<h3>Not ready yet? We’ll hold everything.</h3>' +
        '<p>Send us this cart and we’ll reserve every item with your name on it — free, no deposit. <strong>We hold reserved items for up to 2 weeks</strong>; after that they go back on the shelf. Check out any time within your hold. (<a href="/blog/how-to-reserve-lego/" style="color:var(--red);font-weight:700;">How reserving works</a>)</p>' +
        '<a class="btn-secondary" id="reserve-cart" href="' + reserveMailto(items) + '">Reserve This Cart →</a>' +
      '</div>' +
      '<button type="button" class="cart-clear" id="cart-clear">Empty cart</button>';
    if(markup===renderedCartMarkup) return;
    cartRoot.innerHTML=renderedCartMarkup=markup;
    if(preferred || row) {
      const anchor = preferred || {row,action};
      const matching = Array.from(cartRoot.querySelectorAll('[data-cart-lot]')).find(next=>
        next.dataset.cartLot===anchor.row?.dataset.cartLot && next.dataset.cartNo===anchor.row?.dataset.cartNo);
      const buttons = matching ? Array.from(matching.querySelectorAll('button[data-cart-action]')) : [];
      const same = buttons.find(button=>button.dataset.cartAction===anchor.action&&!button.disabled);
      const quantity=(anchor.action==='more'||anchor.action==='quantity') && matching?.querySelector('[data-cart-quantity]');
      (same||quantity||buttons.find(button=>button.dataset.cartAction==='less')||
        cartRoot.querySelector('[data-cart-action="less"]'))?.focus({preventScroll:true});
    }
  };

  cartRoot.addEventListener('click', (e) => {
    const button=e.target.closest('button[data-cart-action]');
    const items=cart.read();
    if(button) {
      if(button.disabled) return;
      const row=button.closest('[data-cart-lot]');
      const action=button.dataset.cartAction;
      const idx=items.findIndex(item=>sameRow(item,row));
      if(idx<0) {render({row,action});return;}
      const item=items[idx], name=item.name||item.no;
      if(action==='wish') {
        window.dispatchEvent(new CustomEvent('pp:cart-wish-save', {detail:item}));
        return;
      }
      let message;
      if(action==='remove' || (action==='less' && item.qty===1)) {
        items.splice(idx,1);
        message=name+' removed from your cart.';
      } else if(action==='less') {
        item.qty-=1;
        message=name+': quantity '+item.qty+'.';
      } else if(action==='more') {
        const limit=stockFor(item).stockLimit;
        if(limit===null || item.qty>=limit) {
          render({row,action});
          announce(limit===null?'Couldn’t verify stock. Open this item on BrickLink to check.':'No more shown in stock.');
          return;
        }
        item.qty+=1;
        message=name+': quantity '+item.qty+'.';
      } else return;
      try {cart.write(items);render({row,action});announce(message);}
      catch (_) {announce('Couldn’t save the change. Try again.');}
      return;
    }
    if (e.target.closest('#cart-clear')) {
      try {cart.write([]);render({});announce('Cart emptied.');}
      catch (_) {announce('Couldn’t empty the cart. Try again.');}
      return;
    }
    const bl = e.target.closest('.cart-bl-link');
    if (bl) {
      bl.classList.add('clicked');
      bl.textContent = 'Opened ✓';
      if (typeof gtag === 'function') gtag('event', 'cart_bricklink_click', { link_url: bl.href });
    }
    if (e.target.closest('#reserve-cart') && typeof gtag === 'function') {
      gtag('event', 'cart_reserve_click', { items: cartGet().length });
    }
  });

  function refreshCartStock(force=false) {
    const cycle=++pricingCycle;
    if(cart.read().length) {
      if(force)pricingReady=false;
      const refresh=[cart.loadSnapshot(force),loadExactStock(force),cart.loadOffers(force)];
      // Stock may arrive first; use it for quantity checks without showing an
      // unreconciled price. Failed feeds still settle, restoring estimates with
      // the existing BrickLink confirmation guidance instead of hanging.
      refresh.forEach(request=>request.then(()=>render()));
      Promise.allSettled(refresh).then(()=>{
        if(cycle!==pricingCycle)return;
        pricingReady=true;
        render();
      });
    } else pricingReady=false;
    render();
  }
  refreshCartStock();
  // Refresh independently of the inventory snapshot, including when an open cart crosses an expiry.
  function refreshOffers() {
    if(!document.hidden&&cart.read().length) {
      cart.loadOffers().then(()=>render());
      loadExactStock().then(()=>render());
    }
  }
  setInterval(refreshOffers,15000);
  document.addEventListener('visibilitychange',refreshOffers);
  window.addEventListener('storage',e=>{if(e.key===cart.key||e.key===null)refreshCartStock();});
  window.addEventListener('pageshow',e=>{if(e.persisted)refreshCartStock(true);});
}

// ===== HERO US MAP (real-outline SVG, colored by order counts) =====
// Counts come from the #state-data JSON island (refreshed daily by
// build_state_map.py). The SVG (public-domain Wikimedia US map) is fetched
// and inlined so each state path is styleable + clickable.
const STATE_NAMES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California',
  CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
  KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi',
  MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire',
  NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina',
  ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee',
  TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
  WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming'
};

const usMap = document.getElementById('us-map');
if (usMap) {
  let counts = {};
  try { counts = JSON.parse(document.getElementById('state-data').textContent) || {}; } catch (e) { /* empty */ }

  fetch('/us-map.svg').then((r) => r.text()).then((svg) => {
    usMap.innerHTML = svg;

    const tooltip = document.createElement('div');
    tooltip.className = 'state-tooltip';
    tooltip.hidden = true;
    usMap.appendChild(tooltip);

    const showTip = (el, code) => {
      const n = counts[code] || 0;
      tooltip.textContent = n > 0
        ? STATE_NAMES[code] + ' — ' + n + (n === 1 ? ' order' : ' orders')
        : STATE_NAMES[code] + ' — nothing yet, be the first!';
      tooltip.hidden = false;
      const r = el.getBoundingClientRect();
      const host = usMap.getBoundingClientRect();
      tooltip.style.left = (r.left - host.left + r.width / 2) + 'px';
      tooltip.style.top = (r.top - host.top) + 'px';
    };
    const hideTip = () => { tooltip.hidden = true; };

    Object.keys(STATE_NAMES).forEach((code) => {
      // some states are drawn with multiple paths (MI peninsulas, HI islands)
      usMap.querySelectorAll('g.state path.' + code.toLowerCase()).forEach((el) => {
        if ((counts[code] || 0) > 0) el.classList.add('sold');
        el.addEventListener('mouseenter', () => showTip(el, code));
        el.addEventListener('mouseleave', hideTip);
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          tooltip.hidden ? showTip(el, code) : hideTip();
        });
      });
    });
    document.addEventListener('click', (e) => {
      if (!usMap.contains(e.target)) hideTip();
    });
  }).catch(() => { /* map is decorative — fail quietly */ });
}

// ===== HOMEPAGE WELCOME EFFECT =====
// Fires on each homepage load as a confetti burst.
// Switches to flying bats during Halloween week — rules:
//   - 2026 only:  Oct 29 through Nov 1 at 00:00 local
//   - 2027+:      Oct 20 through Nov 1 at 06:00 local
// Winter 2026–27 → mini snowflakes. Otherwise → original confetti.
(function () {
  if (!document.getElementById('hero')) return;                 // homepage only
  const forced     = /[?&](confetti|bats)/.test(location.search);
  const forceBats  = /[?&]bats/.test(location.search);
  const forceConfetti = /[?&]confetti/.test(location.search) && !forceBats;
  // Keep confetti on every homepage load, respecting the OS-level
  // "reduced motion" accessibility preference.
  if (!forced && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  function isHalloweenWindow(now) {
    const y = now.getFullYear();
    let start, end;
    if (y === 2026) {
      start = new Date(2026, 9, 28, 0, 0, 0);   // Oct 28 2026 00:00 local -- bats all day today
      end   = new Date(2026, 10, 1, 0, 0, 0);   // Nov 1  2026 00:00 local
    } else {
      start = new Date(y, 9, 20, 0, 0, 0);      // Oct 20 YY   00:00 local
      end   = new Date(y, 10, 1, 6, 0, 0);      // Nov 1  YY   06:00 local
    }
    return now >= start && now < end;
  }

  const halloween = forceBats || (!forceConfetti && isHalloweenWindow(new Date()));
  // Midnight Eastern on March 20 restores the original confetti automatically.
  const winterSnowflakes = !halloween && !forceConfetti && Date.now() < Date.parse('2027-03-20T04:00:00Z');

  const cv = document.createElement('canvas');
  cv.className = 'confetti-canvas';
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  cv.width  = window.innerWidth  * dpr;
  cv.height = window.innerHeight * dpr;

  // Fire confetti immediately on page load.
  {
    if (halloween) runBats(ctx, cv, dpr);
    else           runConfetti(ctx, cv, dpr);
  }

  function runConfetti(ctx, cv, dpr) {
    // Halloween colors (orange + black + purple) inside the Halloween window
    // so even if the bats fail for some reason, the fallback still feels festive.
    const insideHalloween = halloween || isHalloweenWindow(new Date());
    const COLORS = insideHalloween
      ? ['#ff6600', '#000000', '#7c3aed', '#ff8c1a', '#1a1a1a', '#ffce00']
      : ['#e3000b', '#ffce00', '#0057a8', '#1a8a3c', '#ff6600', '#ffffff'];
    // --- Confetti particles. Rectangles with rotation, fall with gravity. ---
    const parts = [];
    for (let i = 0; i < 180; i++) {
      parts.push({
        x: Math.random() * cv.width,
        y: -(Math.random() * 0.25 + 0.02) * cv.height,
        vx: (Math.random() - 0.5) * 5 * dpr,
        vy: (4 + Math.random() * 6) * dpr,
        w: (5 + Math.random() * 6) * dpr,
        h: (8 + Math.random() * 10) * dpr,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.25,
        color: COLORS[(Math.random() * COLORS.length) | 0],
      });
    }
    const t0 = performance.now();
    const DURATION = winterSnowflakes ? 5500 : 5000;
    (function frame(t) {
      const now = t || performance.now();
      const elapsed = now - t0;
      ctx.clearRect(0, 0, cv.width, cv.height);
      const fade = elapsed > DURATION - 800 ? Math.max(0, (DURATION - elapsed) / 800) : 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = fade;
      // --- Draw confetti rectangles. ---
      ctx.globalAlpha = fade;
      for (const p of parts) {
        p.x += p.vx;  p.y += p.vy;
        p.vy += 0.06 * dpr;
        p.vx *= 0.995;
        p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (winterSnowflakes) {
          const r = p.w * 0.69;
          ctx.strokeStyle = '#3984c1';
          ctx.lineWidth = 1.2 * dpr;
          ctx.lineCap = 'round';
          ctx.beginPath();
          for (let arm = 0; arm < 6; arm++) {
            ctx.moveTo(0, 0);
            ctx.lineTo(0, -r);
            ctx.moveTo(-r * 0.27, -r * 0.76);
            ctx.lineTo(0, -r * 0.50);
            ctx.lineTo(r * 0.27, -r * 0.76);
            ctx.rotate(Math.PI / 3);
          }
          ctx.stroke();
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }
      if (elapsed < DURATION) requestAnimationFrame(frame);
      else cv.remove();
    })(t0);
  }

  function runBats(ctx, cv, dpr) {
    // Little SVG-ish bat silhouettes flying across the top portion of the
    // screen, flapping their wings. Spookier than confetti but not harsh —
    // dark grey/black on a light background, no screen-wide flash.
    const bats = [];
    const N = 36;    // lots of bats, higher density + bigger silhouettes
    for (let i = 0; i < N; i++) {
      const dir = Math.random() < 0.5 ? 1 : -1;   // flying left-to-right or right-to-left
      bats.push({
        x: dir === 1 ? -60 * dpr - Math.random() * cv.width : cv.width + Math.random() * cv.width * 0.5,
        y: (0.05 + Math.random() * 0.7) * cv.height,         // spread across more of the viewport
        vx: (1.4 + Math.random() * 2.2) * dpr * dir,
        vy: (Math.random() - 0.5) * 0.5 * dpr,
        size: (26 + Math.random() * 28) * dpr,               // bigger silhouettes
        flap: Math.random() * Math.PI * 2,
        flapSpeed: 0.18 + Math.random() * 0.08,
        wobble: Math.random() * 100,
        shade: 12 + Math.floor(Math.random() * 24),          // darker so they pop
      });
    }

    function drawBat(ctx, b) {
      const s = b.size;
      const flap = Math.sin(b.flap);           // -1 .. 1
      const wingLift = flap * s * 0.35;        // wings up/down
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(b.vx > 0 ? 1 : -1, 1);         // flip for direction
      ctx.fillStyle = 'rgba(' + b.shade + ',' + b.shade + ',' + (b.shade + 10) + ',0.92)';
      // body — small ellipse
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.14, s * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      // head
      ctx.beginPath();
      ctx.arc(0, -s * 0.22, s * 0.12, 0, Math.PI * 2);
      ctx.fill();
      // pointy ears
      ctx.beginPath();
      ctx.moveTo(-s * 0.09, -s * 0.3);
      ctx.lineTo(-s * 0.12, -s * 0.44);
      ctx.lineTo(-s * 0.04, -s * 0.34);
      ctx.closePath();
      ctx.moveTo(s * 0.09, -s * 0.3);
      ctx.lineTo(s * 0.12, -s * 0.44);
      ctx.lineTo(s * 0.04, -s * 0.34);
      ctx.closePath();
      ctx.fill();
      // wings — scalloped shapes that extend out from the body, with flap
      // We draw each wing as a 3-scallop bezier curve
      const wy = -s * 0.08;
      // left wing
      ctx.beginPath();
      ctx.moveTo(-s * 0.1, wy);
      ctx.quadraticCurveTo(-s * 0.45, wy - wingLift, -s * 0.9, wy + s * 0.1 - wingLift * 0.6);
      ctx.quadraticCurveTo(-s * 0.65, wy + s * 0.25, -s * 0.5, wy + s * 0.15);
      ctx.quadraticCurveTo(-s * 0.35, wy + s * 0.3, -s * 0.22, wy + s * 0.14);
      ctx.quadraticCurveTo(-s * 0.14, wy + s * 0.22, -s * 0.1, wy + s * 0.08);
      ctx.closePath();
      ctx.fill();
      // right wing (mirror)
      ctx.beginPath();
      ctx.moveTo(s * 0.1, wy);
      ctx.quadraticCurveTo(s * 0.45, wy - wingLift, s * 0.9, wy + s * 0.1 - wingLift * 0.6);
      ctx.quadraticCurveTo(s * 0.65, wy + s * 0.25, s * 0.5, wy + s * 0.15);
      ctx.quadraticCurveTo(s * 0.35, wy + s * 0.3, s * 0.22, wy + s * 0.14);
      ctx.quadraticCurveTo(s * 0.14, wy + s * 0.22, s * 0.1, wy + s * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const t0 = performance.now();
    const DURATION = 10000;    // longer so staff see the swarm properly
    (function frame(t) {
      const now = t || performance.now();
      const elapsed = now - t0;
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.globalAlpha = elapsed > DURATION - 1500 ? Math.max(0, (DURATION - elapsed) / 1500) : 1;
      for (const b of bats) {
        b.wobble += 0.03;
        b.x += b.vx;
        b.y += b.vy + Math.sin(b.wobble) * 0.6 * dpr;
        b.flap += b.flapSpeed;
        drawBat(ctx, b);
        // wrap around horizontally so bats keep crossing until fade
        if (b.vx > 0 && b.x > cv.width + 60 * dpr) b.x = -60 * dpr;
        if (b.vx < 0 && b.x < -60 * dpr) b.x = cv.width + 60 * dpr;
      }
      if (elapsed < DURATION) requestAnimationFrame(frame);
      else cv.remove();
    })(t0);
  }
})();

// ===== HERO PRODUCT CAROUSEL (sliding, arrows, dots, swipe, 5s auto) =====
const heroCarousel = document.getElementById('hero-carousel');
if (heroCarousel) {
  const track = heroCarousel.querySelector('.hero-track');
  const cards = track.querySelectorAll('.hero-card');
  const dots = heroCarousel.querySelectorAll('.hero-dots .dot');
  let idx = 0;
  let timer = null;

  const render = () => {
    track.style.transform = 'translateX(-' + (idx * 100) + '%)';
    dots.forEach((d, i) => d.classList.toggle('active', i === idx));
  };
  const go = (i) => { idx = (i + cards.length) % cards.length; render(); };
  // manual navigation resets the clock so the slide you picked stays put
  const restart = () => { clearInterval(timer); timer = setInterval(() => go(idx + 1), 5000); };

  const prev = heroCarousel.querySelector('.hero-arrow.prev');
  const next = heroCarousel.querySelector('.hero-arrow.next');
  if (prev) prev.addEventListener('click', () => { go(idx - 1); restart(); });
  if (next) next.addEventListener('click', () => { go(idx + 1); restart(); });
  dots.forEach((d, i) => d.addEventListener('click', () => { go(i); restart(); }));

  // touch swipe
  let touchX = null;
  heroCarousel.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  heroCarousel.addEventListener('touchend', (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 40) { go(idx + (dx < 0 ? 1 : -1)); restart(); }
    touchX = null;
  }, { passive: true });

  if (cards.length > 1) restart();
}

// ===== HEADER "SHOP" DROPDOWN (click to toggle) =====
const navDropdown = document.querySelector('.nav-dropdown');
if (navDropdown) {
  const navToggle = navDropdown.querySelector('.nav-dropdown-toggle');
  navToggle.setAttribute('aria-haspopup', 'true');
  navToggle.setAttribute('aria-expanded', 'false');

  const closeDropdown = () => {
    navDropdown.classList.remove('open');
    navToggle.setAttribute('aria-expanded', 'false');
  };

  navToggle.addEventListener('click', (e) => {
    e.preventDefault();
    const open = navDropdown.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  // close after picking a category
  navDropdown.querySelectorAll('.nav-dropdown-menu a').forEach(a => {
    a.addEventListener('click', closeDropdown);
  });

  // close on outside click or Escape
  document.addEventListener('click', (e) => {
    if (!navDropdown.contains(e.target)) closeDropdown();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeDropdown();
  });
}

/* ---------- Viewer counter ----------
 * Shows a running total of pageviews in the header badge. One hit per
 * browser-session so a refresh storm doesn't inflate it. Backed by
 * abacus.jasoncameron.dev — zero-config free Cloudflare Worker; the
 * namespace keys the counter to our site.
 */
(async function viewerCounter() {
  if (window.frameElement?.dataset.ppStaffLivePreview === 'true') return;
  const el = document.getElementById('viewer-count');
  if (!el) return;

  const STORAGE_KEY = 'pp-viewer-count-cached';
  const SESSION_KEY = 'pp-viewer-counted-this-session';
  const ENDPOINT_HIT = 'https://abacus.jasoncameron.dev/hit/piecepavilion.com/views';
  const ENDPOINT_GET = 'https://abacus.jasoncameron.dev/get/piecepavilion.com/views';

  // Show the last cached count instantly so the badge isn't a long em-dash.
  try {
    const cached = localStorage.getItem(STORAGE_KEY);
    if (cached) el.textContent = Number(cached).toLocaleString();
  } catch (_) {}

  // Only increment once per browser session (prevents refresh-pumping).
  let counted = false;
  try { counted = sessionStorage.getItem(SESSION_KEY) === '1'; } catch (_) {}

  try {
    const r = await fetch(counted ? ENDPOINT_GET : ENDPOINT_HIT, { cache: 'no-store' });
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json();
    const n = Number(j.value);
    if (!Number.isNaN(n)) {
      el.textContent = n.toLocaleString();
      try {
        localStorage.setItem(STORAGE_KEY, String(n));
        if (!counted) sessionStorage.setItem(SESSION_KEY, '1');
      } catch (_) {}
    }
  } catch (_) {
    // Offline or counter service down — leave the cached number in place.
  }
})();

/* ---------- Blog post per-post color + scroll-to-top button ----------
   On any page that has a .blog-article, hash the URL slug into a hue so
   each blog post picks its own color-coded cover band for the title.
   Also inject a floating "scroll to top" button that fades in after 400px.
*/
(function blogPostCover() {
  const article = document.querySelector('.blog-article');
  if (!article) return;
  // simple hash: sum char codes, mod 360
  const slug = (location.pathname.replace(/\/+$/, '').split('/').pop() || 'home');
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  const hue = h % 360;
  article.style.setProperty('--post-hue', String(hue));
})();

(function scrollTopButton() {
  if (document.querySelector('.scroll-top-btn')) return;
  const btn = document.createElement('button');
  btn.className = 'scroll-top-btn';
  btn.setAttribute('aria-label', 'Back to top');
  btn.innerHTML = '&uarr;';
  document.body.appendChild(btn);
  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      btn.classList.toggle('visible', window.scrollY > 400);
      ticking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();




/* Reactions load on public blog cards and articles, never staff previews. */
(function loadBlogHearts() {
  var article = /^\/blog\/[a-z0-9]+(?:-[a-z0-9]+)*\/(?:index\.html)?$/.test(location.pathname) && document.querySelector('.blog-article');
  var listing = /^\/blog\/(?:index\.html)?$/.test(location.pathname) && document.querySelector('.blog-cards');
  if ((!article && !listing) || document.querySelector('script[data-blog-hearts]')) return;
  var style = document.createElement('link');
  style.rel = 'stylesheet'; style.href = '/blog/hearts.css?v=20261109b';
  document.head.appendChild(style);
  var script = document.createElement('script');
  script.src = '/blog/hearts.js?v=20261109b'; script.defer = true;
  script.dataset.blogHearts = 'true'; document.head.appendChild(script);
})();

// Exact retail inventory on public Parts Database search and encyclopedia pages.
// The same already-public Finder snapshot is the only source; no Staff data.
(function partStock() {
  'use strict';
  const path = location.pathname.match(/^\/parts(?:\/([^/]+))?\/?(?:index\.html)?$/i);
  if (!path) return;
  const STORE = 'https://store.bricklink.com/PiecePavilion';
  const clean = (value, max = 140) => String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
  const key = value => clean(value, 60).toLowerCase();
  const lotId = row => clean(row && row.lot, 24);
  const node = (tag, text, cls) => {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (cls) element.className = cls;
    return element;
  };
  let snapshot;
  function load() {
    if (!snapshot) snapshot = fetch('/finder-data.json?t=' + Date.now(), { cache: 'no-store' })
      .then(response => {
        if (!response.ok) throw new Error('Inventory snapshot unavailable');
        return response.json();
      })
      .then(data => {
        if (!Array.isArray(data?.items) || data.items.length === 0 || Number(data.count) !== data.items.length) {
          throw new Error('Unexpected inventory snapshot');
        }
        return data.items.filter(row => row && typeof row === 'object');
      });
    return snapshot;
  }
  function exactRows(no, items) {
    const match = key(no);
    if (!match || !Array.isArray(items)) return [];
    const known = new Set();
    return items.filter(row => {
      const id = lotId(row);
      if (row.type !== 'PART' || key(row.no) !== match || !/^\d{1,20}$/.test(id)
          || !Number.isInteger(Number(row.qty)) || Number(row.qty) <= 0 || known.has(id)) return false;
      known.add(id);
      return true;
    }).sort((a, b) => clean(a.color).localeCompare(clean(b.color)) || clean(a.cond).localeCompare(clean(b.cond)) || Number(a.price) - Number(b.price));
  }
  function listingLink(row, label = 'View on BrickLink ↗') {
    const id = lotId(row);
    if (!/^\d{1,20}$/.test(id)) return null;
    const a = node('a', label, 'pp-stock-lot');
    a.href = STORE + '?itemID=' + id;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  function list(rows, partName) {
    const ul = node('ul', '', 'pp-stock-list');
    rows.forEach(row => {
      const color = clean(row.color) || 'Color not specified';
      const condition = clean(row.cond) || 'Condition not specified';
      const qty = Number(row.qty);
      const price = Number(row.price);
      const li = node('li');
      const info = node('div', '', 'pp-stock-info');
      info.append(node('strong', color), node('span', condition + ' · Qty ' + qty + (row.price !== null && row.price !== '' && Number.isFinite(price) ? ' · $' + price.toFixed(2) + ' each' : '')));
      const a = listingLink(row);
      a.setAttribute('aria-label', 'View ' + color + ', ' + condition + ' ' + partName + ' on BrickLink');
      li.append(info, a);
      ul.appendChild(li);
    });
    return ul;
  }
  function render(container, part, items, status) {
    const rows = exactRows(part.no, items);
    const name = clean(part.name) || ('part ' + clean(part.no));
    const header = node('div', '', 'pp-stock-heading');
    const heading = node('h2', 'In Our Store');
    header.append(heading);
    const idLine = node('p', name + (part.no && key(name) !== key('part ' + part.no) ? ' · Part ' + clean(part.no) : ''), 'pp-stock-id');
    const message = node('p', status === 'loading' ? 'Checking the latest BrickLink inventory snapshot…'
      : status !== 'loaded' ? 'We couldn’t check stock right now. Check BrickLink directly.'
      : rows.length ? 'From our latest BrickLink inventory snapshot. Check the listing for current stock and price.'
      : 'No listings for this exact part in our latest BrickLink inventory snapshot.', 'pp-stock-note');
    if (status !== 'loaded') message.setAttribute('role', 'status');
    container.className = 'pp-stock-box';
    container.replaceChildren(header, idLine, message);
    if (rows.length) {
      container.appendChild(list(rows.slice(0, 6), name));
      if (rows.length > 6) {
        const more = node('details');
        more.append(node('summary', 'Show ' + (rows.length - 6) + ' more BrickLink listings'), list(rows.slice(6), name));
        container.appendChild(more);
      }
    } else if (status !== 'loading') {
      const a = node('a', 'Browse our BrickLink store ↗', 'pp-stock-lot');
      a.href = STORE + '?p=PiecePavilion#/shop';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      container.appendChild(a);
    }
    container.hidden = false;
  }
  const style = node('style');
  style.textContent = '.pp-stock-box{margin:16px 0 22px;padding:clamp(14px,3vw,22px);background:#f7faf8;border:1px solid #cbded2;border-radius:14px;color:#1e2a21}.pp-stock-box[hidden]{display:none}.pp-stock-heading{display:flex;align-items:center;justify-content:space-between;gap:8px 16px;flex-wrap:wrap}.pp-stock-heading h2{margin:0!important;color:#173e24;font-size:clamp(1.2rem,2.4vw,1.55rem);line-height:1.2}.pp-stock-id{font-weight:800;margin:6px 0 0!important;overflow-wrap:anywhere}.pp-stock-note{font-size:.88rem;color:#485a50;margin:6px 0 10px!important}.pp-stock-lot{display:inline-flex;align-items:center;min-height:44px;font-size:.86rem;font-weight:800;text-underline-offset:3px;color:#17452a;max-width:100%}.pp-stock-actions{display:flex;flex-wrap:wrap;gap:0 10px;align-items:center}.pp-stock-list{list-style:none!important;margin:0!important;padding:0!important;display:grid;gap:5px}.pp-stock-list li{display:flex;flex-wrap:wrap;gap:0 12px;align-items:center;justify-content:space-between;margin:0!important;padding:4px 10px!important;background:#fff;border-radius:8px}.pp-stock-info{display:flex;flex-direction:column;overflow-wrap:anywhere}.pp-stock-info span{color:#485a50;font-size:.84rem}.pp-stock-box summary{min-height:44px;line-height:44px;cursor:pointer;font-weight:800;font-size:.86rem}';
  document.head.appendChild(style);
  window.ppPartStock = { load, render, listingLink };
  const article = document.querySelector('.part-hero');
  if (!article || !path[1] || !/^[a-z\d][a-z\d_*-]{0,49}$/i.test(path[1])) return;
  const part = { no: path[1], name: article.querySelector('.part-official strong')?.textContent || article.querySelector('.part-nick')?.textContent || '' };
  const oldBox = document.querySelector('.stock-box');
  const box = node('section');
  if (oldBox) oldBox.replaceWith(box);
  else (document.querySelector('.fact-grid') || article).after(box);
  article.querySelectorAll('.part-tag').forEach(tag => {
    if (/^(in stock|not in stock|out of stock)$/i.test(tag.textContent.trim())) tag.remove();
  });
  render(box, part, [], 'loading');
  load().then(rows => render(box, part, rows, 'loaded')).catch(() => render(box, part, [], 'error'));
})();

/* Keep older part and category pages on the shared public navigation. */
(()=>{const boot=()=>{if(!document.querySelector('#site-header .header-inner')||document.documentElement.dataset.ppPublicNavigation||document.querySelector('script[src*="/public-navigation.js"]')||document.body.classList.contains('pp-embedded')||location.pathname.startsWith('/employees/'))return;const s=document.createElement('script');s.src='/public-navigation.js?v=20261229-lego101';s.dataset.ppPublicMenu='';document.head.append(s);};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();})();
