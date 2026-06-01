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
const { clearSession } = require("./src/utils/session-manager");

// Global variables to keep browser and context alive between runs
let persistentBrowser = null;
let persistentContext = null;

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
logInfo("   - Using persistent browser with session cookies");
logInfo("   - Login only once, reuse session across runs");
logInfo("   - Average execution time: 10-15 seconds (without login)");
logInfo(`📝 Log file: ${getLogFilePath()}`);
logInfo(`⏰ Next scheduled run: ${getNextRunTime()}`);
logInfo("\n⌨️  Press Ctrl+C to stop the scheduler");
logSeparator();

// Clean up old logs on startup (keep last 30 days)
cleanupOldLogs(30);

// Graceful shutdown handler
process.on("SIGINT", async () => {
  logSeparator("🛑 Shutdown Signal Received");
  logInfo("Cleaning up before exit...");

  if (persistentBrowser) {
    try {
      logInfo("🔒 Closing persistent browser...");
      await persistentBrowser.close();
      logSuccess("Browser closed successfully");
    } catch (error) {
      logError("Failed to close browser", error);
    }
  }

  logInfo("👋 Goodbye!");
  process.exit(0);
});

// Run all scrapers in parallel every 1 minute
cron.schedule("* * * * *", async () => {
  logSeparator("⏰ Scheduled Job Triggered: All Scrapers (Parallel)");

  const batchTimer = createTimer("Complete Parallel Batch");
  batchTimer.start();

  try {
    // Run all scrapers in parallel, passing persistent browser and context
    const results = await runAllScrapersParallel(
      persistentBrowser,
      persistentContext
    );

    // Update persistent references for next run
    // If results return null browser/context (session expired), they will be null
    // and next run will create fresh browser
    persistentBrowser = results.browser;
    persistentContext = results.context;

    const batchDuration = batchTimer.end();
    logSeparator("📊 Parallel Batch Completed Successfully");
    logSuccess("✅ All scrapers completed");
    logInfo(`Total batch duration: ${formatDuration(batchDuration)}`);
    logInfo(`⏰ Next scheduled run: ${getNextRunTime()}`);
    logSeparator();
  } catch (error) {
    batchTimer.end();
    logError("Parallel batch execution failed", error);

    // Check if error is browser/context closure or session-related
    const isBrowserError =
      error.message &&
      (error.message.includes("browser has been closed") ||
        error.message.includes("context has been closed") ||
        error.message.includes(
          "Target page, context or browser has been closed"
        ) ||
        error.message.includes("Browser disconnected"));

    const isSessionError =
      error.message &&
      (error.message.includes("SESSION_EXPIRED") ||
        error.message.includes("button not found") ||
        error.message.includes("redirected to login"));

    if (isBrowserError || isSessionError) {
      logInfo("🔄 Browser/Session error detected - clearing saved session...");
      clearSession();
    }

    // Close browser completely to force fresh start
    if (persistentBrowser) {
      try {
        if (persistentBrowser.isConnected()) {
          logInfo("🔒 Closing browser...");
          await persistentBrowser.close();
          logSuccess("✅ Browser closed successfully");
        } else {
          logInfo("ℹ️  Browser already disconnected");
        }
      } catch (closeError) {
        logError("⚠️  Error closing browser (ignoring)", closeError);
      }
    }
    persistentBrowser = null;
    persistentContext = null;

    logInfo("🔄 Browser and session reset");
    logInfo("⏭️  Next run will perform fresh login");
    logInfo(`⏰ Next scheduled run: ${getNextRunTime()}`);
    logSeparator();
  }
});
