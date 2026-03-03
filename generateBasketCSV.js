require("dotenv").config();
const { MongoClient } = require("mongodb");

const BASKET_PRODUCT_NUMBERS = [
  "20554593", "21103495", "20028656", "20032352", "20039497001", "21550231",
  "20069589", "21178640", "20811994001", "20601020001", "20175355001",
  "20253488001", "20858029", "20772671", "21284940", "20325029", "20975773",
  "20812144001", "20658152"
];

function getPricingWeekDate(date) {
  const d = new Date(date);
  const day = d.getUTCDay();
  const offset = day >= 4 ? day - 4 : 7 + day - 4;
  d.setUTCDate(d.getUTCDate() - offset);
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
}

function getWeekRange(thurISO) {
  const start = new Date(thurISO);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  end.setUTCHours(23, 59, 59, 999);
  return { weekStart: start, weekEnd: end };
}

async function generateAllBasketPrices() {
  const client = new MongoClient(process.env.MONGO_URI);
  try {
    await client.connect();

    const db = client.db("test");
    const prices = db.collection("prices");
    const basketPrices = db.collection("basket_prices");

    const rawDates = await prices.distinct("date");
    const weekSet = new Set(rawDates.map(getPricingWeekDate));
    const uniqueWeeks = Array.from(weekSet).sort();

    for (const weekISO of uniqueWeeks) {
      const { weekStart, weekEnd } = getWeekRange(weekISO);
      const pricingThursday = new Date(weekISO);

      const pipeline = [
        {
          $match: {
            date: { $gte: weekStart, $lt: weekEnd },
            product_num: { $in: BASKET_PRODUCT_NUMBERS }
          }
        },
        {
          $group: {
            _id: { store_num: "$store_num", product_num: "$product_num" },
            amount: { $avg: "$amount" },
            price_per_unit: { $avg: "$price_per_unit" }
          }
        }
      ];

      const rawResults = await prices.aggregate(pipeline).toArray();

      const groupedByStore = {};
      const storeProductMap = {};

      for (const doc of rawResults) {
        const { store_num, product_num } = doc._id;
        if (!groupedByStore[store_num]) {
          groupedByStore[store_num] = [];
          storeProductMap[store_num] = new Set();
        }
        storeProductMap[store_num].add(product_num);
        groupedByStore[store_num].push({
          amount: doc.amount || 0,
          price_per_unit: doc.price_per_unit || 0
        });
      }

      const upsertData = Object.entries(groupedByStore).map(([store_num, products]) => {
        const basket_price = products.reduce((acc, p) => acc + p.amount, 0);
        return { store_num, basket_price };
      });

      for (const record of upsertData) {
        await basketPrices.updateOne(
          { store_num: record.store_num, date: pricingThursday },
          { $set: { basket_price: record.basket_price } },
          { upsert: true }
        );
      }
    }
  } catch (err) {
    console.error("Error:", err);
  } finally {
    await client.close();
  }
}

generateAllBasketPrices();
