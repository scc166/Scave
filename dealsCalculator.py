import json
import math
import csv
from datetime import datetime, timedelta
from collections import defaultdict

CSV_PATH = "price_flags.csv"
DATA_PATH = "price_data.json"

def get_most_recent_thursday(reference=None):
    if reference is None:
        reference = datetime.now()
    days_since_thursday = (reference.weekday() - 3) % 7
    return (reference - timedelta(days=days_since_thursday)).replace(hour=0, minute=0, second=0, microsecond=0)

def get_historical_weekly_lows(product_prices, exclude_after):
    week_buckets = defaultdict(list)
    for entry in product_prices:
        entry_date = datetime.fromisoformat(entry["date"])
        if entry_date >= exclude_after:
            continue
        week_start = entry_date - timedelta(days=entry_date.weekday())
        week_buckets[week_start.date()].append(entry["amount"])
    return sorted([min(prices) for prices in week_buckets.values() if prices])

def calculate_flags():
    with open(DATA_PATH, "r", encoding="utf-8") as f:
        all_prices = json.load(f)

    recent_thursday = get_most_recent_thursday()
    product_to_prices = defaultdict(list)
    for p in all_prices:
        if p.get("amount") is not None:
            product_to_prices[p["product_num"].strip()].append(p)

    latest_by_product_store = defaultdict(dict)
    for entry in sorted(all_prices, key=lambda x: x["date"], reverse=True):
        product_num = entry["product_num"].strip()
        store_num = entry["store_num"]
        if store_num not in latest_by_product_store[product_num]:
            latest_by_product_store[product_num][store_num] = entry

    rows = []

    for product_num, store_entries in latest_by_product_store.items():
        entries = product_to_prices.get(product_num, [])
        weekly_lows = get_historical_weekly_lows(entries, recent_thursday)
        if len(weekly_lows) < 3:
            continue

        avg = sum(weekly_lows) / len(weekly_lows)
        squared_diffs = [(x - avg) ** 2 for x in weekly_lows]
        variance = sum(squared_diffs) / len(weekly_lows)
        std_dev = math.sqrt(variance) if variance > 0 else 0.0001

        for store_num, latest_entry in store_entries.items():
            latest_price = latest_entry["amount"]
            latest_date = datetime.fromisoformat(latest_entry["date"])
            std_from_mean = (avg - latest_price) / std_dev
            discount_percent = ((avg - latest_price) / avg) * 100 if avg else 0

            best_30 = min((p["amount"] for p in entries
                          if datetime.fromisoformat(p["date"]) >= latest_date - timedelta(days=30)), default=None)
            best_90 = min((p["amount"] for p in entries
                          if datetime.fromisoformat(p["date"]) >= latest_date - timedelta(days=90)), default=None)

            best_in_30d = best_30 == latest_price if best_30 is not None else False
            best_in_90d = best_90 == latest_price if best_90 is not None else False

            rows.append({
                "product_num": product_num,
                "store_num": store_num,
                "price": latest_price,
                "moving_average": round(avg, 2),
                "best_in_30d": best_in_30d,
                "best_in_90d": best_in_90d,
                "std_from_mean": round(std_from_mean, 2),
                "discount_percent": round(discount_percent, 2)
            })

    with open(CSV_PATH, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=[
            "product_num", "store_num", "price", "moving_average",
            "best_in_30d", "best_in_90d", "std_from_mean", "discount_percent"
        ])
        writer.writeheader()
        writer.writerows(rows)

if __name__ == "__main__":
    calculate_flags()
