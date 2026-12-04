(() => {
  'use strict';
  const box = document.getElementById('wishlist');
  if (!box) return;
  const storage = {lots:'pp-cart-wishlist-v1', calendar:'pp-calendar-wish-list-v1'};
  const limit = 20;
  const hashPrefix = '#wishlist=';
  const byId = id => document.getElementById('wish-' + id);
  const titleText = (x, max=120) => typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max) : '';
  const exactID = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,23}$/i.test(value) ? value.toLowerCase() : '';
  const lotURL = id => 'https://store.bricklink.com/PiecePavilion?itemID=' + encodeURIComponent(id);

  function lotRow(value) {
    const lot = String(value?.lot ?? '');
    const name = titleText(value?.name);
    return /^[1-9]\d{0,14}$/.test(lot) && name ? {lot, name, no:exactID(String(value.no ?? ''))} : null;
  }
  function calendarRow(value) {
    if (!Array.isArray(value)) return null;
    const [kind, rawID, rawTitle, rawURL] = value;
    if (!['set','fig','gift','set-search','fig-search'].includes(kind)) return null;
    const searchOnly = kind.endsWith('-search');
    const id = searchOnly ? '' : exactID(rawID);
    const name = titleText(rawTitle, searchOnly ? 65 : 120);
    if (!name || (!searchOnly && !id)) return null;
    let link = '';
    if (typeof rawURL === 'string' && rawURL.length <= 260 && ['set','gift'].includes(kind)) {
      try {
        const u = new URL(rawURL);
        const suffix = '-' + id.replace(/-\d+$/, '');
        if (u.origin === 'https://www.lego.com' && !u.username && !u.password &&
          /^\/en-us\/product\/[a-z0-9-]+\/?$/i.test(u.pathname) &&
          u.pathname.replace(/\/$/,'').toLowerCase().endsWith(suffix))
          link = u.origin + u.pathname;
      } catch (_) { /* exact product URL is optional */ }
    }
    return [kind,id,name,link];
  }
  function rowsUnique(raw, validator, key) {
    const entries = Array.isArray(raw) ? raw : [];
    const out = [], seen = new Set();
    for (const value of entries.slice(0,limit)) {
      const row = validator(value);
      if (row && !seen.has(key(row))) {seen.add(key(row)); out.push(row);}
    }
    return out;
  }
  const lotKey = v => v.lot;
  const calKey = v => v[0] + ':' + (v[1] || v[2].toLowerCase());
  function fromStorage(k, validator, key) {
    try {return rowsUnique(JSON.parse(localStorage.getItem(k)), validator, key);} catch (_) {return [];}
  }
  function save(k, rows) {
    try {localStorage.setItem(k, JSON.stringify(rows)); return true;} catch (_) {return false;}
  }
  function fromShare() {
    if (!location.hash.startsWith(hashPrefix)) return null;
    try {
      const value = location.hash.slice(hashPrefix.length);
      if (value.length > 20000) return null;
      const data = JSON.parse(decodeURIComponent(value));
      const lots = rowsUnique(data.lots,lotRow,lotKey), calendar = rowsUnique(data.calendar,calendarRow,calKey);
      if (lots.length || calendar.length) return {lots,calendar};
    } catch (_) { /* invalid shared link */ }
    return null;
  }
  const create = (tag, text) => {const node=document.createElement(tag); node.textContent=text;return node;};
  function rowLink(label, href) {
    const link=create('a',label);link.href=href;link.target='_blank';link.rel='noopener noreferrer';return link;
  }
  function calendarDestination([kind,id,title,link]) {
    const shop = query => 'https://www.lego.com/en-us/search?q=' + encodeURIComponent(query);
    if (kind === 'set-search') return [shop(title),'Search on LEGO.com'];
    if (kind === 'fig-search') return ['https://www.bricklink.com/v2/search.page?q=' + encodeURIComponent(title) + '#T=M','Search on BrickLink'];
    if (kind === 'fig') return ['https://www.bricklink.com/v2/catalog/catalogitem.page?M=' + encodeURIComponent(id),'View on BrickLink'];
    return link ? [link,'View on LEGO.com'] : [shop(id.replace(/-\d+$/,'')),'Find on LEGO.com'];
  }
  const announce = msg => {byId('status').textContent=msg;};
  let shown;
  function render() {
    const shared = fromShare();
    shown = shared || {lots:fromStorage(storage.lots,lotRow,lotKey),calendar:fromStorage(storage.calendar,calendarRow,calKey)};
    byId('heading').textContent = shared ? 'Shared wishlist' : 'Wishlist';
    byId('note').textContent = shared ?
      'This is a shared copy. Check the retailer for current stock. Nothing here is in your cart.' :
      'Save items for later. Your wishlist is separate from checkout and saved in this browser.';
    byId('own').hidden = !shared;
    byId('share').hidden = !shown.lots.length && !shown.calendar.length;
    byId('share-fallback').hidden = true;
    const list=byId('items');
    list.replaceChildren();
    if (byId('share').hidden) list.append(create('li','Nothing saved yet. Save a cart item or add something in New Releases.'));
    function displayRow(name, id, url, label, type, key) {
      const row = create('li','');
      row.append(create('span',name+(id?' · #'+id:'')),rowLink(label,url));
      if (!shared) {
        const remove = create('button','Remove');
        remove.type='button';remove.className='wish-action';
        remove.setAttribute('aria-label','Remove '+name+' from wishlist');
        remove.addEventListener('click',() => {
          const validator = type==='lots'?lotRow:calendarRow, getKey = type==='lots'?lotKey:calKey;
          const latest=fromStorage(storage[type],validator,getKey);
          if (save(storage[type],latest.filter(x=>getKey(x)!==key))) {
            render();byId('heading').setAttribute('tabindex','-1');byId('heading').focus();announce('Removed '+name+'.');
          } else announce('The wishlist could not be updated in this browser.');
        });
        row.append(remove);
      }
      list.append(row);
    }
    for (const lot of shown.lots) displayRow(lot.name,lot.no,lotURL(lot.lot),'View on BrickLink','lots',lotKey(lot));
    for (const row of shown.calendar) {
      const [url,label] = calendarDestination(row);
      displayRow(row[2],row[1],url,label,'calendar',calKey(row));
    }
  }
  window.addEventListener('pp:cart-wish-save',event => {
    const lot=lotRow(event.detail);
    if (!lot) {announce('This item could not be saved.');return;}
    const latest=fromStorage(storage.lots,lotRow,lotKey);
    if (latest.some(i=>i.lot===lot.lot)) {announce(lot.name+' is already on your wishlist.');return;}
    if (latest.length>=limit) {announce('Your store wishlist is full. Remove an item to save another.');return;}
    if (!save(storage.lots,[...latest,lot])) {announce('The wishlist could not be updated in this browser.');return;}
    if (location.hash.startsWith(hashPrefix)) history.replaceState(null,'','#wishlist');
    render();announce('Saved '+lot.name+' to your wishlist. It is still in your cart.');
  });
  byId('share').addEventListener('click',async () => {
    const url=new URL('/cart/',location.origin);
    url.hash=hashPrefix+encodeURIComponent(JSON.stringify(shown));
    try {await navigator.clipboard.writeText(url.href);announce('Wishlist link copied.');}
    catch (_) {
      const field=byId('share-url');
      field.value=url.href;byId('share-fallback').hidden=false;field.focus();field.select();announce('Copy this wishlist link to share it.');
    }
  });
  window.addEventListener('hashchange',render);
  window.addEventListener('storage',e => {if (!e.key || Object.values(storage).includes(e.key)) render();});
  render();
  if (location.hash.startsWith(hashPrefix) && !fromShare()) announce('This shared wishlist link could not be read.');
})();
