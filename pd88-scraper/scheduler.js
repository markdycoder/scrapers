/**
 * Example Cron Job Setup using node-cron
 *
 * Installation:
 *   npm install node-cron
 *
 * Usage:
 *   node scheduler.js
 *
 * This will keep the process running and execute scrapers at scheduled times.
 */

const cron = require("node-cron");
const {
  scrapeSummaryReport,
  scrapeMemberReport,
  scrapeBetlistReport,
} = require("./src/index");

console.log("🕐 Scheduler started...");
console.log("📅 Configured schedule:");
console.log("   - All scrapers run sequentially every 5 minutes");
console.log("   - Order: Summary → Member → Betlist");
console.log("\n⏰ Press Ctrl+C to stop the scheduler\n");

// Run all scrapers sequentially every 5 minutes
cron.schedule("*/5 * * * *", async () => {
  console.log("\n" + "=".repeat(60));
  console.log("⏰ Scheduled job triggered: Running all scrapers sequentially");
  console.log("=".repeat(60));

  const startTime = Date.now();

  // 1. Run summary scraper
  console.log("\n📊 [1/3] Running Summary Scraper...");
  try {
    const summaryResult = await scrapeSummaryReport();
    if (summaryResult.success) {
      console.log("✅ Summary scraper completed successfully!");
      console.log(`📂 Output: ${summaryResult.folder}`);
    } else {
      console.error("❌ Summary scraper failed!");
      console.error(`Error: ${summaryResult.error}`);
    }
  } catch (error) {
    console.error("❌ Unexpected error in Summary scraper:", error.message);
  }

  // Wait between scrapers to avoid rate limiting
  console.log("\n⏳ Waiting 5 seconds before next scraper...");
  await new Promise((resolve) => setTimeout(resolve, 5000));

  // 2. Run member scraper
  console.log("\n📊 [2/3] Running Member Scraper...");
  try {
    const memberResult = await scrapeMemberReport();
    if (memberResult.success) {
      console.log("✅ Member scraper completed successfully!");
      console.log(`📂 Output: ${memberResult.folder}`);
    } else {
      console.error("❌ Member scraper failed!");
      console.error(`Error: ${memberResult.error}`);
    }
  } catch (error) {
    console.error("❌ Unexpected error in Member scraper:", error.message);
  }

  // Wait between scrapers to avoid rate limiting
  console.log("\n⏳ Waiting 5 seconds before next scraper...");
  await new Promise((resolve) => setTimeout(resolve, 5000));

  // 3. Run betlist scraper
  console.log("\n📊 [3/3] Running Betlist Scraper...");
  try {
    const betlistResult = await scrapeBetlistReport();
    if (betlistResult.success) {
      console.log("✅ Betlist scraper completed successfully!");
      console.log(`📂 Output: ${betlistResult.folder}`);
    } else {
      console.error("❌ Betlist scraper failed!");
      console.error(`Error: ${betlistResult.error}`);
    }
  } catch (error) {
    console.error("❌ Unexpected error in Betlist scraper:", error.message);
  }

  const endTime = Date.now();
  const totalDuration = ((endTime - startTime) / 1000).toFixed(2);

  console.log("\n" + "=".repeat(60));
  console.log("📊 All scrapers completed!");
  console.log(`⏱️  Total duration: ${totalDuration}s`);
  console.log("=".repeat(60) + "\n");
});

/**
 * Cron Schedule Format:
 *
 * ┌────────────── second (optional, 0-59)
 * │ ┌──────────── minute (0-59)
 * │ │ ┌────────── hour (0-23)
 * │ │ │ ┌──────── day of month (1-31)
 * │ │ │ │ ┌────── month (1-12)
 * │ │ │ │ │ ┌──── day of week (0-7, 0 or 7 = Sunday)
 * │ │ │ │ │ │
 * * * * * * *
 *
 * Examples:
 * - 0 2 * * *        Every day at 2:00 AM
 * - 30 14 * * 1      Every Monday at 2:30 PM
 * - 0 0 1 * *        First day of every month at midnight
 * - 0 (star-slash)6 * * *      Every 6 hours
 * - 0 9-17 * * 1-5   Every hour from 9 AM to 5 PM, Monday to Friday
 */

// Optional: Run a test scraper on startup (comment out if not needed)
// (async () => {
//   console.log('\n🧪 Running test scraper on startup...\n');
//   const result = await scrapeSummaryReport();
//   console.log('\n✅ Test scraper completed:', result.success ? 'Success' : 'Failed');
// })();
