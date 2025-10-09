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
  printSeparator,
  createFolderStructure,
  saveJsonData,
  capturePdfScreenshot,
  printSuccessSummary,
} = require("../utils/file");
const { uploadFolderToB2 } = require("../utils/b2-upload");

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
 * @returns {Promise<Object>} Result with success status and file paths
 */
async function scrapeSummaryReport() {
  let browser;
  try {
    browser = await launchBrowser();
    const page = await browser.newPage();

    const runTimestamp = generateTimestamp();
    console.log(`⏰ Run timestamp: ${runTimestamp}`);

    // Step 1: Login
    await performLogin(page);

    // Step 2: Setup folder structure
    const today = getTodayDate();
    console.log(`📅 Using date range: ${today} to ${today}`);
    const { dateFolderName, runFolderName, runFolderPath } =
      createFolderStructure("summary", today, runTimestamp);

    // Step 3: Navigate to reports page
    printSeparator();
    console.log("🎯 This page triggers all 3 API endpoints");
    await navigateToPage(page, CONFIG.URLS.REPORTS);

    printSeparator();
    console.log("📸 Capturing data and screenshot from same page load");
    console.log("🎯 Objective: Match PDF with API data perfectly");

    // Step 4: Fetch all endpoint data
    const allSummaries = await fetchAllSummaries(page, today);

    // Step 5: Save JSON data
    const jsonFilename = `summary-${runTimestamp}.json`;
    saveJsonData(allSummaries, runFolderPath, jsonFilename);

    // Step 6: Capture PDF screenshot
    const pdfFilename = `summary-page-${runTimestamp}.pdf`;
    await capturePdfScreenshot(page, runFolderPath, pdfFilename);

    // Step 7: Print success summary
    printSuccessSummary(
      "Summary",
      dateFolderName,
      runFolderName,
      jsonFilename,
      pdfFilename
    );

    // Step 8: Upload to B2 if enabled
    let uploadResult = null;
    if (CONFIG.B2.ENABLED) {
      const b2Config = {
        applicationKeyId: CONFIG.B2.APPLICATION_KEY_ID,
        applicationKey: CONFIG.B2.APPLICATION_KEY,
        bucketId: CONFIG.B2.BUCKET_ID,
        bucketName: CONFIG.B2.BUCKET_NAME,
      };

      const b2Prefix = `${CONFIG.B2.FOLDER_PREFIX}${dateFolderName}/${runFolderName}/`;
      uploadResult = await uploadFolderToB2(b2Config, runFolderPath, b2Prefix);
    }

    return {
      success: true,
      folder: `${dateFolderName}/${runFolderName}`,
      files: { json: jsonFilename, pdf: pdfFilename },
      upload: uploadResult,
    };
  } catch (error) {
    console.error("❌ Error occurred:", error.message);
    console.error("Stack trace:", error.stack);
    return { success: false, error: error.message };
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

module.exports = {
  scrapeSummaryReport,
  fetchAllSummaries,
};
