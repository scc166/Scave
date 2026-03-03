import csv
import asyncio
from datetime import datetime
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
import os

load_dotenv()
MONGO_URI = os.getenv("MONGO_URI")
DB_NAME = os.getenv("DB_NAME2")

client = AsyncIOMotorClient(MONGO_URI)
db = client[DB_NAME.lower()]

CSV_PATH = "price_flags.csv"
COLLECTION_NAME = "price_flags"

async def upload_csv_to_mongo():
    try:
        with open(CSV_PATH, newline="", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            data = []
            for row in reader:
                row["product_num"] = str(row["product_num"])
                row["store_num"] = str(row["store_num"])
                row["best_in_30d"] = row["best_in_30d"].upper() == "TRUE"
                row["best_in_90d"] = row["best_in_90d"].upper() == "TRUE"
                row["std_from_mean"] = float(row["std_from_mean"])
                row["discount_percent"] = float(row["discount_percent"])
                row["last_updated"] = datetime.utcnow()
                data.append(row)
    except FileNotFoundError:
        return
    except Exception:
        return

    await db[COLLECTION_NAME].delete_many({})
    if data:
        await db[COLLECTION_NAME].insert_many(data)

if __name__ == "__main__":
    asyncio.run(upload_csv_to_mongo())
