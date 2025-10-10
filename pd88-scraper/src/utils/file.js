const fs = require("fs");
const path = require("path");
const { CONFIG } = require("../config");

/**
 * Generate timestamp for file naming
 * @returns {string} Timestamp in ISO format with special chars replaced
 */
function generateTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

/**
 * Get today's date in YYYY-MM-DD format
 * @returns {string} Today's date
 */
function getTodayDate() {
  return new Date().toISOString().split("T")[0];
}

/**
 * Print a separator line for console output
 */
function printSeparator() {
  console.log(`\n${"=".repeat(50)}`);
}

/**
 * Create folder structure for storing scraper output
 * @param {string} scraperName - Name of the scraper (e.g., "summary", "other")
 * @param {string} today - Today's date
 * @param {string} runTimestamp - Run timestamp
 * @returns {Object} Folder paths
 */
function createFolderStructure(scraperName, today, runTimestamp) {
  const dateFolderName = `${scraperName}-${today}`;
  const runFolderName = `${scraperName}-${runTimestamp}`;
  const dateFolderPath = path.join(__dirname, "..", "..", dateFolderName);
  const runFolderPath = path.join(dateFolderPath, runFolderName);

  if (!fs.existsSync(runFolderPath)) {
    fs.mkdirSync(runFolderPath, { recursive: true });
    console.log(`📁 Created folder: ${dateFolderName}/${runFolderName}`);
  }

  return { dateFolderName, runFolderName, runFolderPath };
}

/**
 * Save data to JSON file
 * @param {Object} data - Data to save
 * @param {string} runFolderPath - Folder path
 * @param {string} filename - File name
 * @returns {string} Filename
 */
function saveJsonData(data, runFolderPath, filename) {
  printSeparator();
  console.log("💾 Saving data to JSON...");

  const jsonPath = path.join(runFolderPath, filename);
  fs.writeFileSync(jsonPath, JSON.stringify(data, null, 2), "utf8");

  console.log(`✅ JSON saved: ${filename}`);
  console.log(`📊 Data keys: ${Object.keys(data).join(", ")}`);

  return filename;
}

/**
 * Capture PDF screenshot of the current page
 * @param {Page} page - Playwright page instance
 * @param {string} runFolderPath - Folder path
 * @param {string} filename - File name
 * @returns {Promise<string>} PDF filename
 */
async function capturePdfScreenshot(page, runFolderPath, filename) {
  printSeparator();
  console.log("📸 Capturing PDF screenshot...");

  // Force screen media type instead of print to preserve colors and icons
  await page.emulateMedia({ media: "screen" });
  console.log("🎨 Forcing screen media type for full-color PDF...");

  const pdfPath = path.join(runFolderPath, filename);

  await page.pdf({
    path: pdfPath,
    format: CONFIG.PDF.FORMAT,
    landscape: CONFIG.PDF.LANDSCAPE,
    printBackground: CONFIG.PDF.PRINT_BACKGROUND,
    preferCSSPageSize: CONFIG.PDF.PREFER_CSS_PAGE_SIZE,
    margin: CONFIG.PDF.MARGIN,
  });

  console.log(`✅ PDF saved with full colors and icons: ${filename}`);

  return filename;
}

/**
 * Print success summary
 * @param {string} scraperName - Name of the scraper
 * @param {string} dateFolderName - Date folder name
 * @param {string} runFolderName - Run folder name
 * @param {string} jsonFilename - JSON filename
 * @param {string} pdfFilename - PDF filename
 */
function printSuccessSummary(
  scraperName,
  dateFolderName,
  runFolderName,
  jsonFilename,
  pdfFilename
) {
  printSeparator();
  console.log(`🎉 ${scraperName} scraper completed successfully!`);
  console.log(`📂 Output folder: ${dateFolderName}/${runFolderName}/`);
  console.log(`   📄 ${jsonFilename} (API data)`);
  if (pdfFilename) {
    console.log(`   📑 ${pdfFilename} (Screenshot)`);
  }
  console.log(
    "\n✨ Data matched: Screenshot and API captured from same page load"
  );
}

/**
 * Generate B2 folder path in format: YYYY-MM/YYYY-MM-DD/5mins/{scraperType}/
 * @param {string} dateString - Date string in YYYY-MM-DD format
 * @param {string} scraperType - Type of scraper (e.g., "summary", "member", "betlist")
 * @returns {string} B2 folder path
 */
function generateB2FolderPath(dateString, scraperType) {
  const yearMonth = dateString.substring(0, 7); // YYYY-MM
  const fullDate = dateString; // YYYY-MM-DD
  return `${yearMonth}/${fullDate}/5mins/${scraperType}/`;
}

module.exports = {
  generateTimestamp,
  getTodayDate,
  printSeparator,
  createFolderStructure,
  saveJsonData,
  capturePdfScreenshot,
  printSuccessSummary,
  generateB2FolderPath,
};
