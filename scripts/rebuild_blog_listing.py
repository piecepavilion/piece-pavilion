"""Rebuild blog/index.html's post cards and the "New on the Blog" banner
from every blog/<slug>/index.html on disk.

Triggered by .github/workflows/rebuild-blog-listing.yml on push to any
file under blog/ except the listing itself and the template. Also runs
on workflow_dispatch.

Each blog post's own index.html is the source of truth:
  - <title> tag                  -> card headline (bar after " | ")
  - <meta name="description">    -> card body paragraph
  - JSON-LD "datePublished"      -> card date
  - folder name                  -> slug + url
  - /thumb/<slug>.png if present -> card thumb; otherwise one is generated
    with Pillow + the committed Fredoka TTF so the auto-published posts
    match the hand-made thumbnails pixel-for-pixel on brand.
"""

import html
from datetime import datetime, timezone
import io
import json
import os
import re
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BLOG_DIR = os.path.join(ROOT, "blog")
LISTING = os.path.join(BLOG_DIR, "index.html")
HOMEPAGE = os.path.join(ROOT, "index.html")
THUMB_DIR = os.path.join(ROOT, "thumb")
FONT_BOLD = os.path.join(ROOT, "scripts", "fonts", "Fredoka-Bold.ttf")
FONT_SEMI = os.path.join(ROOT, "scripts", "fonts", "Fredoka-SemiBold.ttf")
LOGO = os.path.join(ROOT, "logo-white.png")

# Skip these — they are not real posts.
SKIP = {"index.html", "_template.html", "blog.css"}


def parse_post(slug_dir):
    """Return (date_iso, dict) for one blog/<slug>/index.html or None."""
    path = os.path.join(BLOG_DIR, slug_dir, "index.html")
    if not os.path.isfile(path):
        return None
    with open(path, "r", encoding="utf-8") as f:
        html_txt = f.read()

    def m(pat, flags=re.I | re.S):
        r = re.search(pat, html_txt, flags)
        return r.group(1).strip() if r else None

    full_title = m(r"<title>([^<]+)</title>")
    if full_title:
        title = html.unescape(full_title.split("|")[0].strip())
    else:
        title = slug_dir.replace("-", " ").title()
    # Capture must stop at the SAME quote type that opened the attribute, so a
    # description containing a raw apostrophe inside a double-quoted meta tag
    # does not get truncated at the apostrophe.
    desc_m = re.search(
        r'<meta\s+name=["\']description["\']\s+content=(?:"([^"]*)"|\'([^\']*)\')',
        html_txt, re.I | re.S,
    )
    desc = ""
    if desc_m:
        desc = html.unescape((desc_m.group(1) or desc_m.group(2) or "").strip())

    # datePublished from JSON-LD; fall back to today only as last resort.
    date_iso = None
    jsonld = re.findall(r'<script type="application/ld\+json">(.+?)</script>',
                        html_txt, re.S)
    for block in jsonld:
        try:
            d = json.loads(block)
        except json.JSONDecodeError:
            continue
        entries = d if isinstance(d, list) else [d]
        for e in entries:
            if isinstance(e, dict) and e.get("datePublished"):
                date_iso = e["datePublished"][:10]
                break
        if date_iso:
            break
    if not date_iso:
        return None  # drop posts with no date rather than guess

    thumb_png = os.path.join(ROOT, "thumb", slug_dir + ".png")
    has_thumb = os.path.isfile(thumb_png)
    return (date_iso, {
        "slug": slug_dir,
        "title": title,
        "desc": desc,
        "date_iso": date_iso,
        "date_display": format_date(date_iso),
        "has_thumb": has_thumb,
        "reading_time_min": byline_reading_time(html_txt),
    })


def format_date(iso):
    """2026-10-29 -> October 29, 2026."""
    y, m, d = iso.split("-")
    months = ["January", "February", "March", "April", "May", "June",
              "July", "August", "September", "October", "November", "December"]
    return "%s %d, %s" % (months[int(m) - 1], int(d), y)


STOPWORDS = {"a", "an", "the", "to", "of", "and", "or", "in", "on", "for",
             "by", "at", "is", "with", "from", "as", "how", "what", "which",
             "that", "than", "then", "but", "its", "it's"}


def _fit_font(draw, text, path, max_width, target_size, min_size=24):
    """Pick the largest Fredoka Bold size that fits text within max_width."""
    size = target_size
    while size > min_size:
        f = ImageFont.truetype(path, size)
        w = draw.textbbox((0, 0), text, font=f)[2]
        if w <= max_width:
            return f
        size -= 2
    return ImageFont.truetype(path, min_size)


