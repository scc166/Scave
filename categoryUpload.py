import csv
import json
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import UpdateOne
from dotenv import load_dotenv
import asyncio
import os

load_dotenv()
MONGO_URI = os.getenv("MONGO_URI")
DB_NAME = os.getenv("DB_NAME2")

client = AsyncIOMotorClient(MONGO_URI)
db = client[DB_NAME.lower()]

CSV_PATH = "breadcrumb_results.csv"
BATCH_SIZE = 1000

async def upload_categories():
    updated, failed, total = 0, 0, 0
    batch = []

    with open(CSV_PATH, newline='', encoding='utf-8') as csvfile:
        reader = csv.DictReader(csvfile)

        for row in reader:
            total += 1
            try:
                product_num = row["product_num"]
                category_path = json.loads(row["category_path"])

                if not isinstance(category_path, list) or not product_num:
                    continue

                op = UpdateOne(
                    {"product_num": product_num},
                    {"$set": {"category_path": category_path}}
                )
                batch.append(op)

                if len(batch) >= BATCH_SIZE:
                    result = await db.products.bulk_write(batch)
                    updated += result.modified_count
                    batch = []

            except Exception:
                failed += 1

        if batch:
            result = await db.products.bulk_write(batch)
            updated += result.modified_count

if __name__ == "__main__":
    asyncio.run(upload_categories())
