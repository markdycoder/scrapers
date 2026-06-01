const { scrapeSummaryReport } = require("./scrapers/summary-scraper");
const { scrapeMemberReport } = require("./scrapers/member-scraper");
const { scrapeBetlistReport } = require("./scrapers/betlist-scraper");
const {
  scrapeCreditStatementReport,
} = require("./scrapers/credit-statement-scraper");
const { scrapeOtherData } = require("./scrapers/other-scraper");
const { runScrapersInParallel } = require("./utils/parallel-scraper");

/**
 * Run a specific scraper by name
 * @param {string} scraperName - Name of the scraper to run ("summary", "member", or "other")
 * @returns {Promise<Object>} Scraper result
 */
async function runScraper(scraperName) {
  console.log(`\n${"=".repeat(60)}`);
  console.log(`🚀 Starting ${scraperName.toUpperCase()} scraper...`);
  console.log(`${"=".repeat(60)}\n`);

  let result;

  switch (scraperName.toLowerCase()) {
    case "summary":
      result = await scrapeSummaryReport();
      break;

    case "member":
      result = await scrapeMemberReport();
      break;

    case "betlist":
      result = await scrapeBetlistReport();
      break;

    case "credit-statement":
      result = await scrapeCreditStatementReport();
      break;

    // case "other":
    //   result = await scrapeOtherData();
    //   break;

    default:
      console.error(`❌ Unknown scraper: ${scraperName}`);
      return { success: false, error: `Unknown scraper: ${scraperName}` };
  }

  console.log(`\n${"=".repeat(60)}`);
  if (result.success) {
    console.log(
      `✅ ${scraperName.toUpperCase()} scraper completed successfully!`
    );
  } else {
    console.log(`❌ ${scraperName.toUpperCase()} scraper failed!`);
  }
  console.log(`${"=".repeat(60)}\n`);

  return result;
}

/**
 * Run all scrapers in parallel using multiple tabs in a single browser
 * @param {Browser} existingBrowser - Optional existing browser instance
 * @param {BrowserContext} existingContext - Optional existing browser context
 * @returns {Promise<Object>} Results from all scrapers (includes browser and context for reuse)
 */
async function runAllScrapersParallel(
  existingBrowser = null,
  existingContext = null
) {
  console.log("\n" + "=".repeat(60));
  console.log("🚀 Starting ALL scrapers in PARALLEL...");
  if (existingBrowser) {
    console.log("♻️  Reusing existing browser session");
  } else {
    console.log("💡 Creating new browser with session persistence");
  }
  console.log("=".repeat(60) + "\n");

  // Define scraper configurations
  const scraperConfigs = [
    { name: "Summary", scraperFunction: scrapeSummaryReport },
    { name: "Member", scraperFunction: scrapeMemberReport },
    // { name: "Betlist", scraperFunction: scrapeBetlistReport }, // Temporarily disabled
    {
      name: "Credit Statement",
      scraperFunction: scrapeCreditStatementReport,
    },
  ];

  // Run all scrapers in parallel, passing existing browser/context if available
  const results = await runScrapersInParallel(
    scraperConfigs,
    existingBrowser,
    existingContext
  );

  return results;
}

/**
 * Run all scrapers sequentially
 * @returns {Promise<Object>} Results from all scrapers
 */
