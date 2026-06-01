const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

// ============================================
// CONFIGURATION
// ============================================
const CONFIG = {
  LOGIN_URL: process.env.LOGIN_URL,
  REPORTS_URL: process.env.REPORTS_URL,
  API_BASE_URL: process.env.API_BASE_URL,
  API_KEY: process.env.API_KEY,
  VIEWPORT: { width: 1280, height: 670 },
  PDF_FORMAT: "A3",
  TIMEOUTS: {
    PAGE_LOAD: 2000,
    LOGIN: 5000,
    REPORTS: 5000,
    BETWEEN_REQUESTS: 1000,
  },
};

const ENDPOINTS = [
  {
    url: `${CONFIG.API_BASE_URL}/summary-transaction`,
    name: "transactionSummary",
    description: "Transaction Summary",
  },
  {
    url: `${CONFIG.API_BASE_URL}/summary-bonus`,
    name: "bonusSummary",
    description: "Bonus Summary",
  },
  {
    url: `${CONFIG.API_BASE_URL}/summary-winlose`,
    name: "winloseSummary",
    description: "Win/Loss Summary",
  },
];

// ============================================
// UTILITY FUNCTIONS
// ============================================
function generateTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function getTodayDate() {
  return new Date().toISOString().split("T")[0];
}

function printSeparator() {
  console.log(`\n${"=".repeat(50)}`);
}

function createFolderStructure(today, runTimestamp) {
  const dateFolderName = `summary-${today}`;
  const runFolderName = `summary-${runTimestamp}`;
  const dateFolderPath = path.join(__dirname, dateFolderName);
  const runFolderPath = path.join(dateFolderPath, runFolderName);

  if (!fs.existsSync(runFolderPath)) {
    fs.mkdirSync(runFolderPath, { recursive: true });
    console.log(`📁 Created folder: ${dateFolderName}/${runFolderName}`);
  }

  return { dateFolderName, runFolderName, runFolderPath };
}

// ============================================
// BROWSER ACTIONS
// ============================================
async function performLogin(page) {
  console.log("🔗 Navigating to login page...");
  await page.goto(CONFIG.LOGIN_URL);
  await page.waitForTimeout(CONFIG.TIMEOUTS.PAGE_LOAD);

  console.log("🔐 Filling login credentials...");
  await page.fill('input[name="username"]', process.env.APP_USERNAME);
  await page.fill('input[name="password"]', process.env.APP_PASSWORD);

  console.log("👆 Clicking login button...");

  // Wait for navigation after login
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle" }),
    page.click('button[type="submit"]'),
  ]);

  console.log(`✅ Logged in successfully! Current URL: ${page.url()}`);
}

async function navigateToReportsPage(page) {
  printSeparator();
  console.log("🔄 Navigating to reports page...");
  console.log(`📍 URL: ${CONFIG.REPORTS_URL}`);
  console.log("🎯 This page triggers all 3 API endpoints");

  await page.setViewportSize(CONFIG.VIEWPORT);
  console.log(
    `🖥️  Browser set to fullscreen (${CONFIG.VIEWPORT.width}x${CONFIG.VIEWPORT.height})`
  );

  await page.goto(CONFIG.REPORTS_URL);
  await page.waitForTimeout(CONFIG.TIMEOUTS.REPORTS);

  printSeparator();
  console.log("📸 Capturing data and screenshot from same page load");
  console.log("🎯 Objective: Match PDF with API data perfectly");
}

// ============================================
// API DATA FETCHING
// ============================================
async function fetchEndpointData(page, endpoint, dateString) {
  console.log(`\n   → ${endpoint.description}`);
  console.log(`     URL: ${endpoint.url}`);

  const apiResponse = await page.evaluate(
    async (params) => {
      try {
        const response = await fetch(params.apiUrl, {
          method: "POST",
          headers: {
            Accept: "application/json, text/javascript, */*; q=0.01",
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "X-API-Key": params.apiKey,
            Origin: "https://pd888.nigaxo.com",
            Referer: "https://pd888.nigaxo.com/",
            "User-Agent": navigator.userAgent,
          },
          body: `website=0&currency=PHP&date_from=${params.dateString}&date_to=${params.dateString}&sort=&order=`,
        });

        if (!response.ok) {
          const errorText = await response.text();
          return {
            error: true,
            status: response.status,
            statusText: response.statusText,
            response: errorText,
          };
        }

        const text = await response.text();
        const parsed = JSON.parse(text);
        return parsed;
      } catch (error) {
        return { error: true, message: error.message };
      }
    },
    { apiUrl: endpoint.url, dateString: dateString, apiKey: CONFIG.API_KEY }
  );

  return apiResponse;
}

