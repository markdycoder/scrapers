const { chromium } = require("playwright");
const createCsvWriter = require("csv-writer").createObjectCsvWriter;
const fs = require("fs");
const path = require("path");

// Function to save data to CSV
async function saveToCSV(data) {
  try {
    // Create timestamp for filename
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `transaction-summary-${timestamp}.csv`;
    const filepath = path.join(__dirname, filename);

    // Handle different data structures
    let records = [];

    if (Array.isArray(data)) {
      records = data;
    } else if (data && typeof data === "object") {
      if (data.data && Array.isArray(data.data)) {
        records = data.data;
      } else if (data.transactions && Array.isArray(data.transactions)) {
        records = data.transactions;
      } else {
        // If it's a single object, convert to array
        records = [data];
      }
    }

    if (records.length === 0) {
      console.log("⚠️ No data to save to CSV");
      return;
    }

    // Get all unique keys from all records to create headers
    const headers = [...new Set(records.flatMap(Object.keys))];

    // Create CSV writer
    const csvWriter = createCsvWriter({
      path: filepath,
      header: headers.map((key) => ({ id: key, title: key })),
    });

    // Write to CSV
    await csvWriter.writeRecords(records);
    console.log(`✅ Data saved to CSV: ${filename}`);
    console.log(`📁 File location: ${filepath}`);
  } catch (error) {
    console.error("❌ Error saving to CSV:", error);
  }
}

(async () => {
  // Launch the browser with UI (not headless)
  const browser = await chromium.launch({ headless: false, slowMo: 100 });
  const page = await browser.newPage();

  // Navigate to the login page
  await page.goto("https://pd888.nigaxo.com/login"); // <-- replace with your login URL

  // Fill in the username and password fields
  await page.fill('input[name="username"]', "datascraper"); // <-- replace selector
  await page.fill('input[name="password"]', "superdata"); // <-- replace selector

  // Click the login button
  await page.click('button[type="submit"]'); // <-- replace selector

  // Wait for navigation or confirmation of successful login
  await page.waitForNavigation();

  console.log("✅ Logged in successfully!");

  // Make POST request to the API endpoint
  console.log("📊 Making API request...");

  const apiResponse = await page.evaluate(async () => {
    const response = await fetch(
      "https://pd888.vobaka.com/api/report/summary-transaction",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "website=0&currency=PHP&date_from=2025-10-06&date_to=2025-10-06&sort=&order=",
      }
    );

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return await response.json();
  });

  console.log("✅ API request successful!");
  console.log("📋 Response data:", JSON.stringify(apiResponse, null, 2));

  // Save data to CSV
  await saveToCSV(apiResponse);

  // Keep the browser open for a bit to verify manually
  await page.waitForTimeout(5000);

  await browser.close();
})();
