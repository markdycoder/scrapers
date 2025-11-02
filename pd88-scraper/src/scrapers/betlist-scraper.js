const { CONFIG, BETLIST_ENDPOINT, BETLIST_URL } = require("../config");
const {
  launchBrowser,
  performLogin,
  navigateToPage,
  fetchApiData,
} = require("../utils/browser");
const {
  generateTimestamp,
  getTodayDate,
  get5MinuteInterval,
  printSeparator,
  createFolderStructure,
  saveJsonData,
  capturePdfScreenshot,
  printSuccessSummary,
  generateB2FolderPath,
} = require("../utils/file");
const { uploadFolderToB2 } = require("../utils/b2-upload");
const { createTimer, logInfo, logError } = require("../utils/logger");
const {
  insertScrapeRun,
  updateScrapeRunStatus,
  insertBetlist,
} = require("../utils/db-operations");
const { testConnection } = require("../config/database");

/**
 * Extract CSRF token from the page
 * @param {Page} page - Playwright page instance
 * @returns {Promise<string|null>} CSRF token or null if not found
 */
async function extractCsrfToken(page) {
  try {
    // Wait a bit to ensure page is fully loaded
    await page.waitForTimeout(1000);

    // Try to get token from page sources
    const token = await page.evaluate(() => {
      // Method 1: Check all script tags for _token pattern
      const scripts = document.querySelectorAll("script");
      for (const script of scripts) {
        const content = script.textContent || "";

        // Search for common token patterns in scripts
        const patterns = [
          /_token\s*[=:]\s*["']([^"']+)["']/,
          /csrfToken\s*[=:]\s*["']([^"']+)["']/,
          /csrf[_-]?token\s*[=:]\s*["']([^"']+)["']/i,
          /"_token"\s*:\s*"([^"]+)"/,
          /'_token'\s*:\s*'([^']+)'/,
        ];

        for (const pattern of patterns) {
          const match = content.match(pattern);
          if (match && match[1]) {
            return match[1];
          }
        }
      }

      // Method 2: Try meta tag with name="csrf-token"
      const metaTag = document.querySelector('meta[name="csrf-token"]');
      if (metaTag) {
        const content = metaTag.getAttribute("content");
        if (content) return content;
      }

      // Method 3: Try hidden input field
      const inputField = document.querySelector('input[name="_token"]');
      if (inputField && inputField.value) {
        return inputField.value;
      }

      // Method 4: Try window object
      if (typeof window._token !== "undefined" && window._token) {
        return window._token;
      }

      // Method 5: Try Laravel.csrfToken
      if (typeof window.Laravel !== "undefined" && window.Laravel.csrfToken) {
        return window.Laravel.csrfToken;
      }

      return null;
    });

    if (token) {
      console.log(`     🔑 CSRF token extracted: ${token.substring(0, 20)}...`);
      return token;
    } else {
      console.log(`     ⚠️  CSRF token not found, continuing without it`);
      return null;
    }
  } catch (error) {
    console.log(`     ⚠️  Error extracting token: ${error.message}`);
    return null;
  }
}

/**
 * Fetch data from betlist endpoint
 * @param {Page} page - Playwright page instance
 * @param {string} dateFrom - Start datetime string (YYYY-MM-DD HH:MM:SS)
 * @param {string} dateTo - End datetime string (YYYY-MM-DD HH:MM:SS)
 * @returns {Promise<Object>} Betlist data
 */
async function fetchBetlistData(page, dateFrom, dateTo) {
  printSeparator();
  console.log("📊 Fetching betlist data from API endpoint...");
  console.log(`\n   → ${BETLIST_ENDPOINT.description}`);
  console.log(`     URL: ${BETLIST_ENDPOINT.url}`);

  // Extract CSRF token from the page
  const csrfToken = await extractCsrfToken(page);

  // Use the correct payload format for betlist API
  // Note: dates include time (00:00:00 to 23:59:59)
  const requestBody = {
    username: "",
    currency: "",
    provider: "",
    product: "",
    date_from: dateFrom,
    date_to: dateTo,
    limit: "150",
    start: "0",
    sort: "",
    order: "",
  };

  // Add token if found
  if (csrfToken) {
    requestBody._token = csrfToken;
    console.log(`     🔑 Using CSRF token in request`);
  } else {
    console.log(`     ⚠️  No CSRF token - trying request without it`);
  }

  console.log(
    `     📋 Request parameters: date_from=${dateFrom}, date_to=${dateTo}, limit=20`
  );

  const apiResponse = await fetchApiData(
    page,
    BETLIST_ENDPOINT.url,
    requestBody
  );

  if (apiResponse.error) {
    console.log(`     ❌ Failed with status ${apiResponse.status}`);

    // If it's a 500 error with HTML response, the API might be down or URL is wrong
    if (apiResponse.response && apiResponse.response.includes("<!DOCTYPE")) {
      console.log(
        `     ⚠️  Received HTML response instead of JSON - possible API error or wrong endpoint`
      );
    }

    return { [BETLIST_ENDPOINT.name]: { error: true, ...apiResponse } };
  } else {
    const rowCount = apiResponse.rows ? apiResponse.rows.length : 0;
    console.log(`     ✅ Success: ${rowCount} records`);
    return { [BETLIST_ENDPOINT.name]: apiResponse };
  }
}

