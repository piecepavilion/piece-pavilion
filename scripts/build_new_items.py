"""Build New Items from an authorized local Staff inventory CSV and cart stock.

No network access, credentials, or publishing. Only safe public listing fields
are written. The Staff CSV must include the Date Added and exact Lot ID columns;
a homepage pick order or lot number alone is not evidence of a listing date.

Example:
  python scripts/build_new_items.py --staff /private/inventory.csv \
    --stock cart/stock.json --output /tmp/latest.json
Review the result before staging new-items/latest.json in a PR.
"""
from __future__ import annotations

import argparse
import csv
from datetime import date, datetime, time, timezone
from decimal import Decimal, InvalidOperation
import html
import json
from pathlib import Path
import re
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
KINDS = {"PART", "MINIFIG", "SET", "GEAR"}
REQUIRED = {"Item No", "Description", "Color", "Color ID", "Condition",
            "Price", "Quantity", "Date Added", "Lot ID", "Item Type", "Reserved For"}
LOT_PATTERN = re.compile(r"\d{4,15}")
CATALOG_PATTERN = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9._+-]{0,63}")


def posted_at(day: date) -> str:
    return datetime.combine(day, time.min, ET).astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def cents(value: str) -> int:
    try:
        amount = Decimal(value) * 100
        if not amount.is_finite() or amount != amount.to_integral_value() or amount <= 0:
            raise ValueError("Invalid price")
        return int(amount)
    except (InvalidOperation, ValueError, TypeError):
        raise ValueError("Invalid price") from None


def build(staff_rows: list[dict], stock: dict) -> dict:
    observed = stock.get("observedAt")
    if stock.get("version") != 1 or not isinstance(observed, str):
        raise ValueError("Invalid stock snapshot")
    stamp = datetime.fromisoformat(observed.replace("Z", "+00:00"))
    if stamp.tzinfo is None:
        raise ValueError("Stock observation needs a timezone")
    seen = set()
    candidates = []
    for r in staff_rows:
        if r.get("Item Type") not in KINDS or str(r.get("Reserved For", "") or "").strip():
            continue
        try:
            quantity = int(r.get("Quantity", ""))
            if quantity <= 0:
                continue
            day = date.fromisoformat(r.get("Date Added", ""))
        except (TypeError, ValueError):
            raise ValueError("Eligible Staff row has invalid quantity or listing date") from None
        if day > stamp.astimezone(ET).date():
            raise ValueError("Staff listing date is after stock observation")
        lot = str(r.get("Lot ID", ""))
        if not LOT_PATTERN.fullmatch(lot):
            raise ValueError("Eligible Staff row lacks exact lot ID")
        if lot in seen:
            raise ValueError("Duplicate eligible Staff lot ID")
        seen.add(lot)
        candidates.append((day, int(lot), r, quantity))

    # Date first, then numeric lot ID for records whose export has the same date.
    # Do not replace date evidence with a homepage feature order.
    newest = sorted(candidates, key=lambda x: (x[0], x[1]), reverse=True)[:30]
    stock_by_lot = {}
    for s in stock.get("rows", []):
        key = str(s.get("lot", ""))
        if key in stock_by_lot:
            raise ValueError("Duplicate cart stock lot ID")
        stock_by_lot[key] = s
    rows = []
    for day, lot_number, r, quantity in newest:
        lot = str(r["Lot ID"])
        no = str(r["Item No"])
        name = " ".join(html.unescape(str(r["Description"])).split())
        color = str(r["Color"] or "")
        if not CATALOG_PATTERN.fullmatch(no) or not name or len(name) > 160:
            raise ValueError(f"Invalid public listing details for lot {lot}")
        s = stock_by_lot.get(lot)
        condition = r["Condition"]
        price = cents(r["Price"])
        if condition not in {"New", "Used"} or s is None or (
            s.get("no"), s.get("color"), s.get("cond"), s.get("qty"), s.get("cents")
        ) != (no, color, condition, quantity, price):
            raise ValueError(f"Staff and public cart stock disagree for newest lot {lot}; refresh both before publishing")
        color_id = str(r["Color ID"] or "0")
        if not re.fullmatch(r"\d{1,4}", color_id):
            raise ValueError(f"Invalid color ID for lot {lot}")
        rows.append({"lot": lot, "no": no, "name": name, "type": r["Item Type"],
                     "color": color, "color_id": color_id, "cond": condition,
                     "qty": quantity, "cents": price, "addedAt": posted_at(day)})
    return {"version": 1, "observedAt": observed, "rows": rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--staff", required=True, type=Path)
    parser.add_argument("--stock", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    with args.staff.open(encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        if not REQUIRED <= set(reader.fieldnames or []):
            raise ValueError("Staff export missing required listing columns")
        data = build(list(reader), json.loads(args.stock.read_text(encoding="utf-8")))
    args.output.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
