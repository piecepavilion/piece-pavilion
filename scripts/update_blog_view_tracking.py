"""Migrate the exact legacy blog analytics blocks to the shared QA-aware tracker.
Only recognized Google Analytics + view-counter scripts are changed. Never edits
article body, title, slug, other scripts or the live counters.
Run before the blog listing rebuild. --stage adds only files this utility changed.
"""
import argparse
from pathlib import Path
import re
import subprocess

GA_BLOCK = "<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}try{var _tz=(Intl.DateTimeFormat().resolvedOptions().timeZone||'');var _eu=/^(Europe\\/|Atlantic\\/Reykjavik|Atlantic\\/Canary|Atlantic\\/Faroe)/.test(_tz);var _st=localStorage.getItem('pp_consent');var _s=(!_eu||_st==='granted')?'granted':'denied';gtag('consent','default',{analytics_storage:_s,ad_storage:_s,ad_user_data:_s,ad_personalization:_s,wait_for_update:500});}catch(e){gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});}</script>\n  <script async src=\"https://www.googletagmanager.com/gtag/js?id=G-X3DK777DPM\"></script>\n  <script>\n    window.dataLayer = window.dataLayer || [];\n    function gtag(){dataLayer.push(arguments);}\n    gtag('js', new Date());\n    gtag('config', 'G-X3DK777DPM');\n  </script>"
TRACK_TEMPLATES = (
    "<!-- View counter: fires once per page load when the reader is \"real\"\n       (scrolled to end, stayed half the reading time, or stayed 60s+).\n       Each refresh is a new chance to count. -->\n  <script>\n  (function(){\n    try {\n      var slug = \"@@SLUG@@\";\n      var readMin = parseInt(\"@@READ@@\", 10) || 3;\n      if (!slug || !/^[a-z0-9][a-z0-9-]{1,80}$/.test(slug)) return;\n\n      var fired = false;\n      var start = Date.now();\n      var halfSec = Math.max(30, Math.round(readMin * 60 * 0.5));\n      var hardSec = 60;\n\n      function qualifies() {\n        var sec = (Date.now() - start) / 1000;\n        var doc = document.documentElement;\n        var scrollDepth = (window.scrollY + window.innerHeight) / Math.max(doc.scrollHeight, 1);\n        return scrollDepth >= 0.95 || sec >= halfSec || sec >= hardSec;\n      }\n\n      function fire() {\n        if (fired) return;\n        if (!qualifies()) return;\n        fired = true;\n        try {\n          fetch(\"/api/views/track\", {\n            method: \"POST\",\n            headers: {\"content-type\": \"application/json\"},\n            body: JSON.stringify({slug: slug}),\n            keepalive: true\n          });\n        } catch(e){}\n      }\n\n      window.addEventListener(\"scroll\", fire, {passive: true});\n      setTimeout(fire, hardSec * 1000);\n      setTimeout(fire, halfSec * 1000);\n      document.addEventListener(\"visibilitychange\", function(){\n        if (document.visibilityState === \"hidden\") fire();\n      });\n    } catch(e){}\n  })();\n  </script>",
    "<!-- pp-view-tracker -->\n<script>\n(function(){\n  try {\n    var slug = \"@@SLUG@@\";\n    var readMin = @@READ@@;\n    if (!slug || !/^[a-z0-9][a-z0-9-]{1,80}$/.test(slug)) return;\n    var fired = false;\n    var start = Date.now();\n    var halfSec = Math.max(30, Math.round(readMin * 60 * 0.5));\n    var hardSec = 60;\n    function qualifies(){\n      var sec = (Date.now() - start) / 1000;\n      var doc = document.documentElement;\n      var depth = (window.scrollY + window.innerHeight) / Math.max(doc.scrollHeight, 1);\n      return depth >= 0.95 || sec >= halfSec || sec >= hardSec;\n    }\n    function fire(){\n      if (fired) return;\n      if (!qualifies()) return;\n      fired = true;\n      try { fetch(\"/api/views/track\", {method:\"POST\", headers:{\"content-type\":\"application/json\"}, body: JSON.stringify({slug: slug}), keepalive: true}); } catch(e){}\n    }\n    window.addEventListener(\"scroll\", fire, {passive: true});\n    setTimeout(fire, hardSec * 1000);\n    setTimeout(fire, halfSec * 1000);\n    document.addEventListener(\"visibilitychange\", function(){ if (document.visibilityState === \"hidden\") fire(); });\n  } catch (e) {}\n})();\n</script>",
)
SCRIPT_URL = "/blog/view-tracking.js?v=20261228-no-count-1"
SLUG = r"(?:[a-z0-9][a-z0-9-]{1,80}|\{\{SLUG\}\})"
READ = r"(?:\d{1,2}|\{\{READING_TIME_MIN\}\})"
PATTERNS = tuple(
    re.compile(re.escape(t).replace(re.escape("@@SLUG@@"), "(?P<slug>" + SLUG + ")")
               .replace(re.escape("@@READ@@"), "(?P<read>" + READ + ")"))
    for t in TRACK_TEMPLATES
)


