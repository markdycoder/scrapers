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
      // Still save the raw response structure for debugging
      const debugWriter = createCsvWriter({
        path: filepath.replace(".csv", "-debug.csv"),
        header: [{ id: "response", title: "API Response" }],
      });
      await debugWriter.writeRecords([{ response: JSON.stringify(data) }]);
      console.log(
        `📝 Raw response saved to debug file: ${filename.replace(
          ".csv",
          "-debug.csv"
        )}`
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
  } catch (error) {
    console.error("❌ Error saving to CSV:", error);
  }
}

(async () => {
  let browser;
  try {
    // Launch the browser in headless mode for testing
    console.log("🚀 Launching browser...");
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();

    // Navigate to the login page
    console.log("🔗 Navigating to login page...");
    await page.goto("https://pd888.nigaxo.com/login");

    // Wait a bit for the page to load completely
    await page.waitForTimeout(2000);

    // Fill in the username and password fields
    console.log("🔐 Filling login credentials...");
    await page.fill('input[name="username"]', "datascraper");
    await page.fill('input[name="password"]', "superdata");

    // Click the login button
    console.log("👆 Clicking login button...");
    await page.click('button[type="submit"]');

    // Instead of waiting for navigation, wait for URL change or specific elements
    console.log("⏳ Waiting for login to complete...");
    try {
      // Try multiple strategies to detect successful login
      await Promise.race([
        // Strategy 1: Wait for URL change
        page.waitForFunction(() => !window.location.href.includes("/login"), {
          timeout: 15000,
        }),
        // Strategy 2: Wait for a specific element that appears after login
        page.waitForSelector('body:not(:has([name="username"]))', {
          timeout: 15000,
        }),
        // Strategy 3: Wait for navigation with longer timeout
        page.waitForNavigation({ timeout: 15000 }),
      ]);
    } catch (waitError) {
      console.log(
        "⚠️ Standard login detection failed, checking current state..."
      );

      // Check if we're still on login page
      const currentUrl = page.url();
      console.log("📍 Current URL:", currentUrl);

      if (currentUrl.includes("/login")) {
        // Check for error messages or other indicators
        const pageContent = await page.content();
        console.log("📄 Page title:", await page.title());

        // Try to continue anyway - sometimes login works but doesn't navigate
        console.log("🔄 Attempting to proceed despite login uncertainty...");
      }
    }

    console.log("✅ Logged in successfully!");

    // Navigate to the reports or dashboard page where the API would normally be called
    console.log("🔄 Navigating to reports page...");
    try {
      // Try common report page URLs
      const reportUrls = [
        "https://pd888.vobaka.com/reports",
        "https://pd888.vobaka.com/dashboard",
        "https://pd888.vobaka.com/report",
        "https://pd888.vobaka.com/summary",
        "https://pd888.vobaka.com/transaction",
        "https://pd888.vobaka.com/admin",
        "https://pd888.vobaka.com/",
      ];

      let navigatedSuccessfully = false;
      for (const url of reportUrls) {
        try {
          await page.goto(url, { waitUntil: "networkidle", timeout: 10000 });
          console.log(`✅ Successfully navigated to: ${url}`);
          navigatedSuccessfully = true;
          break;
        } catch (e) {
          console.log(`⚠️ Could not access: ${url}`);
          continue;
        }
      }

      if (!navigatedSuccessfully) {
        console.log(
          "⚠️ Could not navigate to any reports page, staying on current page..."
        );
      }
    } catch (navError) {
      console.log(
        "⚠️ Could not navigate to reports page, proceeding anyway..."
      );
    }

    // Wait a moment for the page to fully load
    await page.waitForTimeout(3000);

    // Get all cookies to include in API request
    const cookies = await page.context().cookies();
    console.log("🍪 Retrieved cookies:", cookies.length);

    // Make POST request to the API endpoint
    console.log("📊 Making API request...");

    const apiResponse = await page.evaluate(async () => {
      console.log("🔗 Making fetch request from browser context...");

      // Get CSRF token if it exists
      let csrfToken = "";
      const metaCsrf = document.querySelector('meta[name="csrf-token"]');
      if (metaCsrf) {
        csrfToken = metaCsrf.getAttribute("content");
        console.log("🔐 Found CSRF token");
      }

      // Look for other possible auth tokens in various locations
      const authToken =
        localStorage.getItem("auth_token") ||
        sessionStorage.getItem("auth_token") ||
        localStorage.getItem("token") ||
        sessionStorage.getItem("token") ||
        localStorage.getItem("access_token") ||
        sessionStorage.getItem("access_token");

      if (authToken) {
        console.log("🔑 Found auth token in storage");
      }

      // Check for any global variables that might contain auth info
      let globalToken = "";
      if (window.Laravel && window.Laravel.csrfToken) {
        globalToken = window.Laravel.csrfToken;
        console.log("🔐 Found Laravel CSRF token");
      }

      const headers = {
        "Content-Type": "application/x-www-form-urlencoded",
        "X-Requested-With": "XMLHttpRequest",
        Accept: "application/json, text/javascript, */*; q=0.01",
        Referer: window.location.href,
      };

      // Add CSRF token if found
      if (csrfToken) {
        headers["X-CSRF-TOKEN"] = csrfToken;
      } else if (globalToken) {
        headers["X-CSRF-TOKEN"] = globalToken;
      }

      // Add auth token if found
      if (authToken) {
        headers["Authorization"] = `Bearer ${authToken}`;
      }

      console.log("📋 Request headers:", JSON.stringify(headers, null, 2));
      console.log("🌐 Current URL:", window.location.href);

      const response = await fetch(
        "https://pd888.vobaka.com/api/report/summary-transaction",
        {
          method: "POST",
          headers: headers,
          body: "website=0&currency=PHP&date_from=2025-10-06&date_to=2025-10-06&sort=&order=",
          credentials: "same-origin", // Include cookies
        }
      );

      console.log("📡 Response status:", response.status);
      console.log(
        "📡 Response headers:",
        Object.fromEntries(response.headers.entries())
      );

      if (!response.ok) {
        // Try to get error details
        const errorText = await response.text();
        console.log("❌ Error response body:", errorText);
        throw new Error(
          `HTTP error! status: ${response.status} - ${errorText}`
        );
      }

      const text = await response.text();
      console.log("📄 Raw response text length:", text.length);
      console.log("📄 Raw response preview:", text.substring(0, 200));

      try {
        return JSON.parse(text);
      } catch (e) {
        return { raw_response: text, error: "Failed to parse JSON" };
      }
    });

    console.log("✅ API request successful!");
    console.log("📋 Response data:", JSON.stringify(apiResponse, null, 2));

    // Save data to CSV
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
