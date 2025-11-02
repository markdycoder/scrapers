const { CONFIG, SUMMARY_ENDPOINTS } = require("../config");
const {
  launchBrowser,
  performLogin,
  navigateToPage,
  fetchApiData,
} = require("../utils/browser");
const {
  generateTimestamp,
  getTodayDate,
  getMinuteInterval,
  printSeparator,
  createFolderStructure,
  saveJsonData,
  capturePdfScreenshot,
  savePageAsHtml,
  printSuccessSummary,
  generateB2FolderPath,
} = require("../utils/file");
const { uploadFolderToB2 } = require("../utils/b2-upload");
const { createTimer, logInfo, logError } = require("../utils/logger");
const {
  insertScrapeRun,
  updateScrapeRunStatus,
  insertSummaryTransactions,
  insertSummaryBonus,
  insertSummaryWinlose,
} = require("../utils/db-operations");
const { testConnection } = require("../config/database");

/**
 * Fetch data from all summary endpoints
 * @param {Page} page - Playwright page instance
 * @param {string} dateString - Date string for API query
 * @returns {Promise<Object>} Combined data from all endpoints
 */
async function fetchAllSummaries(page, dateString) {
  const allSummaries = {};

  printSeparator();
  console.log("📊 Fetching API data from all endpoints...");

  for (const endpoint of SUMMARY_ENDPOINTS) {
    console.log(`\n   → ${endpoint.description}`);
    console.log(`     URL: ${endpoint.url}`);

    const requestBody = {
      website: "0",
      currency: "PHP",
      date_from: dateString,
      date_to: dateString,
      sort: "",
      order: "",
    };

    const apiResponse = await fetchApiData(page, endpoint.url, requestBody);

    if (apiResponse.error) {
      console.log(`     ❌ Failed: ${JSON.stringify(apiResponse)}`);
      allSummaries[endpoint.name] = { error: true, ...apiResponse };
    } else {
      const rowCount = apiResponse.rows ? apiResponse.rows.length : 0;
      console.log(`     ✅ Success: ${rowCount} records`);
      allSummaries[endpoint.name] = apiResponse;
    }

    await page.waitForTimeout(CONFIG.TIMEOUTS.BETWEEN_REQUESTS);
  }

  return allSummaries;
}

/**
 * Main function to scrape summary reports
 * @param {Object} options - Optional execution context for parallel mode
 * @param {Browser} options.browser - Existing browser instance (for parallel execution)
 * @param {Page} options.page - Existing page instance (for parallel execution)
 * @param {boolean} options.dbConnected - DB connection status (for parallel execution)
 * @param {boolean} options.sharedSession - Whether using shared login session
 * @returns {Promise<Object>} Result with success status and file paths
 */
async function scrapeSummaryReport(options = {}) {
  const mainTimer = createTimer("Summary Report Scraper");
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
    const interval = getMinuteInterval();
    runId = runTimestamp;
    console.log(`⏰ Run timestamp: ${runTimestamp}`);
    console.log(`📊 1-minute interval: ${interval} of 1439`);

    // Insert initial scrape run record
    if (dbConnected) {
      await insertScrapeRun({
        runId: runTimestamp,
        scrapeType: "summary",
        scrapeDate: today,
        scrapeIntervalNumber: parseInt(interval),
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
    console.log(`📅 Using date range: ${today} to ${today}`);
    const { dateFolderName, runFolderName, runFolderPath } =
      createFolderStructure("summary", today, runTimestamp, interval);

    // Step 3: Navigate to reports page
    printSeparator();
    console.log("🎯 This page triggers all 3 API endpoints");
    const navTimer = createTimer("Page Navigation");
    navTimer.start();
    await navigateToPage(page, CONFIG.URLS.REPORTS);
    navTimer.end();

    printSeparator();
    console.log("📸 Capturing data and screenshot from same page load");
    console.log("🎯 Objective: Match PDF with API data perfectly");

    // Step 4: Fetch all endpoint data
    const apiTimer = createTimer("API Data Fetching");
    apiTimer.start();
    const allSummaries = await fetchAllSummaries(page, today);
    apiTimer.end();

    // Step 5: Save JSON data
    const jsonFilename = `summary-${today}-${runTimestamp}_${interval}.json`;
    saveJsonData(allSummaries, runFolderPath, jsonFilename);

    // Step 6: Save page as HTML
    const htmlTimer = createTimer("HTML Page Save");
    htmlTimer.start();
    const htmlFilename = `summary-${today}-${runTimestamp}_${interval}.html`;
    await savePageAsHtml(page, runFolderPath, htmlFilename);
    htmlTimer.end();

    // Step 7: Save data to database
    if (dbConnected) {
      const dbTimer = createTimer("Database Save");
      dbTimer.start();
      printSeparator();
      console.log("💾 Saving data to database...");

      try {
        // Save each summary type to its respective table
        if (
          allSummaries.transactionSummary &&
          allSummaries.transactionSummary.rows
        ) {
          const txCount = await insertSummaryTransactions(
            runTimestamp,
            today,
            allSummaries.transactionSummary.rows
          );
          console.log(`   ✅ Saved ${txCount} transaction records`);
        }

        if (allSummaries.bonusSummary && allSummaries.bonusSummary.rows) {
          const bonusCount = await insertSummaryBonus(
            runTimestamp,
            today,
            allSummaries.bonusSummary.rows
          );
          console.log(`   ✅ Saved ${bonusCount} bonus records`);
        }

        if (allSummaries.winloseSummary && allSummaries.winloseSummary.rows) {
          const winloseCount = await insertSummaryWinlose(
            runTimestamp,
            today,
            allSummaries.winloseSummary.rows
          );
          console.log(`   ✅ Saved ${winloseCount} winlose records`);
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
      "Summary",
      dateFolderName,
      runFolderName,
      jsonFilename,
      htmlFilename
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

      // Generate new B2 folder path: YYYY-MM/YYYY-MM-DD/5mins/summary/
      const b2Prefix = `${CONFIG.B2.FOLDER_PREFIX}${generateB2FolderPath(
        today,
        "summary"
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
        scrapeType: "summary",
        scrapeDate: today,
        scrapeIntervalNumber: parseInt(interval),
        status: "success",

        jsonFilename,
        pdfFilename: htmlFilename, // Store HTML filename in pdfFilename field
        folderPath: runFolderPath,
        b2Uploaded: uploadResult?.success || false,
        b2Prefix: uploadResult?.success
          ? `${CONFIG.B2.FOLDER_PREFIX}${generateB2FolderPath(
              today,
              "summary"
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
      files: { json: jsonFilename, html: htmlFilename },
      upload: uploadResult,
    };
  } catch (error) {
    console.error("❌ Error occurred:", error.message);
    console.error("Stack trace:", error.stack);
    logError("Summary scraper failed", error);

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
  scrapeSummaryReport,
  fetchAllSummaries,
};
