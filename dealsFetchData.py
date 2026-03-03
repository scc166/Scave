import asyncio
from datetime import datetime, timedelta
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
import os
import json
from bson import ObjectId

load_dotenv()
MONGO_URI = os.getenv("MONGO_URI")
DB_NAME = os.getenv("DB_NAME2")

client = AsyncIOMotorClient(MONGO_URI)
db = client[DB_NAME.lower()]

DATA_PATH = "price_data.json"

def get_most_recent_thursday(reference=None):
    if reference is None:
        reference = datetime.now()
    days_since_thursday = (reference.weekday() - 3) % 7
    return (reference - timedelta(days=days_since_thursday)).replace(hour=0, minute=0, second=0, microsecond=0)

async def fetch_and_store_price_data():
    recent_thursday = get_most_recent_thursday()
    has_thursday_data = await db.prices.count_documents({"date": recent_thursday}) > 0

    if not has_thursday_data:
        return

    cutoff = recent_thursday - timedelta(weeks=16)
    all_prices = await db.prices.find(
        {"date": {"$gte": cutoff}},
        {"product_num": 1, "store_num": 1, "amount": 1, "date": 1, "_id": 1}
    ).to_list(length=None)

    for entry in all_prices:
        if isinstance(entry.get("_id"), ObjectId):
            entry["_id"] = str(entry["_id"])
        if isinstance(entry.get("date"), datetime):
            entry["date"] = entry["date"].isoformat()

    with open(DATA_PATH, "w", encoding="utf-8") as f:
        json.dump(all_prices, f)

if __name__ == "__main__":
    asyncio.run(fetch_and_store_price_data())
