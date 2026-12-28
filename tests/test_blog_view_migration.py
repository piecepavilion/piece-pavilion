"""Run: python -m unittest discover -s tests -p test_blog_view_migration.py"""
import importlib.util
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("migration", ROOT / "scripts/update_blog_view_tracking.py")
migration = importlib.util.module_from_spec(spec)
spec.loader.exec_module(migration)


class MigrationTest(unittest.TestCase):
    def fixture(self, style, slug="test-part", read="3"):
        tracker = migration.TRACK_TEMPLATES[style].replace("@@SLUG@@", slug).replace("@@READ@@", read)
        source = ("<head><title>Keep Article Title</title>\n" + migration.GA_BLOCK
                  + "\n<script src='/consent.js'></script></head><body>Keep exact body\n"
                  + tracker + "\n<script>keepOtherScript();</script></body>")
        expected = source.replace(migration.GA_BLOCK, migration.shared_tag(slug, read), 1).replace(tracker, "", 1)
        return source, expected

    def test_each_legacy_style_and_idempotence(self):
        for style in (0, 1):
            source, expected = self.fixture(style)
            actual = migration.migrate(source, "test-part")
            self.assertEqual(actual, expected)
            self.assertEqual(migration.migrate(actual, "test-part"), actual)
            self.assertNotIn("/api/views/track", actual)
            self.assertNotIn("googletagmanager.com/gtag/js", actual)

    def test_template_placeholders(self):
        source, expected = self.fixture(0, "{{SLUG}}", "{{READING_TIME_MIN}}")
        self.assertEqual(migration.migrate(source, "{{SLUG}}"), expected)

    def test_unknown_mutated_legacy_not_rewritten(self):
        source, _ = self.fixture(0)
        with self.assertRaises(ValueError):
            migration.migrate(source.replace("keepalive: true", "keepalive: false"), "test-part")

    def test_wrong_slug_rejected(self):
        source, _ = self.fixture(0)
        with self.assertRaises(ValueError):
            migration.migrate(source, "other-part")

    def test_mixed_legacy_and_new_rejected(self):
        source, expected = self.fixture(0)
        with self.assertRaises(ValueError):
            migration.migrate(source + expected, "test-part")

    def test_non_article_unchanged(self):
        source = "<head><title>Coming soon</title></head><body>Other page</body>"
        self.assertEqual(migration.migrate(source, "coming-soon"), source)
