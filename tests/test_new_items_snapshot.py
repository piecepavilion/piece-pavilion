"""Regression tests for the dated New Items snapshot builder."""
import copy
import unittest
from scripts.build_new_items import build


def listing(lot, added, *, kind="PART", reserved=""):
    return {
        "Item No": "4589", "Description": "Cone 1 x 1", "Color": "Blue",
        "Color ID": "7", "Condition": "New", "Price": "0.05", "Quantity": "2",
        "Date Added": added, "Lot ID": str(lot), "Item Type": kind,
        "Reserved For": reserved, "Location": "PRIVATE", "My Cost": "PRIVATE",
    }


def stock(rows):
    return {"version": 1, "observedAt": "2026-12-28T17:59:29Z",
            "rows": [{"lot": r["Lot ID"], "no": r["Item No"], "color": r["Color"],
                      "cond": r["Condition"], "qty": 2, "cents": 5} for r in rows]}


class SnapshotTests(unittest.TestCase):
    def test_latest_thirty_keep_explicit_staff_dates_and_drop_private_fields(self):
        older = [listing(2000+i, "2026-12-26") for i in range(30)]
        # Lower ID but later date wins; date is not guessed from ID.
        recent = listing(9000, "2026-12-28")
        newer_low_id = listing(1999, "2026-12-28")
        excluded = [listing(9999, "2026-12-28", kind="INSTRUCTION"),
                    listing(9998, "2026-12-28", reserved="PRIVATE")]
        rows = older+[recent, newer_low_id]+excluded
        data = build(list(reversed(rows)), stock(rows))
        self.assertEqual(len(data["rows"]), 30)
        self.assertEqual([r["lot"] for r in data["rows"][:2]], ["9000", "1999"])
        self.assertEqual(data["observedAt"], "2026-12-28T17:59:29Z")
        self.assertEqual(data["rows"][0]["addedAt"], "2026-12-28T05:00:00Z")
        self.assertEqual(set(data["rows"][0]), {"lot", "no", "name", "type", "color",
            "color_id", "cond", "qty", "cents", "addedAt"})
        self.assertNotIn("PRIVATE", str(data))

    def test_exact_stock_mismatch_and_absence_fail(self):
        row = listing(9999, "2026-12-28")
        data = stock([row])
        for key, value in {"no": "different", "cond": "Used", "color": "Red",
                           "qty": 1, "cents": 10}.items():
            modified = copy.deepcopy(data)
            modified["rows"][0][key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                build([row], modified)
        with self.assertRaises(ValueError):
            build([row], stock([]))

    def test_duplicate_lot_and_future_date_fail(self):
        row = listing(9999, "2026-12-28")
        with self.assertRaises(ValueError):
            build([row, row], stock([row]))
        with self.assertRaises(ValueError):
            build([row], stock([row, row]))
        future = listing(9999, "2026-12-29")
        with self.assertRaises(ValueError):
            build([future], stock([future]))


if __name__ == "__main__":
    unittest.main()
