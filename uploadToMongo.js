require("dotenv").config();
const mongoose = require("mongoose");
const fs = require("fs");
const csvParser = require("csv-parser");

mongoose
  .connect(process.env.MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log("Connected to database"))
  .catch((err) => console.error("Connection error:", err));

const storeSchema = new mongoose.Schema({
  store_name: String,
  store_num: { type: String, required: true, unique: true },
  city: String,
});

const productSchema = new mongoose.Schema({
  product_num: { type: String, required: true, unique: true },
  parent_company: String,
  product_brand: String,
  product_name: String,
  product_link: String,
  image_url: String,
  description: String,
});

const priceSchema = new mongoose.Schema({
  product_num: { type: String, required: true, ref: "Product" },
  store_num: { type: String, required: true, ref: "Store" },
  date: { type: Date, required: true },
  amount: Number,
  price_per_unit: Number,
  unit: String,
});

const Store = mongoose.model("Store", storeSchema);
const Product = mongoose.model("Product", productSchema);
const Price = mongoose.model("Price", priceSchema);

async function loadCSV(filePath, uniqueField, Model) {
  return new Promise((resolve, reject) => {
    const records = [];

    fs.createReadStream(filePath)
      .pipe(csvParser())
      .on("data", (row) => records.push(row))
      .on("end", async () => {
        try {
          const existing = await Model.find({}, uniqueField).lean();
          const existingValues = new Set(existing.map((r) => r[uniqueField]));
          const newRecords = records.filter((r) => !existingValues.has(r[uniqueField]));

          if (newRecords.length > 0) {
            await Model.insertMany(newRecords);
          }

          resolve();
        } catch (err) {
          reject(err);
        }
      });
  });
}

async function loadPricesCSV(filePath) {
  return new Promise((resolve, reject) => {
    const records = [];
    const uniqueDates = new Set();

    fs.createReadStream(filePath)
      .pipe(csvParser())
      .on("data", (row) => {
        row.date = new Date(row.date);
        records.push(row);
        uniqueDates.add(row.date.toISOString());
      })
      .on("end", async () => {
        try {
          const dateList = Array.from(uniqueDates).map(d => new Date(d));
          const existing = await Price.find({
            date: { $in: dateList }
          }, { product_num: 1, store_num: 1, date: 1 }).lean();

          const existingKeys = new Set(
            existing.map(e =>
              `${e.product_num}|${e.store_num}|${new Date(e.date).toISOString()}`
            )
          );

          const newRecords = records.filter(r => {
            const key = `${r.product_num}|${r.store_num}|${r.date.toISOString()}`;
            return !existingKeys.has(key);
          });

          if (newRecords.length > 0) {
            await Price.insertMany(newRecords);
          }

          resolve();
        } catch (err) {
          reject(err);
        }
      });
  });
}

(async () => {
  await loadCSV("stores.csv", "store_num", Store);
  await loadCSV("products.csv", "product_num", Product);
  await loadPricesCSV("prices.csv");

  console.log("CSV import complete");
  mongoose.connection.close();
})();
