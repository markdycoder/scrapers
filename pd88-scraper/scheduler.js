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
  runAllScrapersParallel,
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
  formatDuration,
} = require("./src/utils/logger");

/**
 * Calculate the next 1-minute mark from current time
 * @returns {string} Next run time in HH:MM format
 */
function getNextRunTime() {
  const now = new Date();
  const minutes = now.getMinutes();
  const hours = now.getHours();

  // Find next 1-minute mark
  const nextMinute = minutes + 1;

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
logInfo("   - All scrapers run in PARALLEL every 1 minute");
logInfo("   - Using single browser with multiple tabs for better performance");
logInfo("   - Average execution time: 25-30 seconds");
logInfo(`📝 Log file: ${getLogFilePath()}`);
logInfo(`⏰ Next scheduled run: ${getNextRunTime()}`);
logInfo("\n⌨️  Press Ctrl+C to stop the scheduler");
logSeparator();

// Clean up old logs on startup (keep last 30 days)
cleanupOldLogs(30);

// Run all scrapers in parallel every 1 minute
cron.schedule("* * * * *", async () => {
  logSeparator("⏰ Scheduled Job Triggered: All Scrapers (Parallel)");

  const batchTimer = createTimer("Complete Parallel Batch");
  batchTimer.start();

  try {
    // Run all scrapers in parallel
    const results = await runAllScrapersParallel();

    const batchDuration = batchTimer.end();
    logSeparator("📊 Parallel Batch Completed Successfully");
    logSuccess("All scrapers completed");
    logInfo(`Total batch duration: ${formatDuration(batchDuration)}`);
    logInfo(`⏰ Next scheduled run: ${getNextRunTime()}`);
    logSeparator();
  } catch (error) {
    batchTimer.end();
    logError("Parallel batch execution failed", error);
    logInfo(`⏰ Next scheduled run: ${getNextRunTime()}`);
    logSeparator();
  }
});
