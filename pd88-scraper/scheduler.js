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
  scrapeCreditStatementReport,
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

/**
 * Calculate the next 5-minute mark from current time
 * @returns {string} Next run time in HH:MM format
 */
function getNextRunTime() {
  const now = new Date();
  const minutes = now.getMinutes();
  const hours = now.getHours();

  // Find next 5-minute mark
  const nextMinute = Math.ceil(minutes / 5) * 5;

  let nextHour = hours;
  let adjustedMinute = nextMinute;

  // If next minute is 60, move to next hour
  if (nextMinute === 60) {
    adjustedMinute = 0;
    nextHour = (hours + 1) % 24;
  }

  // Format as HH:MM
  const hourStr = nextHour.toString().padStart(2, "0");
  const minStr = adjustedMinute.toString().padStart(2, "0");

  return `${hourStr}:${minStr}`;
}

logSeparator("🕐 Scheduler Started");
logInfo("📅 Configured schedule:");
logInfo(
  "   - All scrapers run sequentially at 5-minute marks (00, 05, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55)"
);
logInfo("   - Order: Summary → Member → Betlist → Credit Statement");
logInfo(`📝 Log file: ${getLogFilePath()}`);
logInfo(`⏰ Next scheduled run: ${getNextRunTime()}`);
logInfo("\n⌨️  Press Ctrl+C to stop the scheduler");
logSeparator();

// Clean up old logs on startup (keep last 30 days)
cleanupOldLogs(30);

// Run all scrapers sequentially at exact 5-minute intervals (0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55)
cron.schedule("0,5,10,15,20,25,30,35,40,45,50,55 * * * *", async () => {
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
  logInfo("📊 [3/4] Running Betlist Scraper...");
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

  // Wait between scrapers to avoid rate limiting
  logInfo("⏳ Waiting 5 seconds before next scraper...");
  await new Promise((resolve) => setTimeout(resolve, 5000));

  // 4. Run credit statement scraper
  logInfo("📊 [4/4] Running Credit Statement Scraper...");
  const creditStatementTimer = createTimer("Credit Statement Scraper");
  creditStatementTimer.start();

  try {
    const creditStatementResult = await scrapeCreditStatementReport();
    const creditStatementDuration = creditStatementTimer.end();
    logScraperResult(
      "Credit Statement",
      creditStatementResult,
      creditStatementDuration
    );
  } catch (error) {
    creditStatementTimer.end();
    logError("Unexpected error in Credit Statement scraper", error);
  }

  const batchDuration = batchTimer.end();
  logSeparator("📊 Batch Completed Successfully");
  logSuccess(`All scrapers completed`);
  logInfo(
    `Total batch duration: ${require("./src/utils/logger").formatDuration(
      batchDuration
    )}`
  );
  logInfo(`⏰ Next scheduled run: ${getNextRunTime()}`);
  logSeparator();
});