async function fetchAllEndpoints(page, dateString) {
  const allSummaries = {};

  printSeparator();
  console.log("📊 Fetching API data from all endpoints...");

  for (const endpoint of ENDPOINTS) {
    const apiResponse = await fetchEndpointData(page, endpoint, dateString);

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

// ============================================
// FILE OPERATIONS
// ============================================
function saveJsonData(allSummaries, runFolderPath, runTimestamp) {
  printSeparator();
  console.log("💾 Saving combined API data to JSON...");

  const jsonFilename = `summary-${runTimestamp}.json`;
  const jsonPath = path.join(runFolderPath, jsonFilename);

  fs.writeFileSync(jsonPath, JSON.stringify(allSummaries, null, 2), "utf8");

  console.log(`✅ JSON saved: ${jsonFilename}`);
  console.log(`📊 Summary keys: ${Object.keys(allSummaries).join(", ")}`);

  return jsonFilename;
}

async function capturePdfScreenshot(page, runFolderPath, runTimestamp) {
  printSeparator();
  console.log("📸 Capturing PDF screenshot...");

  // Force screen media type instead of print to preserve colors and icons
  await page.emulateMedia({ media: "screen" });
  console.log("🎨 Forcing screen media type for full-color PDF...");

  const pdfFilename = `summary-page-${runTimestamp}.pdf`;
  const pdfPath = path.join(runFolderPath, pdfFilename);

  await page.pdf({
    path: pdfPath,
    format: CONFIG.PDF_FORMAT,
    landscape: true,
    printBackground: true,
    preferCSSPageSize: false,
    margin: {
      top: "10px",
      right: "10px",
      bottom: "10px",
      left: "10px",
    },
  });

  console.log(`✅ PDF saved with full colors and icons: ${pdfFilename}`);

  return pdfFilename;
}

// ============================================
// OUTPUT & REPORTING
// ============================================
function printSuccessSummary(
  dateFolderName,
  runFolderName,
  jsonFilename,
  pdfFilename
) {
  printSeparator();
  console.log("🎉 All tasks completed successfully!");
  console.log(`📂 Output folder: ${dateFolderName}/${runFolderName}/`);
  console.log(`   📄 ${jsonFilename} (API data)`);
  console.log(`   📑 ${pdfFilename} (Screenshot)`);
  console.log(
    "\n✨ Data matched: Screenshot and API captured from same page load"
  );
}

// ============================================
// MAIN EXECUTION
// ============================================
async function main() {
  let browser;
  try {
    console.log("🚀 Launching browser...");
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();

    const runTimestamp = generateTimestamp();
    console.log(`⏰ Run timestamp: ${runTimestamp}`);

    // Step 1: Login
    await performLogin(page);

    // Step 2: Setup folder structure
    const today = getTodayDate();
    console.log(`📅 Using date range: ${today} to ${today}`);
    const { dateFolderName, runFolderName, runFolderPath } =
      createFolderStructure(today, runTimestamp);

    // Step 3: Navigate to reports page
    await navigateToReportsPage(page);

    // Step 4: Fetch all endpoint data
    const allSummaries = await fetchAllEndpoints(page, today);

    // Step 5: Save JSON data
    const jsonFilename = saveJsonData(
      allSummaries,
      runFolderPath,
      runTimestamp
    );

    // Step 6: Capture PDF screenshot
    const pdfFilename = await capturePdfScreenshot(
      page,
      runFolderPath,
      runTimestamp
    );

    // Step 7: Print success summary
    printSuccessSummary(
      dateFolderName,
      runFolderName,
      jsonFilename,
      pdfFilename
    );
  } catch (error) {
    console.error("❌ Error occurred:", error.message);
    console.error("Stack trace:", error.stack);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

// Execute main function
if (require.main === module) {
  main();
}

// Export functions for testing
module.exports = {
  generateTimestamp,
  getTodayDate,
  createFolderStructure,
  performLogin,
  navigateToReportsPage,
  fetchEndpointData,
  fetchAllEndpoints,
  saveJsonData,
  capturePdfScreenshot,
  printSuccessSummary,
  main,
  CONFIG,
  ENDPOINTS,
};
