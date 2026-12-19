(() => {
  "use strict";
  const note = document.querySelector("#early-shelf-note p");
  if (!note) return;
  // The public blog index excludes drafts and withheld posts. Never query Staff.
  fetch("/blog/", { credentials:"omit", redirect:"error", cache:"no-cache" })
    .then(response => response.ok ? response.text() : "")
    .then(html => {
      const doc = new DOMParser().parseFromString(html, "text/html");
      const matches = [...doc.querySelectorAll(".blog-listing a.blog-card[data-published-date]")].filter(a => {
        const title = (a.querySelector("h2")?.textContent || "").toLowerCase();
        const path = a.getAttribute("href") || "";
        return /^\/blog\/[a-z0-9-]*kohls[a-z0-9-]*\/$/.test(path)
          && /kohl[’']?s/.test(title) && /january|early/.test(title);
      });
      if (matches.length !== 1) return;
      const link = document.createElement("a");
      link.href = matches[0].getAttribute("href");
      link.textContent = "Read about our Kohl’s find";
      note.append(" ", link, ".");
    })
    .catch(() => {}); // A missing/unpublished article must not leave a broken link.
})();
