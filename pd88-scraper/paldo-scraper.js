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

    console.log("💾 Processing data for CSV export...");
    console.log("📊 Data structure:", typeof data);

    let records = [];

    // Handle the API response structure properly
    if (data && typeof data === "object") {
      // Check if it's the expected API response format
      if (data.rows && Array.isArray(data.rows)) {
        records = data.rows;
        console.log(`📋 Found ${records.length} transaction records`);
      } else if (Array.isArray(data)) {
        records = data;
        console.log(`📋 Found ${records.length} records in array format`);
      } else if (data.data && Array.isArray(data.data)) {
        records = data.data;
        console.log(`📋 Found ${records.length} records in data property`);
      } else {
        // Single object or unknown structure
        records = [data];
        console.log("📋 Treating as single record");
      }
    }

    if (records.length === 0) {
      console.log("⚠️ No records found, saving raw response for analysis");
      // Save raw response
      const debugWriter = createCsvWriter({
        path: filepath.replace(".csv", "-raw.csv"),
        header: [{ id: "response", title: "Raw API Response" }],
      });
      await debugWriter.writeRecords([
        { response: JSON.stringify(data, null, 2) },
      ]);
      console.log(
        `📝 Raw response saved to: ${path.basename(
          filepath.replace(".csv", "-raw.csv")
        )}`
      );
      return;
    }

    // Flatten nested objects for CSV export
    const flattenedRecords = records.map((record) => {
      const flatRecord = {};

      function flatten(obj, prefix = "") {
        for (const [key, value] of Object.entries(obj)) {
          const newKey = prefix ? `${prefix}_${key}` : key;

          if (
            value !== null &&
            typeof value === "object" &&
            !Array.isArray(value)
          ) {
            flatten(value, newKey);
          } else if (Array.isArray(value)) {
            flatRecord[newKey] = JSON.stringify(value);
          } else {
            flatRecord[newKey] = value;
          }
        }
      }

      flatten(record);
      return flatRecord;
    });

    // Get all unique keys from all records to create headers
    const headers = [...new Set(flattenedRecords.flatMap(Object.keys))].sort();

    console.log(
      `📊 CSV will have ${headers.length} columns: ${headers
        .slice(0, 5)
        .join(", ")}${headers.length > 5 ? "..." : ""}`
    );

    // Create CSV writer
    const csvWriter = createCsvWriter({
      path: filepath,
      header: headers.map((key) => ({ id: key, title: key })),
    });

    // Write to CSV
    await csvWriter.writeRecords(flattenedRecords);
    console.log(`✅ Data saved to CSV: ${path.basename(filename)}`);
    console.log(`📁 File location: ${filepath}`);
    console.log(`📊 Records exported: ${flattenedRecords.length}`);
    console.log(`📊 Columns: ${headers.length}`);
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

    console.log("📊 Making API request to fetch transaction summary...");

    const apiResponse = await page.evaluate(async () => {
      try {
        const response = await fetch(
          "https://pd888.vobaka.com/api/report/summary-transaction",
          {
            method: "POST",
            headers: {
              Accept: "application/json, text/javascript, */*; q=0.01",
              "Content-Type":
                "application/x-www-form-urlencoded; charset=UTF-8",
              "X-API-Key": "ZwZykNvUs7q5rj4QTJjE5fCtYH38SF7j",
              Origin: "https://pd888.nigaxo.com",
              Referer: "https://pd888.nigaxo.com/",
              "User-Agent": navigator.userAgent,
            },
            body: "website=0&currency=PHP&date_from=2025-10-06&date_to=2025-10-06&sort=&order=",
          }
        );

        console.log("📡 Response status:", response.status);
        console.log(
          "📡 Response headers:",
          Object.fromEntries(response.headers.entries())
        );

        if (!response.ok) {
          const errorText = await response.text();
          console.log("❌ Error response:", errorText);
          return {
            error: true,
            status: response.status,
            statusText: response.statusText,
            response: errorText,
          };
        }

        const text = await response.text();
        console.log("📄 Response length:", text.length);
        console.log("📄 Response preview:", text.substring(0, 300));

        try {
          const parsed = JSON.parse(text);
          console.log("✅ Successfully parsed JSON response");
          console.log("📊 Response structure:", Object.keys(parsed));

          // Log more details about the structure
          if (parsed.rows) {
            console.log(
              "📋 Found 'rows' property with",
              parsed.rows.length,
              "items"
            );
            if (parsed.rows.length > 0) {
              console.log("📋 Sample row keys:", Object.keys(parsed.rows[0]));
            }
          }

          return parsed;
        } catch (e) {
          console.log("❌ Failed to parse JSON:", e.message);
          return { raw_response: text, parse_error: e.message };
        }
      } catch (fetchError) {
        console.log("❌ Fetch error:", fetchError.message);
        return { error: true, fetch_error: fetchError.message };
      }
    });

    if (apiResponse.error) {
      console.log("❌ API request failed:", apiResponse);
      // Still save the error for analysis
      await saveToCSV(apiResponse);
    } else {
      console.log("✅ API request successful!");
      console.log("📋 Data summary:");
      if (apiResponse.rows) {
        console.log(`  - Total rows: ${apiResponse.rows.length}`);
        console.log(`  - Data structure: Transaction summary records`);
      }

      // Save to CSV
      await saveToCSV(apiResponse);
    }

    console.log("🎉 Process completed successfully!");
  } catch (error) {
    console.error("❌ Error occurred:", error.message);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
})();
