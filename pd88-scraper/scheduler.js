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
const {
  logInfo,
  logSuccess,
  logError,
  logSeparator,
  createTimer,
  logScraperResult,
  getLogFilePath,
  cleanupOldLogs,
} = require("./src/utils/logger");

logSeparator("🕐 Scheduler Started");
logInfo("📅 Configured schedule:");
logInfo("   - All scrapers run sequentially every 5 minutes");
logInfo("   - Order: Summary → Member → Betlist");
logInfo(`📝 Log file: ${getLogFilePath()}`);
logInfo("\n⏰ Press Ctrl+C to stop the scheduler");
logSeparator();

// Clean up old logs on startup (keep last 30 days)
cleanupOldLogs(30);

// Run all scrapers sequentially every 5 minutes
cron.schedule("*/5 * * * *", async () => {
  logSeparator("⏰ Scheduled Job Triggered: All Scrapers");

  const batchTimer = createTimer("Complete Batch");
  batchTimer.start();

  // 1. Run summary scraper
  logInfo("📊 [1/3] Running Summary Scraper...");
  const summaryTimer = createTimer("Summary Scraper");
  summaryTimer.start();

  try {
    const summaryResult = await scrapeSummaryReport();
    const summaryDuration = summaryTimer.end();
    logScraperResult("Summary", summaryResult, summaryDuration);
  } catch (error) {
    summaryTimer.end();
    logError("Unexpected error in Summary scraper", error);
  }

  // Wait between scrapers to avoid rate limiting
  logInfo("⏳ Waiting 5 seconds before next scraper...");
  await new Promise((resolve) => setTimeout(resolve, 5000));

  // 2. Run member scraper
  logInfo("📊 [2/3] Running Member Scraper...");
  const memberTimer = createTimer("Member Scraper");
  memberTimer.start();

  try {
    const memberResult = await scrapeMemberReport();
    const memberDuration = memberTimer.end();
    logScraperResult("Member", memberResult, memberDuration);
  } catch (error) {
    memberTimer.end();
    logError("Unexpected error in Member scraper", error);
  }

  // Wait between scrapers to avoid rate limiting
  logInfo("⏳ Waiting 5 seconds before next scraper...");
  await new Promise((resolve) => setTimeout(resolve, 5000));

  // 3. Run betlist scraper
  logInfo("📊 [3/3] Running Betlist Scraper...");
  const betlistTimer = createTimer("Betlist Scraper");
  betlistTimer.start();

  try {
    const betlistResult = await scrapeBetlistReport();
    const betlistDuration = betlistTimer.end();
    logScraperResult("Betlist", betlistResult, betlistDuration);
  } catch (error) {
    betlistTimer.end();
    logError("Unexpected error in Betlist scraper", error);
  }

  const batchDuration = batchTimer.end();
  logSeparator("📊 Batch Completed Successfully");
  logSuccess(`All scrapers completed`);
  logInfo(
    `Total batch duration: ${require("./src/utils/logger").formatDuration(
      batchDuration
    )}`
  );
  logSeparator();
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