/**
 * Main function to scrape betlist reports
 * @returns {Promise<Object>} Result with success status and file paths
 */
async function scrapeBetlistReport(options = {}) {
  const mainTimer = createTimer("Betlist Report Scraper");
  mainTimer.start();

  const isParallel = options.sharedSession || false;
  let browser = options.browser;
  let page = options.page;
  let dbConnected = options.dbConnected;
  let runId;
  const today = getTodayDate();

  try {
    // Test database connection (only if not provided)
    if (dbConnected === undefined) {
      printSeparator();
      console.log("🗄️  Testing database connection...");
      dbConnected = await testConnection();
    if (!dbConnected) {
        console.log(
          "⚠️  Warning: Database connection failed. Will continue without DB save."
        );
      }
    }

    // Launch browser only if not provided (standalone mode)
    if (!browser) {
      const browserTimer = createTimer("Browser Launch");
      browserTimer.start();
      browser = await launchBrowser();
      page = await browser.newPage();
      browserTimer.end();
    }

    const runTimestamp = generateTimestamp();
    const interval = get5MinuteInterval();
    runId = runTimestamp;
    console.log(`⏰ Run timestamp: ${runTimestamp}`);
    console.log(`📊 5-minute interval: ${interval} of 288`);

    // Insert initial scrape run record
    if (dbConnected) {
      await insertScrapeRun({
        runId: runTimestamp,
        scrapeType: "betlist",
        scrapeDate: today,
        scrape5mNumber: parseInt(interval),
        status: "pending",
        startedAt: new Date().toISOString(),
      });
    }

    // Step 1: Login (only if not in shared session mode)
    if (!isParallel) {
      const loginTimer = createTimer("Login");
      loginTimer.start();
      await performLogin(page);
      loginTimer.end();
    } else {
      console.log("🔐 Using shared login session (parallel mode)");
    }

    // Step 2: Setup folder structure
    const dateTimeFrom = `${today} 00:00:00`; // Start of day
    const dateTimeTo = `${today} 23:59:59`; // End of day
    console.log(`📅 Using datetime range: ${dateTimeFrom} to ${dateTimeTo}`);

    const { dateFolderName, runFolderName, runFolderPath } =
      createFolderStructure("betlist", today, runTimestamp, interval);

    // Step 3: Navigate to betlist page
    printSeparator();
    console.log("🎯 Navigating to betlist report page");
    const navTimer = createTimer("Page Navigation");
    navTimer.start();
    await navigateToPage(page, BETLIST_URL);
    navTimer.end();

    // Wait additional time for JavaScript to fully execute and set CSRF token
    console.log("⏳ Waiting for page JavaScript to fully load...");
    await page.waitForTimeout(2000);

    // Step 3.5: Set the datetime range in the UI to match our API request
    console.log("📅 Setting datetime range in UI to match API request...");
    try {
      // The page uses EasyUI datetimebox components with IDs: rngdate_from and rngdate_to
      await page.evaluate(
        (dates) => {
          // Set date_from using EasyUI datetimebox API
          if (typeof $ !== "undefined" && $("#rngdate_from").length) {
            $("#rngdate_from").datetimebox("setValue", dates.from);
          }
          // Set date_to using EasyUI datetimebox API
          if (typeof $ !== "undefined" && $("#rngdate_to").length) {
            $("#rngdate_to").datetimebox("setValue", dates.to);
          }
        },
        { from: dateTimeFrom, to: dateTimeTo }
      );

      console.log(`     ✅ Set date_from to: ${dateTimeFrom}`);
      console.log(`     ✅ Set date_to to: ${dateTimeTo}`);

      // Wait a moment for the UI to update
      await page.waitForTimeout(500);

      // Click the search button to reload the table with new datetime range
      console.log("🔍 Clicking search button to reload data...");
      const searchButtonClicked = await page.evaluate(() => {
        const searchBtn = document.querySelector("#searchBtn");
        if (searchBtn) {
          searchBtn.click();
          return true;
        }
        return false;
      });

      if (searchButtonClicked) {
        console.log(`     ✅ Search button clicked`);
        // Wait for the table to reload with new data
        await page.waitForTimeout(2000);
      } else {
        console.log(`     ⚠️  Search button not found`);
      }
    } catch (error) {
      console.log(`     ⚠️  Could not set datetime inputs: ${error.message}`);
    }

    printSeparator();
    console.log("📸 Capturing data and screenshot from same page load");
    console.log("🎯 Objective: Match PDF with API data perfectly");

    // Step 4: Fetch betlist data
    const apiTimer = createTimer("API Data Fetching");
    apiTimer.start();
    const betlistData = await fetchBetlistData(page, dateTimeFrom, dateTimeTo);
    apiTimer.end();

    // Step 5: Save JSON data
    const jsonFilename = `betlist-${today}-${runTimestamp}_${interval}.json`;
    saveJsonData(betlistData, runFolderPath, jsonFilename);

    // Step 6: Capture PDF screenshot
    const pdfTimer = createTimer("PDF Screenshot");
    pdfTimer.start();
    const pdfFilename = `betlist-${today}-${runTimestamp}_${interval}.pdf`;
    await capturePdfScreenshot(page, runFolderPath, pdfFilename);
    pdfTimer.end();

    // Step 7: Save data to database
    if (dbConnected) {
      const dbTimer = createTimer("Database Save");
      dbTimer.start();
      printSeparator();
      console.log("💾 Saving data to database...");

      try {
        if (
          betlistData &&
          betlistData.betlistData &&
          betlistData.betlistData.rows
        ) {
          const result = await insertBetlist(
            runTimestamp,
            today,
            betlistData.betlistData.rows
          );
          console.log(
            `   ✅ Inserted ${result.inserted} new records, ℹ️  Skipped ${result.skipped} duplicates`
          );
        } else {
          console.log(`   ℹ️  No betlist data to save`);
        }

        dbTimer.end();
      } catch (dbError) {
        logError("Database save failed", dbError);
        console.log(
          "   ⚠️  Warning: Database save failed, but files were saved locally"
        );
      }
    }

    // Step 8: Print success summary
    printSuccessSummary(
      "Betlist",
      dateFolderName,
      runFolderName,
      jsonFilename,
      pdfFilename
    );

    // Step 9: Upload to B2 if enabled
    let uploadResult = null;
    if (CONFIG.B2.ENABLED) {
      const uploadTimer = createTimer("B2 Upload");
      uploadTimer.start();

      const b2Config = {
        applicationKeyId: CONFIG.B2.APPLICATION_KEY_ID,
        applicationKey: CONFIG.B2.APPLICATION_KEY,
        bucketId: CONFIG.B2.BUCKET_ID,
        bucketName: CONFIG.B2.BUCKET_NAME,
      };

      // Generate new B2 folder path: YYYY-MM/YYYY-MM-DD/5mins/betlist/
      const b2Prefix = `${CONFIG.B2.FOLDER_PREFIX}${generateB2FolderPath(
        today,
        "betlist"
      )}`;
      uploadResult = await uploadFolderToB2(b2Config, runFolderPath, b2Prefix);
      uploadTimer.end();
    }

    // Step 10: Update scrape run status to success
    if (dbConnected) {
      await updateScrapeRunStatus(runTimestamp, "success");
      const duration = mainTimer.getDuration();
      await insertScrapeRun({
        runId: runTimestamp,
        scrapeType: "betlist",
        scrapeDate: today,
        scrape5mNumber: parseInt(interval),
        status: "success",
        jsonFilename,
        pdfFilename,
        folderPath: runFolderPath,
        b2Uploaded: uploadResult?.success || false,
        b2Prefix: uploadResult?.success
          ? `${CONFIG.B2.FOLDER_PREFIX}${generateB2FolderPath(
              today,
              "betlist"
            )}`
          : null,
        startedAt: new Date(Date.now() - duration).toISOString(),
        completedAt: new Date().toISOString(),
      });
    }

    mainTimer.end();

    return {
      success: true,
      folder: `${dateFolderName}/${runFolderName}`,
      files: { json: jsonFilename, pdf: pdfFilename },
      upload: uploadResult,
    };
  } catch (error) {
    console.error("❌ Error occurred:", error.message);
    console.error("Stack trace:", error.stack);
    logError("Betlist scraper failed", error);

    // Update scrape run status to failed
    if (runId) {
      try {
        await updateScrapeRunStatus(runId, "failed", error.message);
      } catch (dbError) {
        logError("Failed to update scrape run status", dbError);
      }
    }

    mainTimer.end();
    return { success: false, error: error.message };
  } finally {
    // Only close browser if we created it (standalone mode)
    if (browser && !isParallel) {
      await browser.close();
    }
  }
}

module.exports = {
  scrapeBetlistReport,
  fetchBetlistData,
  extractCsrfToken,
};
