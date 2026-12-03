(() => {
  const links = [...document.querySelectorAll('a.nav-new-releases')];
  if (!links.length || typeof fetch !== 'function') return;
  const pulseWindow = 30 * 60 * 1000;
  const skew = 15 * 1000;
  const pollInterval = 60 * 1000;
  const stampPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
  const numberPattern = /^\d{4,8}(-\d{1,3})?$/;
  const isSet = item => item && typeof item.number === 'string' &&
    numberPattern.test(item.number) && (item.kind === 'set' || item.kind == null);
  const stamp = value => {
    if (typeof value !== 'string' || !stampPattern.test(value)) return NaN;
    const ms = Date.parse(value);
    if (!Number.isFinite(ms)) return NaN;
    // Reject normalized invalid calendar dates, e.g. February 30.
    return new Date(ms).toISOString().slice(0, 19) === value.slice(0, 19) ? ms : NaN;
  };
  let latestAdd = Number.NEGATIVE_INFINITY;
  let expires, requestPending = false;
  function refreshPulse() {
    clearTimeout(expires);
    const remaining = latestAdd + pulseWindow - Date.now();
    const active = remaining > 0;
    links.forEach(link => link.classList.toggle('new-release-pulse', active));
    if (active) expires = setTimeout(refreshPulse, remaining);
  }
  async function readJSON(url) {
    const response = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    if (!response.ok) throw new Error('Release information unavailable.');
    return response.json();
  }
  async function check() {
    refreshPulse();
    if (requestPending || document.hidden) return;
    requestPending = true;
    try {
      const [catalog, marker] = await Promise.allSettled([
        readJSON('/api/blog-hearts/releases'),
        readJSON('/blog/coming-soon/releases-pulse.json')
      ]);
      if (catalog.status !== 'fulfilled' || !Array.isArray(catalog.value?.items)) return;
      const sets = catalog.value.items.filter(isSet);
      const fallback = marker.status === 'fulfilled' ? marker.value : null;
      const candidates = sets.map(item => stamp(item.addedAt));
      if (fallback && sets.some(item => item.number === fallback.number))
        candidates.push(stamp(fallback.addedAt));
      const now = Date.now();
      latestAdd = candidates.reduce((latest, ms) =>
        Number.isFinite(ms) && ms <= now + skew ? Math.max(latest, ms) : latest,
        Number.NEGATIVE_INFINITY);
      refreshPulse();
    } finally {
      requestPending = false;
    }
  }
  check();
  setInterval(check, pollInterval);
  document.addEventListener('visibilitychange', check);
})();
