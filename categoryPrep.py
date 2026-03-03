import asyncio
import json
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
import os

load_dotenv()
MONGO_URI = os.getenv("MONGO_URI")
DB_NAME = os.getenv("DB_NAME2")

client = AsyncIOMotorClient(MONGO_URI)
db = client[DB_NAME.lower()]

async def dump_data():
    products = await db.products.find({}).to_list(length=30000)
    prices = await db.prices.find({}).to_list(length=30000)

    with open("products.json", "w", encoding="utf-8") as f:
        json.dump(products, f, indent=2, default=str)

    with open("prices.json", "w", encoding="utf-8") as f:
        json.dump(prices, f, indent=2, default=str)

if __name__ == "__main__":
    asyncio.run(dump_data())