async function runAllScrapers() {
  console.log("\n" + "=".repeat(60));
  console.log("🚀 Starting ALL scrapers...");
  console.log("=".repeat(60) + "\n");

  const results = {
    summary: null,
    member: null,
    betlist: null,
    creditStatement: null,
    other: null,
    startTime: new Date().toISOString(),
    endTime: null,
    totalDuration: null,
  };

  const startTime = Date.now();

  // Run summary scraper
  console.log("\n📊 [1/5] Running Summary Scraper...");
  results.summary = await scrapeSummaryReport();

  // Wait a bit between scrapers to avoid rate limiting
  console.log("\n⏳ Waiting 5 seconds before next scraper...");
  await new Promise((resolve) => setTimeout(resolve, 5000));

  // Run member scraper
  console.log("\n📊 [2/5] Running Member Scraper...");
  results.member = await scrapeMemberReport();

  // Wait a bit between scrapers to avoid rate limiting
  console.log("\n⏳ Waiting 5 seconds before next scraper...");
  await new Promise((resolve) => setTimeout(resolve, 5000));

  // Run betlist scraper
  console.log("\n📊 [3/5] Running Betlist Scraper...");
  results.betlist = await scrapeBetlistReport();

  // Wait a bit between scrapers to avoid rate limiting
  console.log("\n⏳ Waiting 5 seconds before next scraper...");
  await new Promise((resolve) => setTimeout(resolve, 5000));

  // Run credit statement scraper
  console.log("\n📊 [4/5] Running Credit Statement Scraper...");
  results.creditStatement = await scrapeCreditStatementReport();

  // Wait a bit between scrapers to avoid rate limiting
  console.log("\n⏳ Waiting 5 seconds before next scraper...");
  await new Promise((resolve) => setTimeout(resolve, 5000));

  // Run other scraper
  console.log("\n📊 [5/5] Running Other Scraper...");
  results.other = await scrapeOtherData();

  const endTime = Date.now();
  results.endTime = new Date().toISOString();
  results.totalDuration = `${((endTime - startTime) / 1000).toFixed(2)}s`;

  // Print overall summary
  console.log("\n" + "=".repeat(60));
  console.log("📊 ALL SCRAPERS COMPLETED");
  console.log("=".repeat(60));
  console.log(`⏱️  Total duration: ${results.totalDuration}`);
  console.log("\nResults:");
  console.log(
    `  Summary Scraper:          ${
      results.summary.success ? "✅ Success" : "❌ Failed"
    }`
  );
  console.log(
    `  Member Scraper:           ${
      results.member.success ? "✅ Success" : "❌ Failed"
    }`
  );
  console.log(
    `  Betlist Scraper:          ${
      results.betlist.success ? "✅ Success" : "❌ Failed"
    }`
  );
  console.log(
    `  Credit Statement Scraper: ${
      results.creditStatement.success ? "✅ Success" : "❌ Failed"
    }`
  );
  console.log(
    `  Other Scraper:            ${
      results.other.success ? "✅ Success" : "❌ Failed"
    }`
  );
  console.log("=".repeat(60) + "\n");

  return results;
}

/**
 * CLI entry point - runs when file is executed directly
 */
async function main() {
  const args = process.argv.slice(2);
  const scraperName = args[0];
  const mode = args[1]; // optional: "parallel" or "sequential"

  if (!scraperName) {
    console.log("Usage:");
    console.log(
      "  node src/index.js summary           - Run summary scraper only"
    );
    console.log(
      "  node src/index.js member            - Run member scraper only"
    );
    console.log(
      "  node src/index.js betlist           - Run betlist scraper only"
    );
    console.log(
      "  node src/index.js credit-statement  - Run credit statement scraper only"
    );
    console.log(
      "  node src/index.js other             - Run other scraper only"
    );
    console.log(
      "  node src/index.js all               - Run all scrapers sequentially"
    );
    console.log(
      "  node src/index.js all parallel      - Run all scrapers in parallel (faster!)"
    );
    process.exit(1);
  }

  if (scraperName.toLowerCase() === "all") {
    if (mode && mode.toLowerCase() === "parallel") {
      await runAllScrapersParallel();
    } else {
      await runAllScrapers();
    }
  } else {
    await runScraper(scraperName);
  }
}

// Execute main function if run directly
if (require.main === module) {
  main();
}

// Export functions for use in cron jobs or other modules
module.exports = {
  runScraper,
  runAllScrapers,
  runAllScrapersParallel,
  scrapeSummaryReport,
  scrapeMemberReport,
  scrapeBetlistReport,
  scrapeCreditStatementReport,
  scrapeOtherData,
};
