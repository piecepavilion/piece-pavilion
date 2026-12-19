/* One sitewide Newsroom switch. Free of storage, analytics, and third-party calls. */
(() => {
  "use strict";
  const publicPath = "/spotlight/data.json?section=newsroom-status";
  const staffPath = "/employees/api/spotlight/newsroom-status";
  const newsroomUrl = "/spotlight/";
  const releaseUrl = "/blog/coming-soon/";
  const section = document.getElementById("pp-newsroom-magazine");
  const banner = document.getElementById("pp-blog-newsroom-link");
  const button = document.getElementById("pp-newsroom-toggle");
  const status = document.getElementById("pp-newsroom-status");

  async function request(path, options) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const r = await fetch(path, { ...options, cache:"no-store", signal:controller.signal });
      if (!r.ok) throw new Error("Could not check Newsroom status");
      const state = await r.json();
      if (typeof state?.open !== "boolean") throw new Error("Invalid Newsroom status");
      return state.open;
    } finally { clearTimeout(timer); }
  }

  if (banner || section) {
    // Both entry points have an explicit, stock default for disabled JS or errors.
    request(publicPath, { credentials:"omit" }).then(open => {
      if (!open) return;
      if (banner) {
        banner.href = newsroomUrl;
        banner.textContent = "Newsroom Crazy LEGO News Updates →";
      }
      if (section) {
        document.getElementById("pp-newsroom-closed").hidden = true;
        if (window.self === window.top) {
          document.getElementById("root").hidden = false;
          document.dispatchEvent(new Event("pp:newsroom-open"));
        }
        if (typeof window.PPMagazine?.mount === "function") window.PPMagazine.mount(section);
      }
    }).catch(() => {
      if (banner) banner.href = releaseUrl;
    });
  }

  if (!button || !status) return;
  let open = null;
  let busy = false;
  const show = (message) => {
    button.textContent = open === null ? "Retry Newsroom status" : open ? "Close Newsroom" : "Open Newsroom";
    button.disabled = false;
    status.textContent = message || (open ? "Open to visitors from the Blog." : "Closed. The Blog links to New Releases.");
  };
  async function update() {
    if (busy) return;
    busy = true;
    button.disabled = true;
    try {
      if (open === null) {
        open = await request(staffPath, { credentials:"same-origin" });
        show();
      } else {
        open = await request(staffPath, {
          method:"POST", credentials:"same-origin", headers:{"Content-Type":"application/json"},
          body:JSON.stringify({ open:!open })
        });
        show(open ? "Opened. The Blog will link to Newsroom." : "Closed. The Blog will link to New Releases.");
      }
    } catch (_) {
      const saving = open !== null;
      open = null;
      show(saving ? "Couldn’t confirm the save. Retry to check the current status." : "Couldn’t read the Newsroom status. Try again.");
    } finally { busy = false; }
  }
  button.addEventListener("click", update);
  update();
})();
