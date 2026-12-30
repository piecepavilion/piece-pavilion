(() => {
  "use strict";
  const categories = [
    ["all", "All deals"], ["minifigures", "Minifigures"], ["parts", "Parts"],
    ["keychains", "Keychains"], ["sets", "Sets"], ["other", "Other"]
  ];
  const names = new Map(categories);
  const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const formatEnd = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", month: "short", day: "numeric",
    hour: "numeric", minute: "2-digit", timeZoneName: "short"
  });
  const instances = new WeakMap();
  const money = cents => currency.format(cents / 100);

  function el(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = value;
    return node;
  }

  function httpsUrl(raw, image = false) {
    if (typeof raw !== "string" || !raw.trim()) return "";
    try {
      const url = new URL(raw, location.href);
      if (url.username || url.password) return "";
      if (image && url.origin === location.origin && raw.startsWith("/") && !raw.startsWith("//")) {
        return url.href;
      }
      const bricklink = url.hostname === "bricklink.com" || url.hostname.endsWith(".bricklink.com");
      if (url.protocol === "https:" && bricklink) return url.href;
    } catch (_) { /* render without a link or image */ }
    return "";
  }

  function normalize(rows) {
    if (!Array.isArray(rows)) throw new Error("Invalid listing data");
    const byId = new Map();
    for (const row of rows) {
      if (!row || !["string", "number"].includes(typeof row.id) ||
          typeof row.name !== "string" || !row.name.trim() ||
          !names.has(row.category) || row.category === "all" ||
          !Number.isSafeInteger(row.regularCents) || row.regularCents <= 0 ||
          !Number.isFinite(row.discountPct) || row.discountPct <= 0 || row.discountPct > 100 ||
          !Number.isFinite(Date.parse(row.endsAt))) continue;
      const id = String(row.id);
      if (!id || byId.has(id)) continue;
      byId.set(id, {
        id, name: row.name, no: typeof row.no === "string" ? row.no : String(row.no ?? ""),
        category: row.category, cond:row.cond==='New'||row.cond==='Used'?row.cond:'', discountPct: row.discountPct, regularCents: row.regularCents,
        saleCents: Number.isSafeInteger(row.saleCents) && row.saleCents >= 0 && row.saleCents < row.regularCents
          ? row.saleCents : Math.round(row.regularCents * (100 - row.discountPct) / 100),
        endsAt: row.endsAt, end: Date.parse(row.endsAt),
        status: row.status, hideAt: row.hideAt, verifiedUntil: row.verifiedUntil,
        imageUrl: httpsUrl(row.imageUrl, true), bricklinkUrl: httpsUrl(row.bricklinkUrl)
      });
    }
    return Array.from(byId.values()).sort((a, b) => a.end - b.end || a.name.localeCompare(b.name));
  }

  // Keep short and long countdowns mixed, even when every expiry hour is unique.
  const expiryDay = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", year: "numeric", month: "numeric", day: "numeric"
  });

  // Calendar day, not a rolling 24-hour window: all dates use shop time (ET).
  function endsToday(end, now) {
    return end > now && expiryDay.format(end) === expiryDay.format(now);
  }

  function mixEndTimes(items) {
    const groups = new Map();
    for (const item of items) {
      const day = expiryDay.format(item.end);
      if (!groups.has(day)) groups.set(day, []);
      groups.get(day).push(item);
    }
    const mixed = [], recentDays = [];
    let previousDay = null, previousEnd = null;
    while (groups.size) {
      const options = Array.from(groups).filter(([day]) => day !== previousDay);
      const available = options.length ? options : Array.from(groups);
      const remaining = items.length - mixed.length;
      available.sort((a, b) => {
        if (previousEnd === null) return a[1][0].end - b[1][0].end;
        const mustUse = group => Number(group.length > remaining / 2);
        return mustUse(b[1]) - mustUse(a[1]) ||
          Number(recentDays.includes(a[0])) - Number(recentDays.includes(b[0])) ||
          Math.abs(b[1][0].end - previousEnd) - Math.abs(a[1][0].end - previousEnd) ||
          b[1].length - a[1].length || a[1][0].end - b[1][0].end;
      });
      const [day, group] = available[0];
      const item = group.shift();
      mixed.push(item);
      if (!group.length) groups.delete(day);
      recentDays.push(day);
      if (recentDays.length > 3) recentDays.shift();
      previousDay = day;
      previousEnd = item.end;
    }
    return mixed;
  }

  function stripRank(type, name) {
    if (type === "MINIFIG" || type === "SET") return 0;
    if (type === "PART" && /\b(?:pattern(?:ed)?|print(?:ed)?)\b/i.test(name)) {
      return /^tile\b/i.test(name.trim()) ? 0 : 1;
    }
    return 2;
  }

  function spotlightType(item) {
    // Exact-lot generated catalog image; a display category may be overridden.
    if (!item.imageUrl || !item.no) return "";
    try {
      const url = new URL(item.imageUrl);
      if (url.origin !== "https://img.bricklink.com") return "";
      const match = url.pathname.match(/^\/ItemImage\/([SMP])N\/\d+\/([^/]+)\.png$/i);
      if (!match || decodeURIComponent(match[2]).toLowerCase() !== item.no.toLowerCase()) return "";
      return { S: "SET", M: "MINIFIG", P: "PART" }[match[1].toUpperCase()] || "";
    } catch (_) { return ""; }
  }

  const spotlightPeriod = 6 * 60 * 60 * 1000;
  function spotlightPicks(items, now) {
    // A stable, mixed deck so the same six-hour block looks the same on every visit.
    const seed = id => Array.from(id).reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 2166136261);
    const deck = items.slice().sort((a, b) => seed(a.id) - seed(b.id) || a.id.localeCompare(b.id));
    if (!deck.length) return [];
    const step = deck.length > 15 ? 7 : 1;
    const start = (Math.floor(now / spotlightPeriod) * step) % deck.length;
    // Keep the six-hour rotation as the tie-breaker within each priority.
    return deck.slice(start).concat(deck.slice(0, start))
      .map(item => ({ item, rank: stripRank(spotlightType(item), item.name) }))
      .sort((a, b) => a.rank - b.rank).slice(0, 15).map(entry => entry.item);
  }

  function spotlightMotion(track, button) {
    const abort = new AbortController(), motion = matchMedia("(prefers-reduced-motion: reduce)");
    const touches = new Set();
    let paused = motion.matches, hover = matchMedia("(hover: hover)").matches && track.matches(":hover");
    let frame = 0, previous = null, position = 0, distance = 0;
    let resumeTimer = 0, swiping = false;
    const stop = () => { if (frame) cancelAnimationFrame(frame); frame = 0; previous = null; };
    function canMove() {
      const focused = document.activeElement;
      const keyboardFocus = track.contains(focused) && focused.matches(":focus-visible");
      return distance > 0 && !paused && !hover && !swiping && !touches.size &&
        !document.hidden && !keyboardFocus;
    }
    function step(ts) {
      frame = 0;
      if (!canMove()) { previous = null; return; }
      if (previous !== null) {
        position = (position + Math.min(Math.max(ts - previous, 0), 50) * .038) % distance;
        track.scrollLeft = position;
      }
      previous = ts;
      frame = requestAnimationFrame(step);
    }
    function sync() {
      if (!canMove()) { stop(); return; }
      if (!frame) {
        position = ((track.scrollLeft % distance) + distance) % distance;
        frame = requestAnimationFrame(step);
      }
    }
    let observedPrimary = null;
    function remeasure() {
      const primary = track.querySelector(".ppcl-spotlight-set");
      const copy = track.querySelector(".ppcl-spotlight-copy");
      if (observedPrimary !== primary) {
        if (observedPrimary) resize.unobserve(observedPrimary);
        if (primary) resize.observe(primary);
        observedPrimary = primary;
      }
      const scrollable = !!(primary && copy && primary.offsetWidth > track.clientWidth);
      if (copy) copy.hidden = !scrollable;
      distance = scrollable ? copy.offsetLeft - primary.offsetLeft : 0;
      button.hidden = distance <= 0;
      sync();
    }
    function updateLabel() {
      button.textContent = paused ? "Play" : "Pause";
      button.setAttribute("aria-label", paused ? "Play featured deals" : "Pause featured deals");
    }
    function deferMotion() {
      swiping = true; sync();
      clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => { swiping = false; sync(); }, 750);
    }
    const listen = (el, type, fn) => el.addEventListener(type, fn, {signal: abort.signal});
    listen(button, "click", () => { paused = !paused; updateLabel(); sync(); });
    listen(track, "pointerenter", e => { if (e.pointerType === "mouse") { hover = true; sync(); } });
    listen(track, "pointerleave", e => { if (e.pointerType === "mouse") { hover = false; sync(); } });
    listen(track, "pointerdown", e => {
      if (e.pointerType === "mouse") return;
      touches.add(e.pointerId);
      deferMotion();
    });
    const release = e => { if (touches.delete(e.pointerId)) deferMotion(); };
    listen(window, "pointerup", release);
    listen(window, "pointercancel", release);
    listen(track, "wheel", deferMotion);
    listen(track, "scroll", () => { if (swiping && !frame) deferMotion(); });
    listen(track, "focusin", sync);
    listen(track, "focusout", () => queueMicrotask(sync));
    listen(document, "visibilitychange", () => {
      if (document.hidden) { touches.clear(); hover = false; }
      else { hover = matchMedia("(hover: hover)").matches && track.matches(":hover"); }
      sync();
    });
    listen(motion, "change", () => { paused = motion.matches; updateLabel(); sync(); });
    const resize = new ResizeObserver(remeasure);
    resize.observe(track);
    updateLabel();
    return { remeasure, dispose() { paused = true; stop(); clearTimeout(resumeTimer); resize.disconnect(); abort.abort(); } };
  }

  function renderSpotlight(root, track, deals) {
    const focused = track.contains(document.activeElement) ? document.activeElement.dataset.spotlightId : null;
    const hadFocus = root.contains(document.activeElement);
    const scroll = track.scrollLeft;
    const links = deals.map(deal => {
      const link = el("a", "ppcl-spotlight-item");
      link.dataset.spotlightId = deal.id;
      link.href = deal.bricklinkUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.title = deal.name;
      link.setAttribute("aria-label", deal.name + ", " + deal.discountPct + "% off on BrickLink (opens in a new tab)");
      const pic = el("span", "ppcl-spotlight-pic", deal.imageUrl ? null : "LEGO");
      if (deal.imageUrl) {
        const img = el("img");
        img.alt = "";
        img.decoding = "async";
        img.addEventListener("error", () => { pic.textContent = "LEGO"; });
        img.src = deal.imageUrl;
        pic.append(img);
      }
      link.append(pic, el("strong", "", deal.discountPct + "% off"));
      return link;
    });
    const set = el("div", "ppcl-spotlight-set");
    const copy = el("div", "ppcl-spotlight-set ppcl-spotlight-copy");
    copy.setAttribute("aria-hidden", "true");
    set.append(...links);
    for (const link of links) {
      // A second visual set allows a seamless wrap. Only the originals are tab stops.
      const duplicate = link.cloneNode(true);
      duplicate.tabIndex = -1;
      duplicate.removeAttribute("aria-label");
      const image = duplicate.querySelector("img");
      image?.addEventListener("error", () => { image.parentElement.textContent = "LEGO"; });
      copy.append(duplicate);
    }
    track.replaceChildren(set, copy);
    root.hidden = !links.length;
    track.scrollLeft = scroll;
    if (focused) (links.find(link => link.dataset.spotlightId === focused) ||
      (links.length ? track : root.parentElement.querySelector(".brand")))?.focus({preventScroll: true});
    else if (hadFocus && !links.length) root.parentElement.querySelector(".brand")?.focus();
  }

  function clockText(ms) {
    let seconds = Math.max(0, Math.ceil(ms / 1000));
    const days = Math.floor(seconds / 86400);
    seconds %= 86400;
    const hh = Math.floor(seconds / 3600), mm = Math.floor(seconds % 3600 / 60), ss = seconds % 60;
    const pad = n => String(n).padStart(2, "0");
    return (days ? days + "d " : "") + pad(hh) + ":" + pad(mm) + ":" + pad(ss);
  }

  function timer(deal, phase) {
    const bar = el("div", "ppcl-card-clock");
    if (phase === "over") {
      bar.append(el("strong", "ppcl-over-label", "Over"), el("span", "", "Deal ended"));
      return { bar, ticker:null };
    }
    const prefix = el("span", "ppcl-timer-label", "Time left");
    prefix.setAttribute("aria-hidden", "true");
    const ticker = el("span", "ppcl-timer-digits");
    ticker.setAttribute("aria-hidden", "true");
    const exact = el("time", "ppcl-sr", "Ends " + formatEnd.format(deal.end));
    bar.title = exact.textContent;
    exact.dateTime = new Date(deal.end).toISOString();
    bar.append(prefix, ticker, exact);
    return { bar,ticker };
  }

  function attachCartButton(article, deal, addAllowed) {
    const url = new URL(deal.bricklinkUrl);
    const cart = window.ppCartItems;
    if (!cart?.toggle || url.origin !== "https://store.bricklink.com" ||
        url.pathname.toLowerCase() !== "/piecepavilion" ||
        url.searchParams.getAll("itemID").length !== 1 ||
        url.searchParams.get("itemID") !== deal.id || !/^\d{4,15}$/.test(deal.id) ||
        !deal.no || !Number.isSafeInteger(deal.saleCents) ||
        deal.saleCents <= 0 || deal.saleCents >= deal.regularCents) return;
    const add = el("button", "ppcl-cart-add");
    add.type = "button";
    add.setAttribute("aria-label", "Add one " + deal.name + " to your Piece Pavilion cart");
    const ns = "http://www.w3.org/2000/svg";
    const icon = document.createElementNS(ns,"svg");
    for (const [key,value] of Object.entries({viewBox:"0 0 24 24",width:"21",height:"21",fill:"none",stroke:"currentColor","stroke-width":"2","stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true"})) icon.setAttribute(key,value);
    const line = document.createElementNS(ns,"path");
    line.setAttribute("d","M1 2h4l3 13h12l3-9H6m4 14h.01m9 0h.01");
    icon.append(line);
    add.append(icon);
    const note = el("span", "ppcl-cart-result");
    note.setAttribute("role","status");
    const view = el("a", "ppcl-view-cart", "View cart");
    view.href = "/cart/";
    const product = {lot:deal.id, no:deal.no, name:deal.name,
      price:deal.regularCents / 100, img:deal.imageUrl || "/logo-white.png"};
    function syncCart(items) {
      const active = cart.selected(product, items);
      add.setAttribute("aria-pressed", String(active));
      add.setAttribute("aria-label", cart.buttonLabel?.(product,items) ?? ((active ? "Remove one " : "Add one ") + deal.name + (active ? " from" : " to") + " your Piece Pavilion cart"));
      add.title = active ? "Remove one from your cart" : "Add one to your cart";
      line.setAttribute("d", active ? "m5 12 5 5L20 7" : "M1 2h4l3 13h12l3-9H6m4 14h.01m9 0h.01");
      view.hidden = !active;
    }
    syncCart();
    add.addEventListener("click", () => {
      if (!addAllowed() && !cart.selected(product)) {
        note.textContent = "Deal no longer active.";
        return;
      }
      try {
        const result = cart.toggle(product);
        note.textContent = result.notice || (result.selected
          ? "Added one to your Piece Pavilion cart." : "Removed one from your Piece Pavilion cart.");
        syncCart();
        if (result.notice && cart.read().some(row => String(row.lot) === deal.id)) view.hidden = false;
      } catch (_) {
        note.textContent = "Couldn't save your cart. Shop on BrickLink instead.";
      }
    });
    const actions = el("div","ppcl-cart-actions");
    const shop = el("a","ppcl-shop-hint","Shop on BrickLink");
    shop.href = deal.bricklinkUrl;
    shop.target = "_blank";
    shop.rel = "noopener noreferrer";
    actions.append(shop,add,note,view);
    article.append(actions);
    article.classList.add("ppcl-has-cart");
    return syncCart;
  }

  const endingSoonWindow = 24 * 60 * 60 * 1000;
  function endsWithinDay(end, now) {
    const remaining = end - now;
    return remaining > 0 && remaining < endingSoonWindow;
  }

  function isVisibleDeal(item, now, api) {
    return Boolean(item.bricklinkUrl) && now < item.end && api.phase(item, now) === "active";
  }

  function syncEndingBadge(entry, now) {
    entry.badge?.classList.toggle("ppcl-discount-pulse", endsWithinDay(entry.end, now));
  }

  function card(deal, phase, addAllowed) {
    const article = el("article", "ppcl-card" + (phase === "over" ? " ppcl-ended" : ""));
    article.dataset.dealId = deal.id;
    const action = phase === "active" && deal.bricklinkUrl;
    const portion = el(action ? "a" : "div", "ppcl-card-inner");
    const cardLabel = action ? deal.name + ", " + money(deal.saleCents) + " on BrickLink (opens in a new tab)" : "";
    if (action) {
      portion.href = deal.bricklinkUrl;
      portion.target = "_blank";
      portion.rel = "noopener noreferrer";
      portion.setAttribute("aria-label", cardLabel);
    }
    const { bar, ticker } = timer(deal, phase);
    const media = el("div", "ppcl-media");
    const badge = phase === "active" ? el("span", "ppcl-discount", deal.discountPct + "% OFF") : null;
    const plate = el("div", "ppcl-picture");
    const fallback = el("span", "ppcl-image-fallback", deal.no || "LEGO");
    fallback.setAttribute("aria-hidden", "true");
    plate.append(fallback);
    if (deal.imageUrl) {
      const img = el("img", "ppcl-photo");
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      img.addEventListener("error", () => { img.hidden = true; });
      img.src = deal.imageUrl;
      plate.append(img);
    }
    media.append(plate);
    if (badge) media.append(badge);
    const body = el("div", "ppcl-card-body");
    const meta = el("p", "ppcl-metadata", names.get(deal.category) + (deal.cond ? "  ·  " + deal.cond : "") + (deal.no ? "  ·  #" + deal.no : ""));
    const title = el("h3", "ppcl-name", deal.name);
    const prices = el("div", "ppcl-prices");
    const was = el("del", "ppcl-was", money(deal.regularCents));
    was.setAttribute("aria-label", "Was " + money(deal.regularCents));
    const now = el("strong", "ppcl-now", money(deal.saleCents));
    now.setAttribute("aria-label", (phase === "over" ? "Ended price " : "Clearance price ") + money(deal.saleCents));
    prices.append(now, was);
    const hint = el("span", "ppcl-shop-hint", action ? "Shop on BrickLink" : phase === "over" ? "Offer ended" : "Listing unavailable");
    body.append(meta, title);
    if (phase === "active") body.append(prices);
    body.append(hint);
    portion.append(bar, media, body);
    article.append(portion);
    const syncCart = action && attachCartButton(article, deal, addAllowed);
    if (syncCart) hint.remove();
    return { article, ticker, end: deal.end, syncCart, badge };
  }

  async function mount(root, api) {
    if (!root || !api || typeof api.list !== "function" || typeof api.phase !== "function") {
      throw new TypeError("A Clearance root and listing adapter are required.");
    }
    instances.get(root)?.();
    root.classList.add("pp-clearance-storefront");
    const clock = typeof api.clock === "function" ? () => api.clock() : () => Date.now();
    const hero = el("section", "ppcl-hero");
    const intro = el("div", "ppcl-hero-copy");
    const deck = el("p", "ppcl-deck", "Limited-time BrickLink deals from our store.");
    const guide = el("p", "pp-context-guide");
    const guideLink = el("a", "", "Guide: Finding Clearance deals ");
    guideLink.href = "/blog/four-ways-to-use-piece-pavilion-8752efe0/";
    const guideArrow = el("span", "", "→");
    guideArrow.setAttribute("aria-hidden", "true");
    guideLink.append(guideArrow);
    guide.append(guideLink);
    intro.append(el("p", "ppcl-eyebrow", "PIECE PAVILION"),
      el("h1", "ppcl-headline", "Clearance"), deck, guide);
    const counter = el("div", "ppcl-counter");
    const countNumber = el("strong", "", "—");
    const countCaption = el("span", "", "Active deals");
    counter.append(countNumber, countCaption);
    hero.append(intro, counter);
    const toolbar = el("div", "ppcl-toolbar");
    const filters = el("div", "ppcl-filters");
    filters.setAttribute("role", "group");
    filters.setAttribute("aria-label", "Filter clearance by category");
    const buttons = new Map();
    for (const [key, label] of categories) {
      const button = el("button", "ppcl-filter", label);
      button.type = "button";
      button.dataset.category = key;
      button.setAttribute("aria-pressed", String(key === "all"));
      filters.append(button);
      buttons.set(key, button);
    }
    const toolbarControls = el("div", "ppcl-toolbar-controls");
    const sortLabel = el("label", "ppcl-sort");
    const order = el("select", "ppcl-sort-select");
    for (const [value, label] of [["mixed", "Mixed order"], ["ending-soon", "Ending Soon"]]) {
      const option = el("option", "", label);
      option.value = value;
      order.append(option);
    }
    sortLabel.append(el("span", "", "Sort deals"), order);
    const options = el("div", "ppcl-toolbar-options");
    const priceLabel = el("label", "ppcl-sort");
    const price = el("select", "ppcl-sort-select");
    const budgets = new Map([["", "All prices"], ["500", "Under $5"], ["1000", "Under $10"]]);
    for (const [value, label] of budgets) {
      const option = el("option", "", label);
      option.value = value;
      price.append(option);
    }
    priceLabel.append(el("span", "", "Price"), price);
    const todayButton = el("button", "ppcl-filter", "Ending Today");
    todayButton.type = "button";
    todayButton.title = "Deals expiring today in Eastern Time (ET)";
    todayButton.setAttribute("aria-pressed", "false");
    options.append(todayButton, priceLabel, sortLabel);
    toolbarControls.append(filters, options);
    const topline = el("p", "ppcl-terms", "Checkout is on BrickLink. Check the listing for its current price and availability.");
    const motionToggle = el("button", "ppcl-discount-motion", "Pause discount animation");
    motionToggle.type = "button";
    motionToggle.hidden = true;
    motionToggle.addEventListener("click", () => {
      const paused = root.classList.toggle("ppcl-discount-motion-paused");
      motionToggle.textContent = paused ? "Resume discount animation" : "Pause discount animation";
    });
    toolbar.append(toolbarControls, topline, motionToggle);
    const catalog = el("section", "ppcl-catalog");
    const heading = el("h2", "ppcl-grid-title", "All deals");
    const summary = el("p", "ppcl-summary", "Loading clearance deals…");
    summary.setAttribute("role", "status");
    const header = el("div", "ppcl-grid-header");
    header.append(heading, summary);
    const grid = el("div", "ppcl-grid");
    catalog.append(header, grid);
    root.replaceChildren(hero, toolbar, catalog);

    let selected = "all", todayOnly = false, data = [], error = false, disposed = false, fetching = false;
    let batch = 0, lastView = null, nodes = [], phaseMap = new Map();
    const spotlight = document.getElementById("ppcl-spotlight");
    const track = document.getElementById("ppcl-spotlight-track");
    const motionButton = document.getElementById("ppcl-spotlight-motion");
    const ticker = track && motionButton ? spotlightMotion(track, motionButton) : null;
    let lastSpotlight = "";
    let spotlightInput = "";
    function refreshView() {
      if (disposed || !root.isConnected) return;
      const now = clock();
      const visible = [];
      phaseMap = new Map();
      for (const item of data) {
        if (!isVisibleDeal(item, now, api)) continue;
        visible.push(item);
        phaseMap.set(item.id, "active");
      }
      const activeCount = visible.reduce((n, item) => n + Number(phaseMap.get(item.id) === "active"), 0);
      const maxPrice = price.value === "" ? Infinity : Number(price.value);
      const priced = visible.filter(item => item.saleCents < maxPrice);
      const today = priced.filter(item => endsToday(item.end, now));
      const timed = todayOnly ? today : priced;
      const eligible = timed.filter(item => selected === "all" || selected === item.category);
      const todayCount = today.filter(item => selected === "all" || selected === item.category).length;
      if (spotlight && track) {
        const key = JSON.stringify([Math.floor(now / spotlightPeriod), batch, visible.filter(item => phaseMap.get(item.id) === "active").map(item => item.id)]);
        if (key !== spotlightInput) {
          spotlightInput = key;
          const picks = spotlightPicks(visible.filter(item => phaseMap.get(item.id) === "active"), now);
          const signature = JSON.stringify(picks.map(item => [item.id, item.discountPct, item.bricklinkUrl, item.imageUrl, item.name]));
          if (signature !== lastSpotlight) {
            lastSpotlight = signature;
            renderSpotlight(spotlight, track, picks);
            ticker?.remeasure();
          }
        }
      }
      const active = eligible.filter(item => phaseMap.get(item.id) === "active");
      // normalize() already orders by expiry; only the default view mixes it.
      const featured = order.value === "ending-soon" ? active : mixEndTimes(active);
      motionToggle.hidden = !featured.some(deal => endsWithinDay(deal.end, now));
      const view = JSON.stringify([batch, selected, todayOnly, expiryDay.format(now), order.value, price.value, fetching, error, visible.map(i => [i.id, phaseMap.get(i.id)])]);
      if (view !== lastView) {
        lastView = view;
        const focused = document.activeElement;
        const dealFocus = focused?.closest?.("[data-deal-id]")?.dataset.dealId;
        counter.hidden = error || fetching || activeCount === 0;
        deck.textContent = activeCount ? "Every clearance deal has its own countdown." : "Limited-time BrickLink deals from our store.";
        countNumber.textContent = error || fetching ? "—" : String(activeCount);
        countCaption.textContent = activeCount === 1 ? "Active deal" : "Active deals";
        heading.textContent = names.get(selected) + (todayOnly ? " · Ending Today (ET)" : "") + (price.value ? " · " + budgets.get(price.value) : "");
        todayButton.textContent = "Ending Today" + (fetching || error ? "" : " (" + todayCount + ")");
        todayButton.setAttribute("aria-pressed", String(todayOnly));
        summary.textContent = error ? "Unable to load deals right now." : fetching ? "Loading clearance deals…" :
          featured.length + (featured.length === 1 ? " item" : " items");
        for (const [key, button] of buttons) {
          const qty = key === "all" ? timed.length : timed.filter(item => item.category === key).length;
          button.textContent = names.get(key) + (fetching || error ? "" : " (" + qty + ")");
          button.setAttribute("aria-pressed", String(key === selected));
        }
        if (featured.length) {
          nodes = featured.map(item => card(item, phaseMap.get(item.id), () => !disposed && isVisibleDeal(item, clock(), api)));
          grid.replaceChildren(...nodes.map(item => item.article));
        } else if (fetching) {
          nodes = [];
          grid.replaceChildren();
        } else {
          nodes = [];
          const empty = el("div", "ppcl-empty");
          empty.append(el("strong", "", error ? "Clearance didn’t load" : todayOnly ? "No matching deals ending today" : price.value ? "No deals match this price filter" : selected === "all" ? "No clearance deals right now" : "No deals in this category right now"),
            el("p", "", error ? "Try again or shop our regular listings." : todayOnly ? "Today is based on Eastern Time (ET). View all deals to see other expiration dates." : price.value ? "Try another budget or view all deals." : "Check back for the next clearance drop."));
          if (error || selected !== "all" || price.value || todayOnly) {
            const action = el("button", "ppcl-filter", error ? "Try again" : "View all deals");
            action.type = "button";
            action.addEventListener("click", error ? read : () => { price.value = ""; todayOnly = false; setCategory("all"); buttons.get("all")?.focus(); });
            empty.append(action);
          }
          if (selected === "all") {
            const shop = el("a", "ppcl-back-shop", "Browse the shop");
            shop.href = "/#shop";
            empty.append(shop);
          }
          grid.replaceChildren(empty);
        }
        if (dealFocus) {
          const previous = nodes.find(n => n.article.dataset.dealId === dealFocus)?.article.querySelector(focused?.classList.contains("ppcl-cart-add") ? ".ppcl-cart-add" : ".ppcl-card-inner[href]");
          (previous || buttons.get(selected))?.focus({ preventScroll: true });
        }
      }
      for (const entry of nodes) {
        syncEndingBadge(entry, now);
        if (!entry.ticker) continue;
        const value = clockText(entry.end - now);
        if (entry.ticker.textContent !== value) entry.ticker.textContent = value;
        entry.article.classList.toggle("ppcl-ending", entry.end > now && entry.end - now <= 3600000);
      }
    }

    todayButton.addEventListener("click", () => { todayOnly = !todayOnly; refreshView(); });
    order.addEventListener("change", refreshView);
    price.addEventListener("change", refreshView);
    function setCategory(key) { selected = key; refreshView(); }
    for (const [key, button] of buttons) button.addEventListener("click", () => setCategory(key));
    let revision = 0;
    async function read() {
      if (disposed) return;
      const request = ++revision;
      fetching = !data.length;
      error = false;
      refreshView();
      try {
        const rows = await api.list();
        const cart=window.ppCartItems;
        await cart?.loadOffers?.(true);
        if (disposed || request !== revision) return;
        data = normalize(cart?.campaignDeal ? rows.map(row=>cart.campaignDeal(row)).filter(Boolean) : rows);
      } catch (_) {
        if (disposed || request !== revision) return;
        data = [];
        error = true;
      }
      fetching = false;
      batch += 1;
      refreshView();
    }
    function syncCartButtons() {
      const items = window.ppCartItems?.read();
      for (const entry of nodes) if (entry.syncCart) entry.syncCart(items);
    }
    function syncCartStorage(e) {
      if (e.key === window.ppCartItems?.key || e.key === null) syncCartButtons();
    }
    window.addEventListener("pp:cart-changed", syncCartButtons);
    window.addEventListener("pageshow", syncCartButtons);
    window.addEventListener("storage", syncCartStorage);
    const heartbeat = setInterval(refreshView, 1000);
    const detach = typeof api.subscribe === "function" ? api.subscribe(read) : null;
    function dispose() {
      if (disposed) return;
      disposed = true;
      clearInterval(heartbeat);
      window.removeEventListener("pp:cart-changed", syncCartButtons);
      window.removeEventListener("pageshow", syncCartButtons);
      window.removeEventListener("storage", syncCartStorage);
      ticker?.dispose();
      if (typeof detach === "function") detach();
      if (instances.get(root) === dispose) instances.delete(root);
    }
    instances.set(root, dispose);
    await read();
    return dispose;
  }

  window.PPClearanceStorefront = Object.freeze({ mount });
})();
