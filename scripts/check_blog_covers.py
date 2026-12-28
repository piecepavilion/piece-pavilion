"""Pre-publication review for modified or new article covers, never edits files."""
import re, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image
import rebuild_blog_listing as blog

def changed_slugs(base):
    raw = subprocess.check_output(["git", "diff", "--name-only", base+"...HEAD"], text=True)
    slugs = set()
    for path in raw.splitlines():
        hit = re.fullmatch(r"(?:blog/([^/]+)/index\.html|thumb/([^/]+)\.png)", path)
        if hit:
            slugs.add(hit.group(1) or hit.group(2))
    return sorted(slugs)

def check(slugs):
    failures = 0
    for slug in slugs:
        entry = blog.parse_post(slug)
        if not entry: # Deleted post or not published metadata; no cover required.
            continue
        _, post = entry
        title = post["title"]
        phrase = blog.thumb_phrase(title, slug)
        for warning in blog.cover_copy_warnings(title, phrase):
            print("REVIEW", slug, warning)
        try:
            with tempfile.TemporaryDirectory() as temp:
                blog.generate_thumb_png(title, slug, Path(temp)/"cover.png")
                # Confirm layout can actually render without clipping.
                with Image.open(Path(temp)/"cover.png") as image:
                    assert image.size == (1200, 600)
                    image.verify()
            existing = Path(blog.THUMB_DIR)/(slug+".png")
            if existing.exists():
                with Image.open(existing) as image:
                    if image.format != "PNG" or min(image.size) < 200:
                        raise ValueError("Existing cover is not a usable PNG")
                    image.verify()
                if slug not in blog.SUBJECT_COVER_OVERRIDES and slug not in blog.THUMB_PHRASE_OVERRIDES:
                    print("REVIEW", slug, "Inspect custom artwork; text and subject cannot be inferred from pixels.")
        except (ValueError, OSError, SyntaxError, AssertionError) as err:
            failures += 1
            print("FAILED", slug, err)
    print("Cover preflight: %d changed articles; %d render failures" % (len(slugs), failures))
    return failures

if __name__ == "__main__":
    base = sys.argv[1]
    sys.exit(bool(check(changed_slugs(base))))