# Per-category LEGO palette for auto-generated thumbnails. Each entry is
# (bright, dark, text_ink, label_ink). The gradient goes dark top-left to
# bright bottom-right. GOLD takes dark ink since white-on-yellow is unreadable.
THUMB_PALETTE = {
    # key:            bright             dark               text ink           label ink
    "guide":         ((227,   0,  11), (155,   0,   8), (255, 255, 255), (255, 255, 255, 230)),
    "news":          ((255, 206,   0), (180, 142,   0), ( 21,  21,  31), ( 21,  21,  31, 220)),
    "minifig":       (( 28, 138, 214), ( 14,  82, 140), (255, 255, 255), (255, 255, 255, 230)),
    "sets":          (( 60, 158,  79), ( 36, 100,  48), (255, 255, 255), (255, 255, 255, 230)),
    "parts":         ((139,  92, 246), ( 76,  29, 149), (255, 255, 255), (255, 255, 255, 230)),  # purple — swapped off near-black so only seller-guide reads as black
    # Seller Guide series — Dad's BrickLink-sellers' tips posts. Black
    # covers, simple, consistent across the whole series.
    "seller-guide":  (( 50,  50,  60), ( 10,  10,  15), (255, 255, 255), (255, 255, 255, 230)),
}

def thumb_category(title, slug=None):
    """Pick a category key from the title using the same patterns the blog
    listing uses. First match wins, so order matters: minifig before parts
    (both mention 'piece'), guide before news (both can mention a year)."""
    t = (title or "").lower()
    import re as _re
    # Seller Guide wins first -- these posts carry a BrickLink-seller branding
    # and need the black palette, even though they'd also match "guide".
    if _re.search(r"seller.?guide|bricklink seller|guide for.*seller|bricklink.?blog|bricklink.?guide", t):
        return "seller-guide"
    if _re.search(r"minifig|minifigure", t):            return "minifig"
    if _re.search(r"\bset(s)?\b|advent|retir", t):      return "sets"
    if _re.search(r"how to|guide|tips|tricks|collect|spot", t): return "guide"
    if _re.search(r"part|piece|brick", t):              return "parts"
    if _re.search(r"now on|20\d\d|new|release|announced|black friday|cyber monday", t):
        return "news"
    return "guide"  # safe default — matches the sitewide brand accent


