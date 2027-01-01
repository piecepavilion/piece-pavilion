/* Reusable homepage countdown. Published configuration only; carousel is retained. */
(function () {
  'use strict';
  var box = document.getElementById('homepage-countdown');
  var carousel = document.getElementById('hero-carousel');
  var newsBox = document.getElementById('homepage-breaking-news');
  var countdownConfig = null, newsConfig = null;
  if (!box || !carousel) return;
  var clock = box.querySelector('[data-countdown-clock]');
  var title = box.querySelector('[data-countdown-title]');
  var message = box.querySelector('[data-countdown-message]');
  var target = box.querySelector('[data-countdown-target]');
  var status = box.querySelector('[data-countdown-status]');
  var confetti = box.querySelector('[data-countdown-confetti]');
  // This one campaign only: the exact sale end and title must match.
  var saleEnd = Date.parse('2027-01-01T16:46:00Z');
  function isWinterSale(config) {
    return !!config && [saleEnd, Date.parse('2027-01-01T17:00:00Z'), Date.parse('2027-01-01T18:00:00Z'), Date.parse('2027-01-02T17:00:00Z')].includes(Date.parse(config.endsAt)) &&
      /^bricking into 2027 sale[!\s]*$/i.test((config.title || '').trim());
  }
  // New Year's Eve only. Keep the staff-published sale configuration intact.
  // Celebrate midnight Eastern through noon; then restore the unchanged sale card.
  var newYearStart = Date.parse('2026-12-31T05:00:00Z');
  var newYearCelebrationEnd = Date.parse('2027-01-01T17:00:00Z');
  var newYearConfig = {
    enabled: true,
    endsAt: '2027-01-01T05:00:00Z',
    timeZone: 'America/New_York',
    title: 'Countdown to 2027 & LEGO Releases',
    message: 'New year, new LEGO sets!',
    linkLabel: 'Explore January releases →',
    linkUrl: 'https://piecepavilion.com/blog/coming-soon/',
    afterTitle: 'Happy New Year 2027!',
    afterMessage: 'Celebrate the new year and discover the new LEGO releases!',
    afterLinkLabel: 'Explore January releases →',
    afterLinkUrl: 'https://piecepavilion.com/blog/coming-soon/',
    heartsEnabled: false,
    confettiEnabled: false
  };
  function newYearActive(config, now) {
    return !!config && config.enabled === true && isWinterSale(config) &&
      now >= newYearStart && now < newYearCelebrationEnd;
  }
  // Recurring New Year display starts in December 2027, independent of any
  // staff sale. New York is in EST (UTC-05) on every one of these winter dates.
  // Preserve the one-off 2026 campaign and its shorter celebration above.
  var annualNewYearConfigs = new Map();
  function annualNewYear(now) {
    var year = new Date(now).getUTCFullYear();
    var season = now < Date.UTC(year, 0, 3, 5) ? year - 1 : year;
    if (season < 2027 || now < Date.UTC(season, 11, 31, 3) ||
        now >= Date.UTC(season + 1, 0, 3, 5)) return null;
    var incomingYear = season + 1;
    if (!annualNewYearConfigs.has(incomingYear)) {
      annualNewYearConfigs.set(incomingYear, Object.assign({}, newYearConfig, {
        endsAt: new Date(Date.UTC(incomingYear, 0, 1, 5)).toISOString(),
        title: 'Countdown to ' + incomingYear + ' & LEGO Releases',
        afterTitle: 'Happy New Year ' + incomingYear + '!'
      }));
    }
    return annualNewYearConfigs.get(incomingYear);
  }
  function scheduledNewYear(now) {
    // The owner has ended the one-off 2026/27 display; retain future annual scheduling.
    return annualNewYear(now);
  }
  function isNewYearDisplay(config) {
    return !!config && (config === newYearConfig ||
      Array.from(annualNewYearConfigs.values()).includes(config));
  }
  var saleLabel = document.createElement('p');
  saleLabel.className = 'countdown-winter-sale-label';
  saleLabel.textContent = '10% OFF NEW · 20% OFF USED';
  saleLabel.hidden = true;
  clock.insertAdjacentElement('afterend', saleLabel);
  var newYearSale = document.createElement('a');
  newYearSale.className = 'countdown-new-year-sale';
  newYearSale.href = '/clearance/';
  newYearSale.hidden = true;
  var saleHeading = document.createElement('span');
  saleHeading.className = 'countdown-new-year-sale-heading';
  saleHeading.textContent = 'BRICKING INTO 2027 SALE';
  var saleRates = document.createElement('strong');
  saleRates.textContent = '10% OFF NEW · 20% OFF USED';
  var saleDeadline = document.createElement('span');
  saleDeadline.className = 'countdown-new-year-sale-deadline';
  saleDeadline.textContent = 'Sale ended Jan 1 at 11:46 AM ET';
  newYearSale.append(saleHeading, saleRates, saleDeadline);
  message.insertAdjacentElement('afterend', newYearSale);
  var snow = document.createElement('div');
  snow.className = 'countdown-winter-snow';
  snow.setAttribute('aria-hidden', 'true');
  snow.hidden = true;
  box.prepend(snow);
  for (var f = 0; f < 14; f++) {
    var flake = document.createElement('span');
    flake.textContent = f % 2 ? '❄' : '❅';
    flake.style.setProperty('--x', ((f * 37 + 7) % 94) + '%');
    flake.style.setProperty('--delay', (-f * 1.7) + 's');
    flake.style.setProperty('--duration', (13 + f % 5 * 2) + 's');
    flake.style.setProperty('--size', (9 + f % 4 * 2) + 'px');
    snow.appendChild(flake);
  }
  function updateWinter(config, complete) {
    var winter = isWinterSale(config);
    box.classList.toggle('countdown-winter-campaign', winter);
    saleLabel.hidden = !winter || complete;
    newYearSale.hidden = config !== newYearConfig;
    snow.hidden = !winter || complete;
  }
  var actions = document.createElement('div');
  actions.className = 'countdown-actions';
  var link = document.createElement('a');
  link.className = 'countdown-link';
  link.hidden = true;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  actions.appendChild(link);
  box.appendChild(actions);
  function updateLink(complete) {
    var label = active && active[complete ? 'afterLinkLabel' : 'linkLabel'];
    var raw = active && active[complete ? 'afterLinkUrl' : 'linkUrl'];
    var url = null;
    if (typeof raw === 'string' && !/[\u0000-\u0020\u007f-\u009f]/.test(raw) && /^https?:\/\//i.test(raw)) {
      try {
        var parsed = new URL(raw);
        if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password) url = parsed.href;
      } catch (_) {}
    }
    link.hidden = !(typeof label === 'string' && label.trim() && url);
    link.textContent = link.hidden ? '' : label.trim();
    if (link.hidden) link.removeAttribute('href');
    else link.href = url;
  }
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var active = null, lastKey = '', refreshing = false, viewable = true, hasRefreshed = false;
  var AFTER_DEFAULT = 'Countdown complete. Check for updates.';
  function updateMotion() { box.classList.toggle('countdown-paused', document.hidden || !viewable); }
  function updateFallDistance() { box.style.setProperty('--confetti-fall', (box.clientHeight + 32) + 'px'); }
  function pad(value) { return String(value).padStart(2, '0'); }
  function clearCelebration() { box.classList.remove('countdown-complete', 'countdown-new-year-celebration'); confetti.replaceChildren(); }
  function newYearFireworks() {
    if (motion.matches) { confetti.replaceChildren(); return; }
    if (confetti.childElementCount) return;
    // Two gentle fireworks and two upward fans of golden cannon sparks.
    for (var group = 0; group < 4; group++) {
      for (var spark = 0; spark < 12; spark++) {
        var particle = document.createElement('i');
        var cannon = group >= 2;
        var angle = cannon ? (-Math.PI * .80 + spark / 11 * Math.PI * .60) : spark * Math.PI / 6;
        var radius = cannon ? 75 + (spark % 4) * 12 : 48 + (spark % 3) * 9;
        particle.className = cannon ? 'ny-cannon-spark' : 'ny-firework-spark';
        particle.style.setProperty('--origin-x', [18,82,7,93][group] + '%');
        particle.style.setProperty('--origin-y', [21,38,96,96][group] + '%');
        particle.style.setProperty('--dx', (Math.cos(angle) * radius).toFixed(1) + 'px');
        particle.style.setProperty('--dy', (Math.sin(angle) * radius).toFixed(1) + 'px');
        particle.style.setProperty('--delay', (group * -.92 - (spark % 3) * .045) + 's');
        confetti.appendChild(particle);
      }
    }
  }
  function celebrate() {
    var afterTitle = typeof active.afterTitle === 'string' && active.afterTitle.trim() ? active.afterTitle : 'Countdown complete';
    if (title.textContent !== afterTitle) title.textContent = afterTitle;
    var after = typeof active.afterMessage === 'string' && active.afterMessage.trim() ? active.afterMessage : AFTER_DEFAULT;
    if (message.textContent !== after) message.textContent = after;
    if (!box.classList.contains('countdown-complete')) {
      box.classList.add('countdown-complete');
      status.textContent = after;
      updateFallDistance();
    }
    updateMotion();
    if (isNewYearDisplay(active)) {
      box.classList.add('countdown-new-year-celebration');
      newYearFireworks();
      return;
    }
    if (active.confettiEnabled === false || motion.matches) { confetti.replaceChildren(); return; }
    if (confetti.childElementCount) return;
    var winter = isWinterSale(active);
    var colors = ['#f3c22d','#5db6ef','#f2779d','#9cddac','#be9cf0'];
    for (var i=0;i<(winter ? 36 : 64);i++) {
      var piece=document.createElement('i');
      piece.style.setProperty('--x', ((i * 37) % 100) + '%');
      piece.style.setProperty('--delay', (-((i % 19) * 0.19)) + 's');
      piece.style.setProperty('--duration', (2.2 + (i % 7) * 0.23) + 's');
      piece.style.setProperty('--color', colors[i % colors.length]);
      if (winter) {
        piece.textContent = i % 2 ? '❄' : '❅';
        piece.style.setProperty('--duration', (5 + i % 7 * .45) + 's');
        piece.style.setProperty('--delay', (-i % 17 * .37) + 's');
        piece.style.setProperty('--size', (10 + i % 5 * 3) + 'px');
      }
      confetti.appendChild(piece);
    }
  }
  function tick() {
    if (!hasRefreshed) return;
    var now = Date.now();
    var scheduled = scheduledNewYear(now);
    // A tab that stays open crosses both annual boundaries without a reload.
    // Breaking News remains the first priority, even during a holiday.
    if (!showBreakingNews() && ((scheduled && active !== scheduled) ||
        (isNewYearDisplay(active) && !scheduled))) {
      applyHomepage();
      return;
    }
    if (!active) return;
    var remaining=Math.max(0,Math.ceil((Date.parse(active.endsAt)-now)/1000));
    var days=Math.floor(remaining/86400), hours=Math.floor(remaining%86400/3600), mins=Math.floor(remaining%3600/60), secs=remaining%60;
    var dayUnit=box.querySelector('[data-countdown-days]');
    dayUnit.hidden=days===0;
    dayUnit.querySelector('strong').textContent=pad(days);
    box.querySelector('[data-countdown-hours]').textContent=pad(hours);
    box.querySelector('[data-countdown-minutes]').textContent=pad(mins);
    box.querySelector('[data-countdown-seconds]').textContent=pad(secs);
    clock.setAttribute('aria-label',(days?days+' days, ':'')+hours+' hours, '+mins+' minutes, '+secs+' seconds remaining');
    updateLink(!remaining);
    updateWinter(active, !remaining);
    if (!remaining) celebrate();
    else if (box.classList.contains('countdown-complete')) {
      clearCelebration(); status.textContent = '';
      title.textContent = typeof active.title === 'string' ? active.title : 'Countdown';
      message.textContent = typeof active.message === 'string' ? active.message : '';
    }
  }
  function apply(config) {
    if (isWinterSale(config)) config=Object.assign({},config,{endsAt:new Date(saleEnd).toISOString()});
    box.dispatchEvent(new CustomEvent('countdown-hearts-change', {detail: !!config && config.enabled === true && config.heartsEnabled !== false && Number.isFinite(Date.parse(config.endsAt))}));
    if (!config || config.enabled!==true || !Number.isFinite(Date.parse(config.endsAt))) {
      active=null; box.classList.remove('countdown-new-year-release'); updateWinter(null, false); updateLink(false); lastKey=''; box.hidden=true; carousel.hidden=false; clearCelebration(); return;
    }
    var key=JSON.stringify([isNewYearDisplay(config),config.endsAt,config.title,config.message,config.afterTitle,config.afterMessage,config.timeZone,config.linkLabel,config.linkUrl,config.afterLinkLabel,config.afterLinkUrl,config.heartsEnabled,config.confettiEnabled]);
    if (key===lastKey) { tick(); return; }
    clearCelebration(); lastKey=key; active=config;
    box.classList.toggle('countdown-new-year-release', isNewYearDisplay(active));
    title.textContent=typeof config.title==='string'?config.title:'Countdown';
    message.textContent=typeof config.message==='string'?config.message:'';
    status.textContent='';
    var date=new Date(config.endsAt);
    try { target.textContent=date.toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:config.timeZone||'UTC'})+' · '+(config.timeZone||'UTC'); }
    catch (_) { target.textContent=date.toISOString(); }
    if (isWinterSale(config)) target.textContent = 'Ended — Jan 1, 2027 at 11:46 AM ET';
    if (isNewYearDisplay(config)) target.textContent = 'Jan 1, ' + date.getUTCFullYear() + ' · 12:00 AM ET';
    target.dateTime=date.toISOString();
    carousel.hidden=true; box.hidden=false; tick();
  }
  function showBreakingNews() { return !!(newsBox && window.PPBreakingNews && newsConfig && newsConfig.enabled === true); }
  function applyHomepage() {
    var showNews = showBreakingNews();
    if (newsBox) {
      newsBox.hidden = !showNews;
      newsBox.dispatchEvent(new CustomEvent('countdown-hearts-change', {detail: !!showNews && newsConfig.heartsEnabled !== false}));
    }
    if (showNews) {
      active = null; box.classList.remove('countdown-new-year-release'); updateWinter(null, false); lastKey = ''; clearCelebration();
      box.hidden = true; carousel.hidden = true;
      box.dispatchEvent(new CustomEvent('countdown-hearts-change', {detail: false}));
      window.PPBreakingNews.render(newsBox, newsConfig);
    } else apply(scheduledNewYear(Date.now()) || countdownConfig);
  }
  async function readConfig(url) {
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 10000);
    try {
      var response = await fetch(url, {cache:'no-store', credentials:'omit', signal:controller.signal});
      if (!response.ok) return null;
      var data = await response.json();
      return data && typeof data.enabled === 'boolean' ? data : null;
    } catch (_) { return null; }
    finally { clearTimeout(timeout); }
  }
  async function refresh() {
    if(refreshing) return; refreshing=true;
    try {
      var configs = await Promise.all([
        readConfig('/countdown/config.json'),
        readConfig('/countdown/config.json?section=breaking-news')
      ]);
      if (configs[0]) countdownConfig = configs[0];
      if (configs[1]) newsConfig = configs[1];
      hasRefreshed = true;
      applyHomepage();
    } finally { refreshing=false; }
  }
  motion.addEventListener('change',function(){
    if(motion.matches) confetti.replaceChildren();
    else tick();
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function(entries){ viewable=entries[0].isIntersecting; updateMotion(); }).observe(box);
  }
  if ('ResizeObserver' in window) { new ResizeObserver(updateFallDistance).observe(box); }
  setInterval(tick,1000);
  setInterval(function(){if(!document.hidden)refresh();},15000);
  document.addEventListener('visibilitychange',function(){updateMotion();if(!document.hidden){tick();refresh();}});
  refresh();
})();

