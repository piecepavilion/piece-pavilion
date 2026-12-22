/* Homepage sale/news badges. Only publisher-stamped first publication counts. */
(() => {
  'use strict';
  if (location.pathname !== '/' && location.pathname !== '/index.html') return;

  const feeds = [
    { kind: 'new-items', attr: 'data-pp-new-items-fresh', minimum: 2 },
    { kind: 'clearance', attr: 'data-pp-clearance-fresh', minimum: 1 },
    { kind: 'blog', attr: 'data-pp-blog-fresh', hours: 6, path: '/blog/latest.json' },
  ].map(feed => ({ ...feed, published: NaN }));
  const hour = 60 * 60 * 1000;
  const duration = 3 * hour;
  const interval = 60_000;
  const root = document.documentElement;
  const stamped = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
  const batchId = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/;
  let expires, pending = false;
  const test = new URLSearchParams(location.search).get('menu-pulse-test');
  const previewStart = /^\d{13}$/.test(test || '') ? Number(test) : NaN;
  const previewDuration = 5 * 60_000;
  // One bounded live test, separate from any real inventory/deal publication.
  const publicPreviewStart = Date.parse('2026-12-20T23:40:00Z');
  const publicPreviewEnd = Date.parse('2026-12-21T00:10:00Z');
  const monitoringRealDeals = !Number.isFinite(previewStart);
  const controls = document.createElement('div');
  controls.id = 'pp-highlight-controls';
  controls.hidden = true;
  const label = document.createElement('span');
  label.textContent = '';
  const pause = document.createElement('button');
  pause.type = 'button';
  pause.textContent = 'Pause highlights';
  pause.addEventListener('click', () => {
    const paused = root.toggleAttribute('data-pp-highlight-paused');
    pause.textContent = paused ? 'Resume highlights' : 'Pause highlights';
  });
  controls.append(label, pause);
  document.body.append(controls);

  function publishedAt(record, feed) {
    if (feed.kind === 'blog') {
      if (typeof record?.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(record.slug)) return NaN;
    } else if (record?.version !== 1 || record.kind !== feed.kind ||
        typeof record.batchId !== 'string' || !batchId.test(record.batchId) ||
        !Number.isSafeInteger(record.itemCount) || record.itemCount < feed.minimum) return NaN;
    const value = feed.kind === 'blog' ? record.published : record.publishedAt;
    if (typeof value !== 'string' || !stamped.test(value)) return NaN;
    const wall = Date.parse(value.slice(0, 19) + 'Z');
    if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 19) !== value.slice(0, 19)) return NaN;
    const time = Date.parse(value);
    return time <= Date.now() ? time : NaN;
  }

  function paint() {
    clearTimeout(expires);
    const now = Date.now();
    const publicPreview = monitoringRealDeals && now >= publicPreviewStart && now < publicPreviewEnd;
    root.toggleAttribute('data-pp-public-highlight-test', publicPreview);
    const testStarted = publicPreview ? publicPreviewStart : previewStart;
    const isTest = publicPreview || !monitoringRealDeals;
    label.textContent = publicPreview ? 'Menu highlight test · ' : isTest ? 'Menu highlight preview · ' : '';
    let next = monitoringRealDeals && now < publicPreviewStart ? publicPreviewStart - now : Infinity;
    let showing = false;
    for (const feed of feeds) {
      const age = now - (isTest ? testStarted : feed.published);
      const windowLength = publicPreview ? publicPreviewEnd - publicPreviewStart : isTest ? previewDuration : (feed.hours ? feed.hours * hour : duration);
      const fresh = age >= 0 && age < windowLength;
      root.toggleAttribute(feed.attr, fresh);
      if (fresh) {
        showing = true;
        next = Math.min(next, windowLength - age);
      }
    }
    controls.hidden = !showing;
    if (Number.isFinite(next)) expires = setTimeout(paint, next);
  }

  async function read(feed) {
    try {
      const opts = { cache: 'no-store', credentials: 'omit', headers: { Accept: 'application/json' } };
      if (typeof globalThis.AbortSignal?.timeout === 'function') opts.signal = AbortSignal.timeout(8000);
      const response = await fetch(feed.path || '/' + feed.kind + '/latest-batch.json', opts);
      return publishedAt(response.ok ? await response.json() : null, feed);
    } catch (_) {
      return NaN;
    }
  }

  async function check() {
    paint();
    if (!monitoringRealDeals || pending || document.hidden) return;
    pending = true;
    try {
      await Promise.all(feeds.map(async feed => {
        feed.published = await read(feed);
        paint();
      }));
    } finally {
      pending = false;
    }
  }
  // The shared menu builds its phone links during its deferred script run.
  document.addEventListener('DOMContentLoaded', () => {
    for (const link of document.querySelectorAll(':is(#site-header,#sidebar) a[href="/blog/"]')) {
      if (link.querySelector('.nav-blog-new') || !/^New\s+Blog$/i.test(link.textContent.trim())) continue;
      const word = document.createElement('span');
      word.className = 'nav-blog-new';
      word.textContent = 'New';
      link.replaceChildren(word, document.createTextNode(' Blog'));
    }
  }, { once: true });
  check();
  if (monitoringRealDeals) setInterval(check, interval);
  document.addEventListener('visibilitychange', check);
  window.addEventListener('pageshow', check);
})();
