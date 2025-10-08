/**
 * Visual test - Run member scraper with visible browser
 * This allows you to see the dates being set and search button being clicked
 */

require("dotenv").config();
const { scrapeMemberReport } = require("./src/scrapers/member-scraper");

// Override the browser launch to be visible
const originalLaunchBrowser = require("./src/utils/browser").launchBrowser;
const { chromium } = require("playwright");

// Monkey patch to make browser visible for this test
require("./src/utils/browser").launchBrowser = async function () {
  console.log("🔍 Launching VISIBLE browser for visual verification...");
  return await chromium.launch({
    headless: false,
    slowMo: 1000, // Slow down actions so you can see them
  });
};

async function runVisualTest() {
  console.log("👁️  VISUAL TEST MODE");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("Watch the browser window to verify:");
  console.log("  1. ✅ Date inputs are being set");
  console.log("  2. ✅ Search button is clicked");
  console.log("  3. ✅ Table data refreshes");
  console.log("  4. ✅ Screenshot captures refreshed data");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  const result = await scrapeMemberReport();

  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("✅ Test completed!");
  console.log(`📁 Output folder: ${result.folder}`);
  console.log(`📄 JSON file: ${result.files?.json}`);
  console.log(`📸 PDF file: ${result.files?.pdf}`);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  console.log("💡 Next steps:");
  console.log("  1. Open the JSON file and note the data");
  console.log("  2. Open the PDF file and verify it matches");
  console.log("  3. Check that both use the same date range\n");
}

runVisualTest();
