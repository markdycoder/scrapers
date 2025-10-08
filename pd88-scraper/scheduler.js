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
  scrapeOtherData,
  runAllScrapers,
} = require("./src/index");

console.log("🕐 Scheduler started...");
console.log("📅 Configured schedules:");
console.log("   - Summary Scraper: Every day at 2:00 AM");
console.log("   - Member Scraper: Every day at 3:00 AM");
console.log("   - Other Scraper: Every day at 4:00 AM");
console.log("   - All Scrapers: Every Sunday at 1:00 AM");
console.log("\n⏰ Press Ctrl+C to stop the scheduler\n");

// Run summary scraper every day at 2:00 AM
cron.schedule("0 2 * * *", async () => {
  console.log("\n" + "=".repeat(60));
  console.log("⏰ Scheduled job triggered: Summary Scraper");
  console.log("=".repeat(60));

  try {
    const result = await scrapeSummaryReport();

    if (result.success) {
      console.log("✅ Summary scraper completed successfully!");
      console.log(`📂 Output: ${result.folder}`);
    } else {
      console.error("❌ Summary scraper failed!");
      console.error(`Error: ${result.error}`);
    }
  } catch (error) {
    console.error("❌ Unexpected error:", error.message);
  }
});

// Run member scraper every day at 3:00 AM
cron.schedule("0 3 * * *", async () => {
  console.log("\n" + "=".repeat(60));
  console.log("⏰ Scheduled job triggered: Member Scraper");
  console.log("=".repeat(60));

  try {
    const result = await scrapeMemberReport();

    if (result.success) {
      console.log("✅ Member scraper completed successfully!");
      console.log(`📂 Output: ${result.folder}`);
    } else {
      console.error("❌ Member scraper failed!");
      console.error(`Error: ${result.error}`);
    }
  } catch (error) {
    console.error("❌ Unexpected error:", error.message);
  }
});

// Run other scraper every day at 4:00 AM
cron.schedule("0 4 * * *", async () => {
  console.log("\n" + "=".repeat(60));
  console.log("⏰ Scheduled job triggered: Other Scraper");
  console.log("=".repeat(60));

  try {
    const result = await scrapeOtherData();

    if (result.success) {
      console.log("✅ Other scraper completed successfully!");
      console.log(`📂 Output: ${result.folder}`);
    } else {
      console.error("❌ Other scraper failed!");
      console.error(`Error: ${result.error}`);
    }
  } catch (error) {
    console.error("❌ Unexpected error:", error.message);
  }
});

// Run all scrapers every Sunday at 1:00 AM (weekly batch)
cron.schedule("0 1 * * 0", async () => {
  console.log("\n" + "=".repeat(60));
  console.log("⏰ Scheduled job triggered: All Scrapers (Weekly Batch)");
  console.log("=".repeat(60));

  try {
    const results = await runAllScrapers();

    console.log("\n📊 Weekly batch completed!");
    console.log(`⏱️  Duration: ${results.totalDuration}`);
    console.log(`Summary: ${results.summary.success ? "✅" : "❌"}`);
    console.log(`Member: ${results.member.success ? "✅" : "❌"}`);
    console.log(`Other: ${results.other.success ? "✅" : "❌"}`);
  } catch (error) {
    console.error("❌ Unexpected error in weekly batch:", error.message);
  }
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
