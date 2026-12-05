(() => {
  'use strict';
  const status = document.getElementById('status');
  const entries = document.getElementById('entries');
  const refresh = document.getElementById('refresh');
  const endpoint = '/employees/api/partout/v2/batches';
  const date = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(x) ? x.slice(0,10) : '';
  const el = (tag, value, cls) => {
    const node = document.createElement(tag);
    node.textContent = value;
    if (cls) node.className = cls;
    return node;
  };
  function render(rows) {
    const items = [];
    let pending = 0;
    for (const record of rows) {
      if (!record || typeof record.id !== 'string' || !/^[a-z0-9]+-[a-z0-9]+$/i.test(record.id) || /^40744-/i.test(record.id)) continue;
      const listed = date(record.publishedDay);
      if (!listed) pending++;
      const card = el('li','');
      const title = typeof record.title === 'string' ? record.title.trim().slice(0,160) : '';
      card.append(el('h2',title || 'Set '+record.id),el('p','Set '+record.id,'dim'));
      card.append(el('p',listed?'Confirmed listing date: '+listed:'Publication not verified',listed?'':'review'));
      const old = date(record.oldTrackerEntryAt);
      if (!listed && old) card.append(el('p','Old tracker entry: '+old+' (not a listing date)','dim'));
      items.push(card);
    }
    entries.replaceChildren(...items);
    status.textContent = items.length ? items.length+' records · '+pending+' need publication review' : 'No tracker records to display.';
  }
  async function load() {
    if (refresh.disabled) return;
    refresh.disabled = true;
    entries.replaceChildren();
    status.textContent = 'Loading existing tracker records…';
    try {
      const r = await fetch(endpoint,{method:'GET',cache:'no-store',credentials:'same-origin',redirect:'error',headers:{Accept:'application/json'}});
      if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) throw Error();
      const data = await r.json();
      if (!Array.isArray(data.entries)) throw Error();
      render(data.entries);
    } catch {
      status.textContent = 'Could not load the preview. Sign in to Staff and try again, or use the current tracker. Nothing was changed.';
    } finally {
      refresh.disabled = false;
    }
  }
  refresh.addEventListener('click',load);
  load();
})();
