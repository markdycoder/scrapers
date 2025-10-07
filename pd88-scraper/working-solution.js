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
      } else if (data.results && Array.isArray(data.results)) {
        records = data.results;
      } else {
        // If it's a single object, convert to array
        records = [data];
      }
    }

    if (records.length === 0) {
      console.log("⚠️ No tabular data found, saving raw response");
      // Still save the raw response structure for debugging
      const debugWriter = createCsvWriter({
        path: filepath.replace(".csv", "-raw.csv"),
        header: [{ id: "response", title: "API Response" }],
      });
      await debugWriter.writeRecords([{ response: JSON.stringify(data) }]);
      console.log(
        `📝 Raw response saved to: ${filename.replace(".csv", "-raw.csv")}`
      );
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
    console.log(`📊 Records exported: ${records.length}`);
  } catch (error) {
    console.error("❌ Error saving to CSV:", error);
  }
}

(async () => {
  let browser;
  try {
    console.log("🚀 Launching browser...");
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();

    // Navigate to login page
    console.log("🔗 Navigating to login page...");
    await page.goto("https://pd888.nigaxo.com/login");
    await page.waitForTimeout(2000);

    // Fill login credentials
    console.log("🔐 Filling login credentials...");
    await page.fill('input[name="username"]', "datascraper");
    await page.fill('input[name="password"]', "superdata");

    // Submit login
    console.log("👆 Clicking login button...");
    await page.click('button[type="submit"]');
    await page.waitForTimeout(5000);

    console.log("✅ Logged in successfully!");

    // Navigate to reports page to establish proper context
    console.log("🔄 Navigating to reports page...");
    await page.goto("https://pd888.nigaxo.com/report/summary-new");
    await page.waitForTimeout(3000);

    console.log("📊 Making API request with correct headers...");

    const apiResponse = await page.evaluate(async () => {
      const response = await fetch(
        "https://pd888.vobaka.com/api/report/summary-transaction",
        {
          method: "POST",
          headers: {
            Accept: "application/json, text/javascript, */*; q=0.01",
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "X-API-Key": "ZwZykNvUs7q5rj4QTJjE5fCtYH38SF7j", // This was the missing piece!
            Origin: "https://pd888.nigaxo.com",
            Referer: "https://pd888.nigaxo.com/",
            "User-Agent": navigator.userAgent,
          },
          body: "website=0&currency=PHP&date_from=2025-10-06&date_to=2025-10-06&sort=&order=",
          credentials: "omit", // Don't include cookies since we have API key
        }
      );

      console.log("📡 Response status:", response.status);

      if (!response.ok) {
        const errorText = await response.text();
        console.log("❌ Error response:", errorText);
        throw new Error(
          `HTTP error! status: ${response.status} - ${errorText}`
        );
      }

      const text = await response.text();
      console.log("📄 Response length:", text.length);
      console.log("📄 Response preview:", text.substring(0, 200));

      try {
        return JSON.parse(text);
      } catch (e) {
        return { raw_response: text, error: "Failed to parse JSON" };
      }
    });

    console.log("✅ API request successful!");
    console.log("📋 Response data:", JSON.stringify(apiResponse, null, 2));

    // Save to CSV
    await saveToCSV(apiResponse);

    console.log("🎉 Process completed successfully!");
  } catch (error) {
    console.error("❌ Error occurred:", error.message);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
})();
