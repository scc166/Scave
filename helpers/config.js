require("dotenv").config();

const API_URL = process.env.BASE_URL;
const API_KEY = process.env.API_KEY;

if (!API_KEY) {
  console.error("API_KEY is missing");
  process.exit(1);
}

const HEADERS = {
  Accept: "*/*",
  "Accept-Language": "en",
  "Business-User-Agent": "PCXWEB",
  Connection: "keep-alive",
  "Content-Type": "application/json",
  "x-apikey": API_KEY,
  "x-application-type": "Web",
  "x-channel": "web",
  "x-loblaw-tenant-id": "ONLINE_GROCERIES",
};

const STORES = {
  independent: ["7492"],
  nofrills: ["3978"],
  superstore: ["1584"],
};

module.exports = {
  API_URL,
  API_KEY,
  HEADERS,
  STORES,
};