def generate_thumb_png(title, slug, out_path):
    """Render a 1200x600 PNG thumbnail matching the hand-made PNG style:
    LEGO-palette diagonal gradient (color picked per category), small
    'PIECE PAVILION' label centered above a big Title Case phrase in
    Fredoka Bold, small seal logo in top-right."""
    W, H = 1200, 600
    cat = SUBJECT_COVER_PALETTES.get(slug, thumb_category(title, slug))
    bright, dark, ink, label_ink = THUMB_PALETTE[cat]

    # Diagonal gradient from dark (top-left) to bright (bottom-right).
    base = Image.new("RGB", (W, H))
    px = base.load()
    for y in range(H):
        for x in range(W):
            t = (x + y) / (W + H)
            r = int(dark[0] + (bright[0] - dark[0]) * t)
            g = int(dark[1] + (bright[1] - dark[1]) * t)
            b = int(dark[2] + (bright[2] - dark[2]) * t)
            px[x, y] = (r, g, b)
    img = base
    draw = ImageDraw.Draw(img)

    # Seal logo in top-right, same visual size as the hand-made thumbs
    # (~140px on a 1200x600 canvas).
    try:
        seal = Image.open(LOGO).convert("RGBA")
        seal_sz = 140
        seal = seal.resize((seal_sz, seal_sz), Image.LANCZOS)
        img.paste(seal, (W - seal_sz - 50, 50), seal)
    except Exception as e:
        print("  WARN: logo paste failed: %s" % e)

    # 'PIECE PAVILION' small label centered horizontally above the title.
    label = "PIECE PAVILION"
    label_font = ImageFont.truetype(FONT_SEMI, 36)
    lb = draw.textbbox((0, 0), label, font=label_font)
    lw = lb[2] - lb[0]
    draw.text(((W - lw) // 2, 180), label, font=label_font, fill=label_ink)

    # Big phrase in Fredoka Bold, centered horizontally.
    phrase = thumb_phrase(title, slug)
    for warning in cover_copy_warnings(title, phrase):
        print("  COVER REVIEW %s: %s" % (slug, warning))
    if slug not in THUMB_PHRASE_OVERRIDES and slug not in SUBJECT_COVER_OVERRIDES:
        # Full-title fallback: fit all words, never silently truncate the subject.
        lines = phrase.split("\n")
        gap = 10
        for size in range(140, 7, -2):
            font = ImageFont.truetype(FONT_BOLD, size)
            boxes = [draw.textbbox((0, 0), line, font=font) for line in lines]
            total = sum(b[3] - b[1] for b in boxes) + gap * (len(lines) - 1)
            if total <= 280 and max(b[2] - b[0] for b in boxes) <= W - 120:
                break
        else:
            raise ValueError("Title too long for cover; specify an editorial cover phrase")
        top = 245 + (280 - total) / 2
        for line, box in zip(lines, boxes):
            x = (W - (box[2] - box[0])) / 2 - box[0]
            y = top - box[1]
            validate_cover_bounds(draw, line, font, x, y, W, H)
            draw.text((x + 3, y + 4), line, font=font, fill=(0, 0, 0, 120))
            draw.text((x, y), line, font=font, fill=ink)
            top += box[3] - box[1] + gap
    elif "\n" in phrase:
        # Two-line series covers: center each visible line and the complete
        # title block below the brand label. Keep other thumbnails unchanged.
        lines = phrase.split("\n")
        fonts = [_fit_font(draw, line, FONT_BOLD, W - 120,
                           152 if i == 0 else 80, min_size=60)
                 for i, line in enumerate(lines)]
        boxes = [draw.textbbox((0, 0), line, font=font)
                 for line, font in zip(lines, fonts)]
        gap = 24
        total_height = sum(box[3] - box[1] for box in boxes) + gap * (len(lines) - 1)
        top = 245 + (280 - total_height) / 2
        for line, font, box in zip(lines, fonts, boxes):
            x = (W - (box[2] - box[0])) / 2 - box[0]
            y = top - box[1]
            validate_cover_bounds(draw, line, font, x, y, W, H)
            draw.text((x + 3, y + 4), line, font=font, fill=(0, 0, 0, 120))
            draw.text((x, y), line, font=font, fill=ink)
            top += box[3] - box[1] + gap
    else:
        font = _fit_font(draw, phrase, FONT_BOLD, W - 120, 180, min_size=72)
        bbox = draw.textbbox((0, 0), phrase, font=font)
        text_w = bbox[2] - bbox[0]
        text_h = bbox[3] - bbox[1]
        x = (W - text_w) // 2
        y = (H - text_h) // 2 + 20
        validate_cover_bounds(draw, phrase, font, x, y, W, H)
        # Soft drop shadow for depth. On gold the dark text already pops;
        # the shadow still softens the edge.
        shadow = (0, 0, 0, 120) if ink == (255, 255, 255) else (255, 255, 255, 90)
        draw.text((x + 3, y + 4), phrase, font=font, fill=shadow)
        draw.text((x, y), phrase, font=font, fill=ink)
    img.save(out_path, "PNG", optimize=True)


# Explicitly approved thumbnail wording. Full article titles stay unchanged.
THUMB_PHRASE_OVERRIDES = {
    "bricklink-sos-part-4-possible-causes": "BrickLink SOS\nPart 4",
    "bricklink-sos-part-3-monday-outage": "BrickLink SOS\nPart 3",
    "bricklink-sos-part-2-november-2026": "BrickLink SOS\nPart 2",
    "bricklink-sos-november-2026-outage": "BrickLink SOS\nPart 1",
}


# Curated display phrases retain the complete subject and differentiate series.
# For future posts, add a reviewed phrase here before publishing, and inspect its
# cover at card size. If no phrase is available, render the full title safely.
SUBJECT_COVER_OVERRIDES = {
    "guess-that-part-16880c24": "Guess the\nPart",
    "where-did-lego-s-year-of-the-goat-go-8de2c907": "Year of\nThe Goat",
    "bricklink-pauses-new-accounts-but-better-seller-tools-are-coming-7b112571": "What’s Up\nwith BrickLink?",
    "lego-botanicals-single-flower-sets-2027": "Botanicals\nSingle Flowers",
    "how-to-scan-a-lego-minifigure-box": "Minifig\nBox Scan",
    "lego-minifigures-series-30-full-lineup": "Series 30\nFull Lineup",
    "boston-logan-lego-store-terminal-c": "Boston Logan\nLEGO Store",
    "lego-ideas-star-wars-marvel-hope-assembles-vote": "Star Wars\nMeets Marvel",
    "lego-clock-tower-20-years-of-modular-buildings": "Clock Tower\n20 Years",
    "how-to-use-bricklink-studio-2f01d2de": "BrickLink\nStudio",
    "how-to-sort-a-mixed-lego-bin-8c19744b": "Mixed LEGO\nSorting",
    "lego-minifigures-series-30-where-is-the-celebration": "Series 30\nCelebration?",
    "lego-easter-bunny-surprise-december-2026": "Easter Bunny\nOffer Ended",
    "how-to-buy-lego-on-bricklink-a-beginner-s-guide-part-2-89e13f12": "BrickLink Buying\nPart 2",
    "how-to-spot-fake-lego-minifigures": "Fake Minifigs\n5 Checks",
    "name-that-lego-piece": "71 LEGO\nPart Names",
    "lego-super-mario-minifigures-2027": "Super Mario\nMinifigures",
    "lego-shrek-minifigures-2026": "Shrek\nMinifigures",
    "lego-et-2026": "E.T.\nNew LEGO Set",
    "lego-olivia-rodrigo-2026": "Olivia Rodrigo\nLEGO Sets",
    "how-to-collect-lego-minifigures": "Collecting\nMinifigures",
    "best-lego-gifts-for-dad": "LEGO Gifts\nfor Dad",
    "is-used-lego-worth-buying": "Used LEGO\nWorth It?",
    "summer-lego-building-ideas": "Summer LEGO\n10 Build Ideas",
    "now-on-instagram": "Piece Pavilion\non Instagram"
}
SUBJECT_COVER_PALETTES = {
    "lego-botanicals-single-flower-sets-2027": "sets",
    "how-to-scan-a-lego-minifigure-box": "minifig",
    "lego-minifigures-series-30-full-lineup": "minifig",
    "boston-logan-lego-store-terminal-c": "news",
    "lego-ideas-star-wars-marvel-hope-assembles-vote": "guide",
    "lego-clock-tower-20-years-of-modular-buildings": "guide",
    "how-to-use-bricklink-studio-2f01d2de": "guide",
    "how-to-sort-a-mixed-lego-bin-8c19744b": "guide",
    "lego-minifigures-series-30-where-is-the-celebration": "minifig",
    "lego-easter-bunny-surprise-december-2026": "guide",
    "how-to-buy-lego-on-bricklink-a-beginner-s-guide-part-2-89e13f12": "guide",
    "how-to-spot-fake-lego-minifigures": "minifig",
    "name-that-lego-piece": "parts",
    "lego-super-mario-minifigures-2027": "guide",
    "lego-shrek-minifigures-2026": "sets",
    "lego-et-2026": "minifig",
    "lego-olivia-rodrigo-2026": "news",
    "how-to-collect-lego-minifigures": "news",
    "best-lego-gifts-for-dad": "guide",
    "is-used-lego-worth-buying": "news",
    "summer-lego-building-ideas": "guide",
    "now-on-instagram": "parts"
}


def thumb_phrase(title, slug=None):
    if slug in SUBJECT_COVER_OVERRIDES:
        return SUBJECT_COVER_OVERRIDES[slug]
    if slug in THUMB_PHRASE_OVERRIDES:
        return THUMB_PHRASE_OVERRIDES[slug]
    from textwrap import wrap
    title = " ".join(html.unescape(title or "").split()) or "New Post"
    return "\n".join(wrap(title, width=26, break_long_words=False,
                           break_on_hyphens=False))


def cover_copy_warnings(title, phrase):
    """Deterministic copy checks; semantic accuracy still needs human review."""
    generic = STOPWORDS | {"new", "post", "blog", "news", "update", "updates",
                           "lego", "brick", "did", "up", "go", "here", "today"}
    def keys(text):
        words = re.findall(r"[a-z0-9]+", html.unescape(text or "").lower())
        return {w.rstrip("s") for w in words if w not in generic and len(w) > 1}
    warnings = []
    if not keys(title):
        warnings.append("The article title needs a specific subject.")
    if not keys(phrase):
        warnings.append("The cover needs a specific subject.")
    if not (keys(title) & keys(phrase)):
        warnings.append("Title and cover have no shared specific words; verify the subject.")
    if phrase.strip().endswith(("...", "…")):
        warnings.append("Cover wording appears truncated.")
    return warnings


def validate_cover_bounds(draw, line, font, x, y, width, height):
    # Include the shadow and retain a safe margin around the title block.
    box = draw.textbbox((x, y), line, font=font)
    if box[0] < 50 or box[2] + 3 > width - 50 or box[1] < 230 or box[3] + 4 > height - 35:
        raise ValueError("Cover text does not fit safely: %r" % line)


def thumb_query(slug):
    if slug in SUBJECT_COVER_OVERRIDES:
        return "?v=20261228-subject-covers"
    if slug in THUMB_PHRASE_OVERRIDES:
        return "?v=20261107-sos-parts"
    return ""


def pick_related(all_posts, current_slug):
    """Return up to 3 related posts for the given slug. Same category first
    (so a minifig post links to other minifig posts), then newest other
    posts to fill. Never includes the current post. all_posts must already
    be sorted newest-first."""
    current = next((p for p in all_posts if p["slug"] == current_slug), None)
    if not current:
        return []
    cur_cat = thumb_category(current["title"])
    same = [p for p in all_posts
            if p["slug"] != current_slug
            and thumb_category(p["title"]) == cur_cat]
    other = [p for p in all_posts
             if p["slug"] != current_slug
             and thumb_category(p["title"]) != cur_cat]
    picks = same[:3]
    if len(picks) < 3:
        picks += other[:3 - len(picks)]
    return picks


def render_related(related):
    """Return the full <!-- RELATED-START --> ... <!-- RELATED-END --> block
    for a post. Empty string when there are no related posts."""
    if not related:
        return ""
    cards = []
    for p in related:
        card = (
            '      <a href="/blog/{slug}/" class="related-card">\n'
            '        <div class="related-card-thumb"><img src="/thumb/{slug}.png{version}" alt="" loading="lazy" /></div>\n'
            '        <div class="related-card-body">\n'
            '          <h3>{title}</h3>\n'
            '          <span class="related-card-link">Read &rarr;</span>\n'
            '        </div>\n'
            '      </a>'
        ).format(slug=p["slug"], title=html.escape(p["title"]), version=thumb_query(p["slug"]))
        cards.append(card)
    return (
        '  <!-- RELATED-START -->\n'
        '  <section class="related-posts" aria-labelledby="related-heading">\n'
        '    <div class="related-posts-inner">\n'
        '      <h2 id="related-heading">You might also like</h2>\n'
        '      <div class="related-grid">\n'
        + "\n".join(cards) + "\n"
        '      </div>\n'
        '    </div>\n'
        '  </section>\n'
        '  <!-- RELATED-END -->\n'
    )


VIEW_TRACKER_MARK = "<!-- pp-view-tracker -->"


def build_view_tracker(slug, reading_time_min):
    """Return the <script> block that lives at the bottom of each post. Fires
    once per page load when the reader qualifies (scroll-to-end, half the
    reading time, or 60s+). Each refresh gets a fresh chance to count."""
    return (
        VIEW_TRACKER_MARK + "\n"
        "<script>\n"
        "(function(){\n"
        "  try {\n"
        "    var slug = \"" + slug + "\";\n"
        "    var readMin = " + str(reading_time_min) + ";\n"
        "    if (!slug || !/^[a-z0-9][a-z0-9-]{1,80}$/.test(slug)) return;\n"
        "    var fired = false;\n"
        "    var start = Date.now();\n"
        "    var halfSec = Math.max(30, Math.round(readMin * 60 * 0.5));\n"
        "    var hardSec = 60;\n"
        "    function qualifies(){\n"
        "      var sec = (Date.now() - start) / 1000;\n"
        "      var doc = document.documentElement;\n"
        "      var depth = (window.scrollY + window.innerHeight) / Math.max(doc.scrollHeight, 1);\n"
        "      return depth >= 0.95 || sec >= halfSec || sec >= hardSec;\n"
        "    }\n"
        "    function fire(){\n"
        "      if (fired) return;\n"
        "      if (!qualifies()) return;\n"
        "      fired = true;\n"
        "      try { fetch(\"/api/views/track\", {method:\"POST\", headers:{\"content-type\":\"application/json\"}, body: JSON.stringify({slug: slug}), keepalive: true}); } catch(e){}\n"
        "    }\n"
        "    window.addEventListener(\"scroll\", fire, {passive: true});\n"
        "    setTimeout(fire, hardSec * 1000);\n"
        "    setTimeout(fire, halfSec * 1000);\n"
        "    document.addEventListener(\"visibilitychange\", function(){ if (document.visibilityState === \"hidden\") fire(); });\n"
        "  } catch (e) {}\n"
        "})();\n"
        "</script>\n"
    )


def inject_view_tracker(html_txt, block):
    """Insert the view-tracker <script> right before </body>, replacing any
    prior one marked with VIEW_TRACKER_MARK. Idempotent."""
    # Strip previous block if present.
    strip_pat = re.compile(
        r"\s*" + re.escape(VIEW_TRACKER_MARK) + r"\s*<script>[\s\S]*?</script>\s*",
        re.I,
    )
    html_txt = strip_pat.sub("\n", html_txt)
    close = re.compile(r"</body\s*>", re.I)
    if not close.search(html_txt):
        return html_txt
    return close.sub("\n" + block + "\n</body>", html_txt, count=1)


def byline_reading_time(html_txt):
    """Read the article byline, never a recommendation or summary."""
    byline = re.search(r'<p\b[^>]*class=["\'][^"\']*\bblog-byline\b[^"\']*["\'][^>]*>(.*?)</p>', html_txt, re.I | re.S)
    if not byline:
        return None
    text = html.unescape(re.sub(r"<[^>]*>", " ", byline.group(1)))
    value = re.search(r"\b(\d{1,2})\s*min\s*read\b", text, re.I)
    return int(value.group(1)) if value and 1 <= int(value.group(1)) <= 60 else None


def extract_reading_time(html_txt):
    """Pull '3 min read' out of the byline so the tracker uses the same number
    the reader sees. Defaults to 3 when the line is missing."""
    m = re.search(r"(\d+)\s*min\s*read", html_txt, re.I)
    if m:
        try:
            n = int(m.group(1))
            if 1 <= n <= 60:
                return n
        except ValueError:
            pass
    return 3


def set_body_category(html_txt, category):
    """Ensure the <body> tag carries data-category="<cat>" so the per-category
    CSS theme (notably body[data-category="seller-guide"]) fires on this post.
    Hand-crafted older posts had a bare <body>; template-generated future posts
    get {{CATEGORY}} substituted at publish time. This sweep keeps both in sync.
    Returns new html (unchanged if the tag already matches)."""
    if not category:
        return html_txt
    # If body already has data-category, replace its value.
    pat1 = re.compile(r'(<body\b[^>]*\bdata-category=)(["\'])([^"\']*)\2',
                      re.I)
    if pat1.search(html_txt):
        return pat1.sub(lambda m: m.group(1) + m.group(2) + category + m.group(2),
                        html_txt, count=1)
    # Else inject the attribute into the opening <body> tag.
    pat2 = re.compile(r'<body\b([^>]*)>', re.I)
    def _inject(m):
        existing_attrs = m.group(1) or ""
        return '<body data-category="' + category + '"' + existing_attrs + '>'
    return pat2.sub(_inject, html_txt, count=1)


def strip_legacy_more_posts(html_txt):
    """Older blog posts had a hand-coded `<!-- ===== MORE POSTS ===== -->`
    section with the same two stale posts in every article. The new related-
    posts block replaces it, so remove the legacy section when found."""
    pat = re.compile(
        r'[ \t]*<!-- =+ MORE POSTS =+ -->\s*'
        r'<section\s+class="more-posts">[\s\S]*?</section>\s*',
        re.I,
    )
    return pat.sub("", html_txt, count=1)


def inject_related(html_txt, block):
    """Replace the existing RELATED block if present; otherwise insert the
    block right before the <!-- ===== NEWSLETTER ===== --> comment. Also
    strips any legacy hand-coded MORE POSTS section first. Returns
    (new_html, changed_bool)."""
    html_txt = strip_legacy_more_posts(html_txt)
    pat = re.compile(
        r'[ \t]*<!-- RELATED-START -->[\s\S]*?<!-- RELATED-END -->\n?',
        re.I,
    )
    if pat.search(html_txt):
        new_html = pat.sub(block, html_txt, count=1)
        return new_html, True
    nl_pat = re.compile(r'[ \t]*<!-- =+ NEWSLETTER[^>]*-->', re.I)
    m = nl_pat.search(html_txt)
    if not m:
        return html_txt, False
    insert_pos = m.start()
    new_html = html_txt[:insert_pos] + block + html_txt[insert_pos:]
    return new_html, True


def render_cards(posts):
    """Build the inner HTML of <div class="blog-cards">. Every post has a
    real PNG thumb at /thumb/<slug>.png — either hand-made or auto-generated
    by generate_thumb_png() during main()."""
    lines = ["\n"]
    for p in posts:
        href = "/blog/%s/" % p["slug"]
        thumb_version = thumb_query(p["slug"])
        thumb = '<img src="/thumb/%s.png%s" alt="" loading="lazy" />' % (p["slug"], thumb_version)
        slug_attr = html.escape(p["slug"], quote=True)
        badge = '<span class="view-badge" data-slug="%s" aria-label="0 views">0</span>' % slug_attr
        reading_time = p.get("reading_time_min")
        read_attr = ' data-reading-time="%d"' % reading_time if reading_time else ""
        card = (
            '      <a href="{href}" class="blog-card" data-published-date="{date_iso}"{read_attr}>\n'
            '        <div class="blog-card-thumb">{thumb}</div>\n'
            '        <div class="blog-card-body">\n'
            '          <span class="blog-card-date">{date}</span>\n'
            '          <h2>{title}</h2>\n'
            '          <p>{desc}</p>\n'
            '          <span class="blog-card-link">Read More &rarr;</span>\n'
            '        </div>\n'
            '        {badge}\n'
            '      </a>\n\n'
        ).format(
            href=href,
            thumb=thumb,
            badge=badge,
            date=html.escape(p["date_display"]),
            date_iso=html.escape(p["date_iso"], quote=True),
            read_attr=read_attr,
            title=html.escape(p["title"]),
            desc=html.escape(p["desc"]),
        )
        lines.append(card)
    return "".join(lines)


def replace_cards_block(html_txt, new_inner):
    """Replace the inner HTML of <div class="blog-cards"> ... </div>."""
    pat = re.compile(
        r'(<div\s+class="blog-cards">)([\s\S]*?)(</div>\s*</section>)',
        re.I,
    )
    if not pat.search(html_txt):
        raise SystemExit("Could not find <div class=\"blog-cards\"> block in blog/index.html")
    return pat.sub(lambda m: m.group(1) + new_inner + m.group(3), html_txt, count=1)


def update_banner(html_txt, newest):
    """Rewrite the 'New on the Blog' <strong> + href across the sticky-head
    announcement banner. Looks for the strong line verbatim.
    Returns updated html, bool: changed."""
    if not newest:
        return html_txt, False
    new_href = "/blog/%s/" % newest["slug"]
    new_strong = ">New on the Blog: %s<" % html.escape(newest["title"])

    # Replace the href on the announcement-text link.
    html2 = re.sub(
        r'(<a\s+class="announcement-text"[^>]+href=")[^"]+(")',
        r'\g<1>' + new_href + r'\g<2>',
        html_txt,
        count=1,
    )
    # Replace the strong line (matches old emoji form and the new no-emoji form).
    html3 = re.sub(
        r'>\s*(?:&#127876;\s*)?New on the Blog:[^<]*<',
        new_strong,
        html2,
        count=1,
    )
    return html3, (html3 != html_txt)


def publication_sort_key(post):
    """Rank by actual publication, not the date a draft was written.

    Edits do not bump posts: first_commit_at is the latest ADD, so an
    intentionally unpublished and republished article gets a fresh slot.
    Keep the displayed article date unchanged.
    """
    for value in (post.get("first_commit_at"), post["date_iso"]):
        if not value:
            continue
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=timezone.utc)
            return (parsed.timestamp(), post["date_iso"], post["slug"])
        except (ValueError, TypeError):
            continue
    raise ValueError("Post has no valid publication date: " + post["slug"])


def main():
    if not os.path.isdir(BLOG_DIR):
        sys.exit("blog/ not found")

    posts = []
    for entry in os.listdir(BLOG_DIR):
        if entry in SKIP or entry.startswith(".") or entry.startswith("_"):
            continue
        if not os.path.isdir(os.path.join(BLOG_DIR, entry)):
            continue
        parsed = parse_post(entry)
        if parsed is None:
            print("  SKIP %s: unparseable" % entry)
            continue
        post = parsed[1]
        # First-publication git time -- when the blog/<slug>/index.html was
        # first ADDED to the repo, not when it was last edited. Dad's
        # 2026-11-04 issue: editing the Godzilla post's images AFTER the
        # Seller Guide #2 published made Godzilla look newer by commit
        # time, so latest.json pointed at Godzilla and the homepage
        # pulsed red instead of blue. Pinning on FIRST commit means an
        # image swap, typo fix or SEO tweak on an old post does not
        # bump it ahead of a newer one.
        rel = "blog/" + entry + "/index.html"
        try:
            first_ts = subprocess.check_output(
                ["git", "log", "--diff-filter=A", "-1", "--format=%cI", "--", rel],
                cwd=ROOT, text=True,
            ).strip()
        except Exception:
            first_ts = ""
        post["first_commit_at"] = first_ts
        posts.append(post)

    # New publications go first even when their drafts carry older dates.
    # Subsequent article edits keep their original publication position.
    posts.sort(key=publication_sort_key, reverse=True)
    print("Found %d posts, newest = %s" % (len(posts), posts[0]["slug"] if posts else "(none)"))

    # Generate thumbnails for any post without a hand-made /thumb/<slug>.png.
    os.makedirs(THUMB_DIR, exist_ok=True)
    generated = 0
    for p in posts:
        if p["has_thumb"]:
            continue
        out = os.path.join(THUMB_DIR, p["slug"] + ".png")
        try:
            generate_thumb_png(p["title"], p["slug"], out)
            p["has_thumb"] = True
            generated += 1
            print("  gen thumb for %s" % p["slug"])
        except Exception as e:
            print("  SKIP thumb for %s: %s" % (p["slug"], e))
    if generated:
        print("Generated %d thumbnails" % generated)

    # Inject "You might also like" block at the bottom of every blog article,
    # and backfill the <body data-category="..."> attribute so the per-category
    # theme CSS can target the post.
    updated_related = 0
    updated_cat = 0
    updated_tracker = 0
    for p in posts:
        related = pick_related(posts, p["slug"])
        block = render_related(related)
        post_path = os.path.join(BLOG_DIR, p["slug"], "index.html")
        if not os.path.isfile(post_path):
            continue
        with open(post_path, "r", encoding="utf-8") as f:
            txt = f.read()
        # 1. Set body data-category.
        cat = thumb_category(p["title"], p["slug"])
        new_txt_cat = set_body_category(txt, cat)
        # 2. Inject or refresh related-posts block.
        new_txt, changed_rel = inject_related(new_txt_cat, block) if block else (new_txt_cat, False)
        # 3. Inject view-tracker <script> right before </body>.
        read_min = extract_reading_time(new_txt)
        tracker = build_view_tracker(p["slug"], read_min)
        new_txt_track = inject_view_tracker(new_txt, tracker)
        changed_cat = (new_txt_cat != txt)
        changed_track = (new_txt_track != new_txt)
        if new_txt_track != txt:
            with open(post_path, "w", encoding="utf-8") as f:
                f.write(new_txt_track)
            if changed_rel: updated_related += 1
            if changed_cat: updated_cat += 1
            if changed_track: updated_tracker += 1
    print("Updated related-posts block in %d articles" % updated_related)
    print("Updated body data-category in %d articles" % updated_cat)
    print("Updated view-tracker in %d articles" % updated_tracker)

    # Rebuild blog/index.html card section.
    with open(LISTING, "r", encoding="utf-8") as f:
        listing_html = f.read()
    new_inner = render_cards(posts)
    listing_html = replace_cards_block(listing_html, new_inner)
    with open(LISTING, "w", encoding="utf-8") as f:
        f.write(listing_html)
    print("Rewrote blog/index.html cards (%d posts)" % len(posts))

    # Refresh the "New on the Blog" banner on the blog listing itself AND
    # on the homepage (both files contain the sticky-head banner).
    newest = posts[0] if posts else None
    for target in (LISTING, HOMEPAGE):
        if not os.path.isfile(target):
            continue
        with open(target, "r", encoding="utf-8") as f:
            t = f.read()
        t2, changed = update_banner(t, newest)
        if changed:
            with open(target, "w", encoding="utf-8") as f:
                f.write(t2)
            print("Refreshed banner in %s" % os.path.relpath(target, ROOT))

    # Write blog/latest.json so the homepage nav's "New Blog" indicator
    # knows whether to blink. Use the newest post's actual git commit
    # time (not just its date-only datePublished) so the 6-hour freshness
    # window measures from when the post was really published, not from
    # midnight of its date. This file is deliberately NOT pinned
    # (source=auto) so each Worker publish updates it; delete to disable.
    if newest:
        write_latest_json(newest["slug"])


def write_latest_json(slug):
    out_path = os.path.join(BLOG_DIR, "latest.json")
    rel = "blog/" + slug + "/index.html"
    # Use the FIRST-ADD commit as the published timestamp. An edit to
    # an older post (image swap, typo fix) must not reset the 6h
    # freshness window on that older post.
    try:
        ts = subprocess.check_output(
            ["git", "log", "--diff-filter=A", "-1", "--format=%cI", "--", rel],
            cwd=ROOT, text=True,
        ).strip()
    except Exception as e:
        print("  WARN: git log for %s failed: %s" % (rel, e))
        ts = ""
    if not ts:
        # Repo may be a shallow clone with no history for this file yet
        # (fresh Worker commit before fetch deepens). Fall back to "now".
        import datetime as _dt
        ts = _dt.datetime.now(_dt.timezone.utc).isoformat(timespec="seconds")
    data = {"published": ts, "slug": slug, "source": "auto"}
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, separators=(",", ":"))
    print("Wrote blog/latest.json: %s" % data)


if __name__ == "__main__":
    main()




