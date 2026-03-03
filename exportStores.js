//////////////////////////////////////////////////////////////
//exportStores:
//Purpose: A script to create a CSV which contains all the stores of interest.
// This is used when uploading to MongoDB only. These stores are added manually in this file
// and can easily be found online.
//////////////////////////////////////////////////////////////
const fs = require("fs");
const { format } = require("fast-csv");

// Store data (all in Regina)
// const STORES = {
//   independent: ["7492, 7329"], // Independent store numbers - 2 stores
//   nofrills: ["3978"], // No Frills store numbers - only 1 in regina
//   superstore: ["1584", "1533", "1585"], // Superstore store numbers - only 3 stores
// };



const STORES = {
  independent: ["7492"], // Independent store numbers - 2 stores
  nofrills: ["3978"], // No Frills store numbers - only 1 in regina
  superstore: ["1584"], // Superstore store numbers - only 3 stores
};

// Convert store object into an array of store objects
const storeList = Object.entries(STORES).flatMap(([store_name, store_nums]) =>
  store_nums.map((store_num) => ({
    store_name: store_name.charAt(0).toUpperCase() + store_name.slice(1), // Capitalize first letter
    store_num,
    city: "Regina", // All stores are in Regina
  }))
);

// Export Stores to CSV
const exportStoresToCsv = (outputFile = "stores.csv") => {
  if (!storeList.length) {
    console.log("No stores to export.");
    return;
  }

  const writableStream = fs.createWriteStream(outputFile);
  const csvStream = format({ headers: true });

  csvStream.pipe(writableStream);

  storeList.forEach((store) => csvStream.write(store));

  csvStream.end();

  writableStream.on("finish", () => {
    console.log(`Stores successfully exported to ${outputFile}`);
  });

  writableStream.on("error", (err) => {
    console.error("Error writing CSV:", err);
  });
};

exportStoresToCsv();
