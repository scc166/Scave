const deleteKey = require("./deleteKey");
const csvParser = require("csv-parser");
const fs = require("fs");
const { format } = require("fast-csv");

function getStandardizedPrice(product) {
  const packageSizing = product.packageSizing || "";
  const price = parseFloat(product.pricing?.price) || 0;

  const multipackMatch = packageSizing.match(/(\d+)x([\d.]+)\s?(ml|g)/);
  if (multipackMatch) {
    const packCount = parseFloat(multipackMatch[1]);
    const unitSize = parseFloat(multipackMatch[2]);
    const unitType = multipackMatch[3];
    if (unitType === "g") {
      return { price_per_unit: price / (packCount * (unitSize / 1000)), unit: "kg" };
    } else if (unitType === "ml") {
      return { price_per_unit: price / (packCount * (unitSize / 1000)), unit: "L" };
    }
  }

  const perUnitMatch = packageSizing.match(/\$([\d.]+)\/(\d+)(ml|g)/);
  if (perUnitMatch) {
    const pricePerSmallUnit = parseFloat(perUnitMatch[1]);
    const smallUnitAmount = parseFloat(perUnitMatch[2]);
    const unitType = perUnitMatch[3];
    if (unitType === "g") {
      return { price_per_unit: (pricePerSmallUnit * 1000) / smallUnitAmount, unit: "kg" };
    } else if (unitType === "ml") {
      return { price_per_unit: (pricePerSmallUnit * 1000) / smallUnitAmount, unit: "L" };
    }
  }

  const volumeMatch = packageSizing.match(/([\d.]+)\s?(l|ml),\s?\$([\d.]+)\/(\d+)(ml)/i);
  if (volumeMatch) {
    const pricePerSmallUnit = parseFloat(volumeMatch[3]);
    const smallUnitAmount = parseFloat(volumeMatch[4]);
    return { price_per_unit: (pricePerSmallUnit * 1000) / smallUnitAmount, unit: "L" };
  }

  const perEachMatch = packageSizing.match(/\$([\d.]+)\/1ea/);
  if (perEachMatch) {
    return { price_per_unit: parseFloat(perEachMatch[1]), unit: "ea" };
  }

  const combinedPriceMatch = packageSizing.match(/\$([\d.]+)\/1kg.*\$([\d.]+)\/1lb/);
  if (combinedPriceMatch) {
    return { price_per_unit: parseFloat(combinedPriceMatch[1]), unit: "kg" };
  }

  return { price_per_unit: price || "N/A", unit: "N/A" };
}

const cleanLoblawsData = (data) => {
  if (!data || typeof data !== "object") return data;
  try {
    return data?.layout?.sections?.productListingSection?.components?.[0]?.data?.productGrid || {};
  } catch {
    return {};
  }
};

module.exports = {
  cleanLoblawsData,
  getStandardizedPrice,
};
