const fs = require("fs");
const path = require("path");
const { CONFIG } = require("../config");

/**
 * Get current date/time in Philippine timezone (Asia/Manila, UTC+8)
 * @returns {Date} Date object adjusted to Philippine time
 */
function getPhilippineTime() {
  // Get current UTC time
  const now = new Date();

  // Convert to Philippine time (UTC+8)
  const phTime = new Date(
    now.toLocaleString("en-US", { timeZone: "Asia/Manila" })
  );

  return phTime;
}

/**
 * Generate timestamp for file naming in Philippine time
 * @returns {string} Timestamp in ISO format with special chars replaced
 */
function generateTimestamp() {
  const phTime = getPhilippineTime();

  // Format as YYYY-MM-DDTHH-mm-ss-sssZ
  const year = phTime.getFullYear();
  const month = String(phTime.getMonth() + 1).padStart(2, "0");
  const day = String(phTime.getDate()).padStart(2, "0");
  const hours = String(phTime.getHours()).padStart(2, "0");
  const minutes = String(phTime.getMinutes()).padStart(2, "0");
  const seconds = String(phTime.getSeconds()).padStart(2, "0");
  const milliseconds = String(phTime.getMilliseconds()).padStart(3, "0");

  return `${year}-${month}-${day}T${hours}-${minutes}-${seconds}-${milliseconds}Z`;
}

/**
 * Get today's date in YYYY-MM-DD format (Philippine time)
 * @returns {string} Today's date in Philippine timezone
 */
function getTodayDate() {
  const phTime = getPhilippineTime();

  const year = phTime.getFullYear();
  const month = String(phTime.getMonth() + 1).padStart(2, "0");
  const day = String(phTime.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/**
 * Calculate the 1-minute interval number of the day (0-1439) in Philippine time
 * @param {Date} date - Optional date object, defaults to now (will be converted to Philippine time)
 * @returns {string} Interval number padded to 4 digits (e.g., "0000", "0001", "1439")
 */
function getMinuteInterval(date) {
  // If no date provided, use Philippine time
  const phTime = date
    ? new Date(date.toLocaleString("en-US", { timeZone: "Asia/Manila" }))
    : getPhilippineTime();

  const hours = phTime.getHours();
  const minutes = phTime.getMinutes();

  // Calculate total minutes from start of day
  const totalMinutes = hours * 60 + minutes;

  // Interval number is simply the total minutes (0-1439)
  // 00:00 = 0, 00:01 = 1, ..., 23:59 = 1439
  const interval = totalMinutes;

  // Pad to 4 digits for consistency
  return interval.toString().padStart(4, "0");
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
 * @param {string} interval - 1-minute interval number (e.g., "0000", "0001", "1439")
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
 * Save page as HTML file preserving exact visual appearance
 * @param {Page} page - Playwright page instance
 * @param {string} runFolderPath - Path to run folder
 * @param {string} filename - Filename for the HTML
 * @returns {Promise<string>} HTML filename
 */
async function savePageAsHtml(page, runFolderPath, filename) {
  printSeparator();
  console.log("💾 Saving complete page as HTML...");

  const htmlPath = path.join(runFolderPath, filename);

  // Wait for EasyUI data grids to fully populate with data
  console.log("   ⏳ Waiting for data to load...");

  try {
    // Wait for data cells with actual content
    await page.waitForFunction(
      () => {
        const cells = document.querySelectorAll(
          "div.datagrid-cell:not(.datagrid-cell-rownumber)"
        );
        for (let cell of cells) {
          const text = cell.textContent?.trim();
          if (text && text.length > 0 && text !== "&nbsp;") {
            return true;
          }
        }
        return false;
      },
      { timeout: 15000 }
    );
    console.log("   ✅ Data loaded");
    await page.waitForTimeout(3000);
  } catch (e) {
    console.log("   ⚠️  Timeout waiting for data");
    await page.waitForTimeout(5000);
  }

  // Get the complete page HTML and remove scripts to prevent re-initialization
  const htmlContent = await page.evaluate(() => {
    const clone = document.documentElement.cloneNode(true);

    // Remove all script tags to prevent EasyUI from re-initializing
    const scripts = clone.querySelectorAll("script");
    scripts.forEach((script) => script.remove());

    // Remove class attributes that trigger EasyUI initialization
    const easyuiElements = clone.querySelectorAll('[class*="easyui-"]');
    easyuiElements.forEach((el) => {
      const classes = el.className
        .split(" ")
        .filter((c) => !c.startsWith("easyui-"));
      el.className = classes.join(" ");
    });

    // Add inline CSS to ensure visibility
    const style = clone.ownerDocument.createElement("style");
    style.textContent = `
      /* Ensure all content is visible */
      .datagrid-cell { display: block !important; visibility: visible !important; }
      .datagrid-row { display: table-row !important; visibility: visible !important; }
      .datagrid-body { display: block !important; visibility: visible !important; }
      .tabs-panels { display: block !important; }
      .panel { display: block !important; }
      /* Hide duplicate/hidden panels */
      .panel[style*="display: none"] { display: none !important; }
    `;
    clone.querySelector("head")?.appendChild(style);

    const doctype = "<!DOCTYPE html>\n";
    return doctype + clone.outerHTML;
  });

  // Save to file
  fs.writeFileSync(htmlPath, htmlContent, "utf8");

  console.log(`✅ HTML saved: ${filename}`);
  console.log(`   📄 Complete page snapshot saved`);

  return filename;
}

/**
 * Print success summary
 * @param {string} scraperName - Name of the scraper
 * @param {string} dateFolderName - Date folder name
 * @param {string} runFolderName - Run folder name
 * @param {string} jsonFilename - JSON filename
 * @param {string} htmlOrPdfFilename - HTML or PDF filename
 */
function printSuccessSummary(
  scraperName,
  dateFolderName,
  runFolderName,
  jsonFilename,
  htmlOrPdfFilename
) {
  printSeparator();
  console.log(`🎉 ${scraperName} scraper completed successfully!`);
  console.log(`📂 Output folder: ${dateFolderName}/${runFolderName}/`);
  console.log(`   📄 ${jsonFilename} (API data)`);
  if (htmlOrPdfFilename) {
    const fileType = htmlOrPdfFilename.endsWith(".html")
      ? "HTML Page"
      : "Screenshot";
    console.log(`   📑 ${htmlOrPdfFilename} (${fileType})`);
  }
  console.log(
    "\n✨ Data matched: Page snapshot and API captured from same page load"
  );
}

/**
 * Generate B2 folder path in format: YYYY/MM/DD/1m/{scraperType}/
 * @param {string} dateString - Date string in YYYY-MM-DD format
 * @param {string} scraperType - Type of scraper (e.g., "summary", "member", "betlist")
 * @returns {string} B2 folder path
 */
function generateB2FolderPath(dateString, scraperType) {
  const [year, month, day] = dateString.split("-");
  return `${year}/${month}/${day}/1m/${scraperType}/`;
}

module.exports = {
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
};
