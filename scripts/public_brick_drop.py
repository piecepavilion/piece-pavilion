"""Canonical public-only Brick Drop footer rendering and offline migration."""
from pathlib import Path
import re
import subprocess
import sys

FRAGMENT = Path(__file__).with_suffix(".html").read_text(encoding="utf-8")
CSS_LINK = '  <link rel="stylesheet" href="/brick-drop-footer.css?v=20261203" />\n'
NEWSLETTER = re.compile(r'<section\b[^>]*\bid="newsletter"[^>]*>[\s\S]*?</section>', re.I)
OLD_NOTE = re.compile(r'<!-- ===== NEWSLETTER \(wired to Kit form 9514041\) ===== -->')
KIT_SCRIPT = re.compile(
    r'^[ \t]*<script\b[^>]*src=["\']https://f\.convertkit\.com/ckjs/ck\.5\.js["\'][^>]*>'
    r'\s*</script>[ \t]*\r?\n?', re.I | re.M
)
SITE_FOOTER = re.compile(r'^[ \t]*<footer\b[^>]*\bclass="footer(?:\s|")[^>]*>', re.I | re.M)


def render_footer(contact_anchor="", contact_line=""):
    result = FRAGMENT.rstrip("\n")
    for key, value in (("CONTACT_ANCHOR", contact_anchor), ("CONTACT_LINE", contact_line)):
        placeholder = "{{" + key + "}}"
        if value:
            result = result.replace(placeholder, value)
        else:
            result = re.sub(r"^ +"+re.escape(placeholder)+r"\n", "", result, flags=re.M)
    return result


def add_brick_drop(html, *, insert_if_missing=True):
    """Change only the exact signup area and Kit script; preserve other bytes."""
    html = OLD_NOTE.sub("<!-- ===== NEWSLETTER ===== -->", html)
    html = KIT_SCRIPT.sub("", html)
    old = NEWSLETTER.search(html)
    if old and 'class="pp-brickdrop"' not in old.group(0):
        line = re.search(r'<p class="newsletter-contact">[\s\S]*?</p>', old.group(0))
        anchor = re.search(r'<span id="contact"></span>', old.group(0))
        section = render_footer(anchor.group(0) if anchor else "", line.group(0) if line else "")
        html = html[:old.start()] + section.lstrip() + html[old.end():]
    elif not old and insert_if_missing:
        section = '  <!-- ===== NEWSLETTER ===== -->\n' + render_footer() + '\n'
        footer = SITE_FOOTER.search(html)
        if not footer:
            # Finder's plain footer and specialty pages without site footers.
            footer = re.search(r'^[ \t]*<footer>[ \t]*$', html, re.I | re.M)
        if footer:
            html = html[:footer.start()] + section + html[footer.start():]
        elif re.search(r'</main>', html, re.I):
            html = re.sub(r'</main>', lambda m: m[0]+"\n"+section, html, count=1, flags=re.I)
        else:
            html = re.sub(r'</body>', lambda m: section+m[0], html, count=1, flags=re.I)
    if 'class="pp-brickdrop"' in html and '/brick-drop-footer.css?' not in html:
        html = re.sub(r'</head>', lambda m: CSS_LINK+m[0], html, count=1, flags=re.I)
    return html


def public_path(path):
    if path == "blog/_template.html":
        return True
    segments = Path(path).parts
    return bool(segments) and not any(part.startswith(("_", ".")) for part in segments) \
        and segments[0] != "employees" and path.endswith("index.html")


def migrate(root):
    paths = subprocess.check_output(["git","-C",str(root),"ls-files","-z","*.html"]).decode().split("\0")
    updated = []
    for path in paths:
        if not public_path(path):
            continue
        target = root / path
        original = target.read_bytes().decode("utf-8")
        if re.search(r'<meta\b[^>]*http-equiv=["\']?refresh', original, re.I):
            continue
        new = add_brick_drop(original)
        if original != new:
            target.write_bytes(new.encode("utf-8"))
            updated.append(path)
    return updated


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: public_brick_drop.py PRIVATE_CHECKOUT")
    for item in migrate(Path(sys.argv[1])):
        print(item)