def shared_tag(slug, read):
    return (f'<script src="{SCRIPT_URL}" data-slug="{slug}" '
            f'data-read-min="{read}"></script>')


def migrate(source, expected_slug):
    """Return unchanged source for an already normalized page or non-article."""
    if SCRIPT_URL in source:
        tag_pattern = re.compile(r'<script src="' + re.escape(SCRIPT_URL)
                                 + r'" data-slug="(?P<slug>' + SLUG
                                 + r')" data-read-min="(?P<read>' + READ + r')"></script>')
        tags = list(tag_pattern.finditer(source))
        if (len(tags) != 1 or tags[0]["slug"] != expected_slug
                or "/api/views/track" in source or "googletagmanager.com/gtag/js" in source):
            raise ValueError(f"{expected_slug}: mixed or unexpected tracking scripts")
        return source
    if "/api/views/track" not in source:
        return source
    matches = [m for p in PATTERNS for m in p.finditer(source)]
    if (len(matches) != 1 or source.count(GA_BLOCK) != 1
            or source.count("/api/views/track") != 1
            or source.count("googletagmanager.com/gtag/js") != 1):
        raise ValueError(f"{expected_slug}: unknown legacy tracking markup; no rewrite")
    m = matches[0]
    slug, read = m["slug"], m["read"]
    if slug != expected_slug:
        raise ValueError(f"{expected_slug}: legacy slug mismatch")
    if read.isdigit() and not 1 <= int(read) <= 60:
        raise ValueError(f"{expected_slug}: unexpected reading time")
    ga_start = source.index(GA_BLOCK)
    head_end = source.lower().find("</head>")
    if not (0 <= ga_start < head_end < m.start()):
        raise ValueError(f"{expected_slug}: unexpected tracking placement")
    # The two substitutions leave all remaining bytes intact.
    return (source[:m.start()] + source[m.end():]).replace(
        GA_BLOCK, shared_tag(slug, read), 1)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--stage", action="store_true")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    paths = sorted(root.glob("blog/*/index.html"))
    template = root / "blog/_template.html"
    if template.is_file():
        paths.append(template)
    changed = {}
    for path in paths:
        original = path.read_bytes().decode("utf-8")
        expected = "{{SLUG}}" if path == template else path.parent.name
        result = migrate(original, expected)
        if result != original:
            changed[path] = result.encode("utf-8")
    # All files must validate before writing any. Stage only these mutations
    # BEFORE the listing rebuild makes its unrelated generated edits.
    for path, data in changed.items():
        path.write_bytes(data)
    if args.stage and changed:
        subprocess.run(["git", "add", "--"] + [str(p.relative_to(root)) for p in changed],
                       cwd=root, check=True)
    print(f"Blog tracking: updated {len(changed)} files")


if __name__ == "__main__":
    main()
