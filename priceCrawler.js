require("dotenv").config();
const axios = require("axios");
const fs = require("fs");
const crypto = require("crypto");
const { format } = require("fast-csv");
const csv = require("fast-csv");
const { API_URL, HEADERS, STORES } = require("./helpers/config");
const { getStandardizedPrice } = require("./helpers/cleanLoblawsData");

const priceFile = "prices.csv";
const productFile = "products.csv";

const priceStream = fs.createWriteStream(priceFile);
const productStream = fs.createWriteStream(productFile);

const priceCsvStream = format({ headers: true });
const productCsvStream = format({ headers: true });

priceCsvStream.pipe(priceStream);
productCsvStream.pipe(productStream);

const cartId = crypto.randomUUID();
const TARGET_PRODUCT_NUM = "20039497001";

function getPricingThursday(originalDate) {
  const date = new Date(originalDate);
  const day = date.getUTCDay();
  const offset = day >= 4 ? day - 4 : day + 3;

  const thu = new Date(date);
  thu.setUTCDate(date.getUTCDate() - offset);
  thu.setUTCHours(0, 0, 0, 0);
  return thu;
}

const pricingDate = getPricingThursday(new Date());

async function fetchData(storeName, storeNum) {
  try {
    let page = 1;
    let keepGoing = true;

    while (keepGoing) {
      const PAYLOAD = {
        cart: { cartId },
        fulfillmentInfo: {
          storeId: storeNum,
          pickupType: "STORE",
          offerType: "OG",
          date: pricingDate.toISOString().slice(0, 10).split("-").reverse().join(""),
          timeSlot: null,
        },
        listingInfo: {
          filters: {},
          sort: { name: "asc" },
          pagination: { from: page },
          includeFiltersInResponse: true,
        },
        banner: storeName,
        userData: {
          domainUserId: "9cc7bac0-9e0e-4daa-a319-01f0f4641674",
          sessionId: "3c7225a3-e192-486b-9a11-a58129551405",
        },
      };

      const response = await axios.post(API_URL, PAYLOAD, { headers: HEADERS });

      const tiles = response?.data?.layout?.sections?.productListingSection?.components?.[0]?.data?.productGrid?.productTiles;

      if (!tiles || tiles.length === 0) break;

      tiles.forEach(product => {
        const { price_per_unit, unit } = getStandardizedPrice(product);

        priceCsvStream.write({
          product_num: product.articleNumber,
          store_num: storeNum,
          date: pricingDate.toISOString(),
          amount: product.pricing?.price || "N/A",
          price_per_unit,
          unit,
        });

        productCsvStream.write({
          product_num: product.articleNumber,
          parent_company: "Loblaws",
          product_brand: product.brand || "Unknown",
          product_name: product.title,
          product_link: product.link?.startsWith("/") ? product.link.substring(1) : product.link,
          image_url: product.productImage?.[0]?.imageUrl || "N/A",
          description: product.description
            ? product.description.replace(/<\/?p>/g, "").trim()
            : "No description available",
        });
      });

      page++;
      await new Promise(res => setTimeout(res, 300));
    }

  } catch (err) {
    console.error(`Error fetching ${storeName} (Store #${storeNum})`, err.response?.status, err.response?.data || err.message);
  }
}

async function fetchAllStores() {
  for (const [storeName, storeNumbers] of Object.entries(STORES)) {
    for (const storeNum of storeNumbers) {
      await fetchData(storeName, storeNum);
    }
  }

  priceCsvStream.end();
  productCsvStream.end();

  priceStream.on("finish", () => console.log(`Prices written to ${priceFile}`));
  productStream.on("finish", async () => {
    console.log(`Products written to ${productFile}`);
    await filterProductsByUniqueKey(productFile, productFile);
  });
}

function filterProductsByUniqueKey(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    const seen = new Set();
    const rows = [];

    fs.createReadStream(inputPath)
      .pipe(csv.parse({ headers: true }))
      .on("error", reject)
      .on("data", (row) => {
        const key = `${row.product_num}|${row.parent_company}`;
        if (!seen.has(key)) {
          seen.add(key);
          rows.push(row);
        }
      })
      .on("end", () => {
        const ws = fs.createWriteStream(outputPath);
        const csvStream = csv.format({ headers: true });
        csvStream.pipe(ws);
        rows.forEach(row => csvStream.write(row));
        csvStream.end();
        ws.on("finish", () => resolve());
      });
  });
}

fetchAllStores();
