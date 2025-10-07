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
    // Launch the browser - try non-headless to see what's happening
    console.log("🚀 Launching browser...");
    browser = await chromium.launch({
      headless: false, // Changed to false to see the browser
      slowMo: 100,
    });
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

    // Wait for login to complete
    console.log("⏳ Waiting for login to complete...");
    await page.waitForTimeout(5000); // Give it more time

    console.log("✅ Logged in successfully!");

    // Navigate to the reports page
    console.log("🔄 Navigating to reports page...");
    await page.goto("https://pd888.vobaka.com/reports");
    await page.waitForTimeout(3000);

    console.log("📊 Looking for existing forms or AJAX calls...");

    // Try to find if there's an existing form or button that makes this API call
    const pageContent = await page.content();
    const hasForm = await page.evaluate(() => {
      // Look for forms that might submit to the API
      const forms = document.querySelectorAll("form");
      const scripts = document.querySelectorAll("script");

      console.log("Forms found:", forms.length);
      console.log("Scripts found:", scripts.length);

      // Check if there are any existing AJAX calls we can inspect
      return {
        forms: forms.length,
        scripts: scripts.length,
        hasJquery: typeof window.$ !== "undefined",
        hasAxios: typeof window.axios !== "undefined",
      };
    });

    console.log("📋 Page analysis:", hasForm);

    // Try to intercept any existing network requests to see how they're made
    page.on("request", (request) => {
      if (request.url().includes("summary-transaction")) {
        console.log("🕵️ Intercepted request to summary-transaction:");
        console.log("Method:", request.method());
        console.log("Headers:", request.headers());
        console.log("Post data:", request.postData());
      }
    });

    // Look for any buttons or elements that might trigger the API call
    const formElements = await page.evaluate(() => {
      const buttons = Array.from(
        document.querySelectorAll('button, input[type="submit"], [onclick]')
      );
      const forms = Array.from(document.querySelectorAll("form"));

      return {
        buttons: buttons.map((b) => ({
          text: b.textContent?.trim() || b.value || "No text",
          onclick: b.getAttribute("onclick"),
          type: b.type,
          name: b.name,
        })),
        forms: forms.map((f) => ({
          action: f.action,
          method: f.method,
          id: f.id,
          class: f.className,
        })),
      };
    });

    console.log("🔍 Found buttons:", formElements.buttons.slice(0, 5)); // Show first 5
    console.log("🔍 Found forms:", formElements.forms);

    // Try the API call with maximum authentication info
    console.log("📊 Making API request with enhanced headers...");

    const apiResponse = await page.evaluate(async () => {
      // Get all possible auth tokens and headers
      const allCookies = document.cookie;
      const csrfMeta = document.querySelector('meta[name="csrf-token"]');
      const csrfInput = document.querySelector('input[name="_token"]');

      let csrfToken = "";
      if (csrfMeta) csrfToken = csrfMeta.getAttribute("content");
      if (csrfInput) csrfToken = csrfInput.value;

      // Check for Laravel or other framework tokens
      const laravelToken = window.Laravel?.csrfToken;
      if (laravelToken) csrfToken = laravelToken;

      console.log("🍪 All cookies:", allCookies);
      console.log("🔐 CSRF token found:", !!csrfToken);

      const headers = {
        "Content-Type": "application/x-www-form-urlencoded",
        "X-Requested-With": "XMLHttpRequest",
        Accept: "application/json, text/javascript, */*; q=0.01",
        Referer: window.location.href,
        Origin: window.location.origin,
      };

      if (csrfToken) {
        headers["X-CSRF-TOKEN"] = csrfToken;
      }

      console.log("📋 Final request headers:", headers);
      console.log("🌐 Making request from URL:", window.location.href);

      try {
        const response = await fetch(
          "https://pd888.vobaka.com/api/report/summary-transaction",
          {
            method: "POST",
            headers: headers,
            body: "website=0&currency=PHP&date_from=2025-10-06&date_to=2025-10-06&sort=&order=",
            credentials: "same-origin",
          }
        );

        console.log("📡 Response status:", response.status);

        const text = await response.text();
        console.log("📄 Response text:", text.substring(0, 500));

        if (!response.ok) {
          return {
            error: true,
            status: response.status,
            statusText: response.statusText,
            response: text,
          };
        }

        try {
          return JSON.parse(text);
        } catch (e) {
          return { raw_response: text, error: "Failed to parse JSON" };
        }
      } catch (fetchError) {
        console.log("❌ Fetch error:", fetchError.message);
        return { error: true, message: fetchError.message };
      }
    });

    if (apiResponse.error) {
      console.log("❌ API request failed:", apiResponse);
      // Still save the error response for analysis
      await saveToCSV(apiResponse);
    } else {
      console.log("✅ API request successful!");
      console.log("📋 Response data:", JSON.stringify(apiResponse, null, 2));
      await saveToCSV(apiResponse);
    }

    // Keep browser open for manual inspection
    console.log(
      "🔍 Keeping browser open for 10 seconds for manual inspection..."
    );
    await page.waitForTimeout(10000);

    console.log("🎉 Process completed!");
  } catch (error) {
    console.error("❌ Error occurred:", error.message);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
})();
