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
 * Calculate the 5-minute interval number of the day (1-288)
 * @param {Date} date - Optional date object, defaults to now
 * @returns {string} Interval number padded to 3 digits (e.g., "001", "002", "288")
 */
function get5MinuteInterval(date = new Date()) {
  const hours = date.getHours();
  const minutes = date.getMinutes();

  // Calculate total minutes from start of day
  const totalMinutes = hours * 60 + minutes;

  // Calculate which 5-minute interval (1-288)
  // 0-4 minutes = interval 1, 5-9 = interval 2, etc.
  const interval = Math.floor(totalMinutes / 5) + 1;

  // Pad to 3 digits
  return interval.toString().padStart(3, "0");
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
 * @param {string} interval - 5-minute interval number (e.g., "001", "288")
 * @returns {Object} Folder paths and names
 */
function createFolderStructure(scraperName, today, runTimestamp, interval) {
  const dateFolderName = `${scraperName}-${today}`;
  const runFolderName = `${scraperName}-${today}-${runTimestamp}_${interval}`;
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
  get5MinuteInterval,
  printSeparator,
  createFolderStructure,
  saveJsonData,
  capturePdfScreenshot,
  printSuccessSummary,
  generateB2FolderPath,
};
