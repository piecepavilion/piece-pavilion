/* Piece Pavilion blog instrumentation. No visitor identifiers are created.
 * QA: add ?pp_qa=1 to an article URL (or use Staff's View live link).
 * The no-count mode stays in this tab's session until ?pp_qa=0.
 * A qualifying article is attempted at most once in each browser tab session.
 */
(function (w, d) {
  "use strict";
  var script = d.currentScript;
  if (!script || w.__ppBlogTrackingLoaded) return;
  w.__ppBlogTrackingLoaded = true;
  var slug = script.getAttribute("data-slug") || "";
  var readMin = parseInt(script.getAttribute("data-read-min"), 10) || 3;
  var QA_KEY = "pp:blog:qa:v1";
  var GA_ID = "G-X3DK777DPM";
  function getSession(key) {
    try { return w.sessionStorage.getItem(key); } catch (_) { return null; }
  }
  function setSession(key, value) {
    try { w.sessionStorage.setItem(key, value); } catch (_) {}
  }
  function clearSession(key) {
    try { w.sessionStorage.removeItem(key); } catch (_) {}
  }
  var qa = false;
  try {
    var flag = new URL(w.location.href).searchParams.get("pp_qa");
    if (flag === "0") clearSession(QA_KEY);
    if (flag === "1") { qa = true; setSession(QA_KEY, "1"); }
    if (d.referrer) {
      var ref = new URL(d.referrer);
      if (ref.origin === w.location.origin && /^\/employees(?:\/|$)/.test(ref.pathname)) {
        qa = true;
        if (flag !== "0") setSession(QA_KEY, "1");
      }
    }
  } catch (_) {}
  qa = qa || getSession(QA_KEY) === "1";
  if (qa) {
    // Don't load the Google tag at all for QA, or send a custom view.
    w["ga-disable-" + GA_ID] = true;
    return;
  }

  // Preserve the site's existing GA consent and normal reader pageviews.
  w.dataLayer = w.dataLayer || [];
  w.gtag = function () { w.dataLayer.push(arguments); };
  var consent = "denied";
  try {
    var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    var eu = /^(Europe\/|Atlantic\/Reykjavik|Atlantic\/Canary|Atlantic\/Faroe)/.test(tz);
    var stored = w.localStorage.getItem("pp_consent");
    consent = (!eu || stored === "granted") ? "granted" : "denied";
  } catch (_) {}
  w.gtag("consent", "default", {analytics_storage: consent, ad_storage: consent,
    ad_user_data: consent, ad_personalization: consent,
    wait_for_update: 500});
  w.gtag("js", new Date());
  w.gtag("config", GA_ID);
  var ga = d.createElement("script");
  ga.async = true;
  ga.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
  d.head.appendChild(ga);

  if (!/^[a-z0-9][a-z0-9-]{1,80}$/.test(slug)) return;
  var key = "pp:blog:view:v1:" + slug;
  if (getSession(key) === "1") return;
  var targetMs = Math.min(60, Math.max(30, Math.round(readMin * 60 * 0.5))) * 1000;
  var fired = false, activeSince = null, elapsed = 0, timer = null;
  function visible() { return d.visibilityState === "visible"; }
  function stopClock() {
    if (activeSince !== null) {
      elapsed += Math.max(0, Date.now() - activeSince);
      activeSince = null;
    }
    if (timer !== null) { w.clearTimeout(timer); timer = null; }
  }
  function currentMs() {
    return elapsed + (activeSince === null ? 0 : Math.max(0, Date.now() - activeSince));
  }
  function fire() {
    if (fired || !visible() || activeSince === null) return;
    // Mark the tab before sending. An ambiguous network error is not retried:
    // a lost response may follow a successful counter increment.
    if (getSession(key) === "1") { fired = true; stopClock(); return; }
    fired = true;
    setSession(key, "1");
    stopClock();
    try {
      var post = w.fetch("/api/views/track", {method: "POST",
        headers: {"content-type": "application/json"},
        body: JSON.stringify({slug: slug}), keepalive: true});
      if (post && typeof post.catch === "function") post.catch(function () {});
    } catch (_) {}
  }
  function schedule() {
    if (fired || !visible()) return;
    if (activeSince === null) activeSince = Date.now();
    if (timer !== null) w.clearTimeout(timer);
    var remaining = Math.max(0, targetMs - currentMs());
    if (!remaining) { fire(); return; }
    timer = w.setTimeout(function () {
      timer = null;
      if (!visible()) return;
      if (currentMs() >= targetMs) fire();
      else schedule();
    }, remaining);
  }
  function onScroll() {
    if (fired || !visible() || activeSince === null) return;
    var doc = d.documentElement;
    var depth = (w.scrollY + w.innerHeight) / Math.max(doc.scrollHeight, 1);
    if (depth >= 0.95 || currentMs() >= targetMs) fire();
  }
  function onVisibility() {
    if (visible()) schedule(); else stopClock();
  }
  function start() {
    w.addEventListener("scroll", onScroll, {passive: true});
    d.addEventListener("visibilitychange", onVisibility);
    w.addEventListener("pagehide", stopClock);
    w.addEventListener("pageshow", onVisibility);
    onVisibility();
  }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", start, {once: true});
  else start();
})(window, document);
