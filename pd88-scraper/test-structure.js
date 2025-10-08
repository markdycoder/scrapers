/**
 * Test script to verify the modular structure works
 */

console.log("🧪 Testing modular scraper structure...\n");

// Test 1: Load config
try {
  const { CONFIG, SUMMARY_ENDPOINTS } = require("./src/config/index.js");
  console.log("✅ Config module loaded");
  console.log(`   - Found ${SUMMARY_ENDPOINTS.length} summary endpoints`);
} catch (error) {
  console.error("❌ Config module failed:", error.message);
  process.exit(1);
}

// Test 2: Load browser utils
try {
  const browserUtils = require("./src/utils/browser.js");
  console.log("✅ Browser utils loaded");
  console.log(`   - Functions: ${Object.keys(browserUtils).join(", ")}`);
} catch (error) {
  console.error("❌ Browser utils failed:", error.message);
  process.exit(1);
}

// Test 3: Load file utils
try {
  const fileUtils = require("./src/utils/file.js");
  console.log("✅ File utils loaded");
  console.log(`   - Functions: ${Object.keys(fileUtils).join(", ")}`);
} catch (error) {
  console.error("❌ File utils failed:", error.message);
  process.exit(1);
}

// Test 4: Load summary scraper
try {
  const summaryScraperModule = require("./src/scrapers/summary-scraper.js");
  console.log("✅ Summary scraper loaded");
  console.log(`   - Exports: ${Object.keys(summaryScraperModule).join(", ")}`);
} catch (error) {
  console.error("❌ Summary scraper failed:", error.message);
  process.exit(1);
}

// Test 5: Load other scraper
try {
  const otherScraperModule = require("./src/scrapers/other-scraper.js");
  console.log("✅ Other scraper loaded");
  console.log(`   - Exports: ${Object.keys(otherScraperModule).join(", ")}`);
} catch (error) {
  console.error("❌ Other scraper failed:", error.message);
  process.exit(1);
}

// Test 6: Load main orchestrator
try {
  const indexModule = require("./src/index.js");
  console.log("✅ Main orchestrator loaded");
  console.log(`   - Exports: ${Object.keys(indexModule).join(", ")}`);
} catch (error) {
  console.error("❌ Main orchestrator failed:", error.message);
  process.exit(1);
}

// Test 7: Verify environment variables
console.log("\n📋 Environment Variables:");
console.log(
  `   - APP_USERNAME: ${process.env.APP_USERNAME ? "✅ Set" : "❌ Missing"}`
);
console.log(
  `   - APP_PASSWORD: ${process.env.APP_PASSWORD ? "✅ Set" : "❌ Missing"}`
);
console.log(`   - API_KEY: ${process.env.API_KEY ? "✅ Set" : "❌ Missing"}`);
console.log(
  `   - LOGIN_URL: ${process.env.LOGIN_URL ? "✅ Set" : "❌ Missing"}`
);
console.log(
  `   - REPORTS_URL: ${process.env.REPORTS_URL ? "✅ Set" : "❌ Missing"}`
);
console.log(
  `   - API_BASE_URL: ${process.env.API_BASE_URL ? "✅ Set" : "❌ Missing"}`
);

console.log("\n🎉 All modules loaded successfully!");
console.log("\n📌 You can now run:");
console.log("   - npm run scrape:summary");
console.log("   - npm run scrape:other");
console.log("   - npm run scrape:all");
console.log("   - node src/index.js summary");
console.log("\n📌 For scheduling:");
console.log("   - npm install node-cron");
console.log("   - node scheduler.js");
