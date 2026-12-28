"""Regression tests for editorial cover copy and the brand-safe fallback."""
import importlib.util
import pathlib
import tempfile
import unittest
from PIL import Image, ImageDraw, ImageFont

path = pathlib.Path(__file__).resolve().parents[1]/"scripts/rebuild_blog_listing.py"
spec = importlib.util.spec_from_file_location("rebuild_blog_listing", path)
blog = importlib.util.module_from_spec(spec)
spec.loader.exec_module(blog)

class CoverChecks(unittest.TestCase):
    def test_approved_labels(self):
        self.assertEqual(blog.thumb_phrase("Guess the Part", "guess-that-part-16880c24"), "Guess the\nPart")
        self.assertEqual(blog.thumb_phrase("Title", "where-did-lego-s-year-of-the-goat-go-8de2c907"), "Year of\nThe Goat")
        self.assertEqual(blog.thumb_phrase("Title", "bricklink-pauses-new-accounts-but-better-seller-tools-are-coming-7b112571"), "What’s Up\nwith BrickLink?")
        self.assertEqual(len(set(blog.SUBJECT_COVER_OVERRIDES.values())),25)

    def test_fallback_keeps_entire_title(self):
        title = "Where Did LEGO’s Year of the Goat Go? Here's the Full Release Story"
        self.assertEqual(blog.thumb_phrase(title).replace("\n"," "), title)

    def test_specific_subject_warning(self):
        self.assertTrue(blog.cover_copy_warnings("LEGO News", "New Blog"))
        self.assertTrue(blog.cover_copy_warnings("Year of the Goat", "What’s Up"))
        self.assertFalse(blog.cover_copy_warnings("Where Did LEGO’s Year of the Goat Go?", "Year of\nThe Goat"))

    def test_clipping_fails(self):
        draw = ImageDraw.Draw(Image.new("RGB",(1200,600)))
        font = ImageFont.truetype(blog.FONT_BOLD,100)
        with self.assertRaises(ValueError):
            blog.validate_cover_bounds(draw,"A very wide title",font,1150,500,1200,600)

    def test_long_title_renders(self):
        title = "A long LEGO article title that explains the details of BrickLink seller fees, changes, and summer minifigure releases in 2027"
        with tempfile.TemporaryDirectory() as root:
            output = pathlib.Path(root)/"cover.png"
            blog.generate_thumb_png(title, "unlisted", output)
            with Image.open(output) as img:
                self.assertEqual(img.size,(1200,600))
                img.verify()

if __name__ == "__main__":
    unittest.main()