/* Separate shared hearts for each card. Switching cards never resets either total. */
[
  { id: 'homepage-countdown', key: 'pp_countdown_like_device_v1', endpoint: '/api/countdown-likes', name: 'countdown' },
  { id: 'homepage-breaking-news', key: 'pp_breaking_news_like_device_v1', endpoint: '/api/countdown-likes?section=breaking-news', name: 'Breaking News update' }
].forEach(function (card) {
  'use strict';
  var box = document.getElementById(card.id);
  if (!box || box.querySelector('.countdown-like')) return;
  var key = card.key;
  var validId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  function newId() {
    return typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, function (c) { return (Number(c) ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> Number(c) / 4).toString(16); });
  }
  function deviceId() {
    var id;
    try { id = localStorage.getItem(key); } catch (_) {}
    if (validId.test(id || '')) return id;
    var cookie = document.cookie.split('; ').find(function (part) { return part.indexOf(key + '=') === 0; });
    if (cookie && validId.test(cookie.slice(key.length + 1))) return cookie.slice(key.length + 1);
    id = newId();
    try { localStorage.setItem(key, id); if (localStorage.getItem(key) === id) return id; } catch (_) {}
    try {
      document.cookie = key + '=' + id + '; Max-Age=315360000; Path=/; SameSite=Lax; Secure';
      if (document.cookie.split('; ').indexOf(key + '=' + id) !== -1) return id;
    } catch (_) {}
    return null;
  }
  var device = null, heartsVisible = false;
  var liked = false, pending = false, initialized = false, version = 0, operation = null;
  var button = document.createElement('button');
  button.className = 'countdown-like';
  button.type = 'button';
  button.hidden = true;
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-label', 'Like this ' + card.name);
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg><span class="countdown-like-count">…</span>';
  var count = button.querySelector('.countdown-like-count');
  var status = document.createElement('span');
  status.className = 'countdown-like-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.hidden = true;
  var actions = box.querySelector('.countdown-actions');
  if (!actions) {
    actions = document.createElement('div');
    actions.className = 'countdown-actions';
    box.appendChild(actions);
  }
  actions.appendChild(button);
  box.appendChild(status);
  function updateButton() {
    button.disabled = pending || !device;
    button.setAttribute('aria-busy', String(pending));
    button.setAttribute('aria-pressed', String(liked));
    button.classList.toggle('is-liked', liked);
    var label = !device ? 'Enable browser storage to like' : !initialized ? 'Retry loading likes' : operation ? (operation.liked ? 'Retry adding your like' : 'Retry removing your like') : liked ? 'Unlike this ' + card.name : 'Like this ' + card.name;
    button.setAttribute('aria-label', label + '. ' + count.textContent + ' total likes');
    button.title = label;
  }
  function render(data) {
    if (!data || !Number.isSafeInteger(data.count) || data.count < 0 || typeof data.liked !== 'boolean' || !Number.isSafeInteger(data.version) || data.version < 0) throw new Error('Invalid response');
    liked = data.liked;
    version = data.version;
    initialized = true;
    count.textContent = data.count.toLocaleString();
  }
  function burst() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (var i = 0; i < 6; i++) {
      var heart = document.createElement('span');
      heart.className = 'countdown-floating-heart';
      heart.textContent = '❤️';
      heart.setAttribute('aria-hidden', 'true');
      heart.style.setProperty('--heart-drift', (-70 + i * 22) + 'px');
      heart.style.setProperty('--heart-delay', (i * 0.08) + 's');
      box.appendChild(heart);
      (function (node) { setTimeout(function () { node.remove(); }, 5000); })(heart);
    }
  }
  async function request(method) {
    // An uncertain write must be retried unchanged, never replaced by a new toggle.
    if (!heartsVisible || pending || (method === 'GET' && operation) || (method === 'POST' && (!device || !initialized))) return;
    if (method === 'POST' && !operation) {
      try { operation = { device: device, liked: !liked, operationId: newId(), expectedVersion: version }; }
      catch (_) { status.textContent = 'Could not save. Please try again.'; return; }
    }
    pending = true;
    updateButton();
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 10000);
    try {
      var response = await fetch(card.endpoint + (method === 'GET' && device ? (card.endpoint.includes('?') ? '&' : '?') + 'device=' + encodeURIComponent(device) : ''), {
        method: method, cache: 'no-store', credentials: 'same-origin', signal: controller.signal,
        headers: method === 'POST' ? { 'Content-Type': 'application/json' } : {},
        body: method === 'POST' ? JSON.stringify(operation) : undefined
      });
      if (method === 'POST' && response.status === 409) {
        render(await response.json());
        operation = null;
        status.textContent = 'The heart count changed. Showing the latest state.';
        return;
      }
      if (!response.ok) throw new Error('Request failed');
      var data = await response.json();
      if (method === 'POST' && (typeof data.added !== 'boolean' || typeof data.removed !== 'boolean')) throw new Error('Invalid like response');
      render(data);
      if (method === 'POST') operation = null;
      status.textContent = !device ? 'Enable browser storage to like.' : method === 'POST' ? (data.liked ? 'Thanks for the love!' : 'Like removed.') : '';
      if (method === 'POST' && data.added && heartsVisible) burst();
    } catch (_) {
      status.textContent = method === 'POST' ? 'Could not confirm the change. Tap the heart to retry.' : 'Likes unavailable. Tap the heart to retry.';
    } finally {
      clearTimeout(timeout);
      pending = false;
      updateButton();
    }
  }
  button.addEventListener('click', function () { request(initialized && device ? 'POST' : 'GET'); });
  box.addEventListener('countdown-hearts-change', function (event) {
    var wasVisible = heartsVisible;
    heartsVisible = event.detail === true;
    button.hidden = status.hidden = !heartsVisible;
    box.classList.toggle('countdown-has-likes', heartsVisible);
    if (!heartsVisible) box.querySelectorAll('.countdown-floating-heart').forEach(function (heart) { heart.remove(); });
    if (heartsVisible && !wasVisible) {
      if (!device) { try { device = deviceId(); } catch (_) {} }
      updateButton();
      request('GET');
    }
  });
  setInterval(function () { if (!document.hidden && !box.hidden) request('GET'); }, 30000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && !box.hidden) request('GET'); });
});
