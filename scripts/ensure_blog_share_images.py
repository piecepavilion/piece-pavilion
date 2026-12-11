"""Fill a published blog's missing social preview from its existing cover.

Never modify a post, replace a custom preview, generate new artwork, or
download external assets. Run after rebuild_blog_listing's thumbnail step.
"""

from html.parser import HTMLParser
from pathlib import Path
import re

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://piecepavilion.com"
SAFE_SLUG = re.compile(r"[a-z0-9][a-z0-9-]*")
IMAGE_TAGS = {"og:image", "og:image:secure_url", "twitter:image"}


class SocialImages(HTMLParser):
    def __init__(self):
        super().__init__()
        self.targets = set()

    def handle_starttag(self, tag, attrs):
        if tag != "meta":
            return
        values = dict(attrs)
        key = values.get("property") or values.get("name")
        if key in IMAGE_TAGS and values.get("content"):
            self.targets.add(values["content"].strip())


def copy_missing_previews(root=ROOT):
    """Return exact paths created; existing share images take precedence."""
    paths = []
    og_dir = root / "og"
    for post in sorted((root / "blog").glob("*/index.html")):
        slug = post.parent.name
        if not SAFE_SLUG.fullmatch(slug):
            continue
        target = og_dir / f"{slug}.png"
        cover = root / "thumb" / f"{slug}.png"
        if target.exists() or not cover.is_file():
            continue
        parser = SocialImages()
        parser.feed(re.split(r"</head\s*>", post.read_text(encoding="utf-8"),
                             maxsplit=1, flags=re.IGNORECASE)[0])
        relative = f"/og/{slug}.png"
        if not parser.targets.intersection({relative, BASE + relative}):
            continue
        try:
            with Image.open(cover) as img:
                if img.format != "PNG" or min(img.size) < 200:
                    continue
                img.verify()
        except (OSError, SyntaxError, ValueError):
            continue
        payload = cover.read_bytes()
        og_dir.mkdir(parents=True, exist_ok=True)
        try:
            with target.open("xb") as output:
                output.write(payload)
        except FileExistsError:
            continue
        paths.append(target)
    return paths


if __name__ == "__main__":
    for file in copy_missing_previews():
        print(f"Added approved thumbnail fallback: {file.relative_to(ROOT)}")
