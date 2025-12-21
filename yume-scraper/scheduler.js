import cron from "node-cron";
import { spawn } from "child_process";
import { format } from "date-fns";

/**
 * Parse command-line arguments
 */
function parseArguments() {
  const args = process.argv.slice(2);
  const scheduleArg = args
    .find((arg) => arg.startsWith("--schedule="))
    ?.split("=")[1]
    ?.replace(/^["']|["']$/g, ""); // Remove surrounding quotes

  return {
    schedule: scheduleArg || "0 * * * *", // Default: every hour
  };
}

/**
 * Get interval folder name from cron schedule
 */
function getIntervalFolder(cronSchedule) {
  const intervals = {
    "* * * * *": "1m",
    "*/5 * * * *": "5m",
    "*/10 * * * *": "10m",
    "*/15 * * * *": "15m",
    "*/30 * * * *": "30m",
    "0 * * * *": "1hr",
    "0 */2 * * *": "2hr",
    "0 */3 * * *": "3hr",
    "0 */6 * * *": "6hr",
    "0 */12 * * *": "12hr",
    "0 0 * * *": "daily",
    "0 12 * * *": "daily",
  };

  return intervals[cronSchedule] || "custom";
}

/**
 * Get human-readable description of cron schedule
 */
function getScheduleDescription(cronSchedule) {
  const descriptions = {
    "* * * * *": "Every minute",
    "*/5 * * * *": "Every 5 minutes",
    "*/10 * * * *": "Every 10 minutes",
    "*/15 * * * *": "Every 15 minutes",
    "*/30 * * * *": "Every 30 minutes",
    "0 * * * *": "Every hour",
    "0 */2 * * *": "Every 2 hours",
    "0 */3 * * *": "Every 3 hours",
    "0 */6 * * *": "Every 6 hours",
    "0 */12 * * *": "Every 12 hours",
    "0 0 * * *": "Daily at midnight",
    "0 12 * * *": "Daily at noon",
  };

  return descriptions[cronSchedule] || cronSchedule;
}

/**
 * Log message with timestamp
 */
function log(message) {
  const timestamp = format(new Date(), "yyyy-MM-dd HH:mm:ss");
  console.log(`[${timestamp}] ${message}`);
}

/**
 * Run the scraper
 */
async function runScraper(interval, cronSchedule) {
  const startTime = new Date();
  log("🚀 Starting scheduled scraper run...");

  return new Promise((resolve, reject) => {
    const child = spawn("node", ["scraper.js", `--interval=${interval}`], {
      cwd: process.cwd(),
      stdio: "inherit", // Stream output directly to parent process
    });

    child.on("close", (code) => {
      const duration = ((new Date() - startTime) / 1000).toFixed(2);

      if (code === 0) {
        log(`✅ Scraper completed in ${duration}s`);

        // Calculate next run time based on cron schedule
        const delayMs = calculateNextRunDelay(cronSchedule);
        const delaySeconds = Math.floor(delayMs / 1000);
        const nextRun = new Date(Date.now() + delayMs);
        log(
          `⏰ Next scheduled run: ${format(
            nextRun,
            "HH:mm:ss"
          )} (in ${delaySeconds}s)`
        );
        resolve();
      } else {
        log(`❌ Scraper failed after ${duration}s with exit code ${code}`);

        // Calculate next run time based on cron schedule
        const delayMs = calculateNextRunDelay(cronSchedule);
        const delaySeconds = Math.floor(delayMs / 1000);
        const nextRun = new Date(Date.now() + delayMs);
        log(
          `⏰ Next scheduled run: ${format(
            nextRun,
            "HH:mm:ss"
          )} (in ${delaySeconds}s)`
        );
        reject(new Error(`Process exited with code ${code}`));
      }
    });

    child.on("error", (error) => {
      const duration = ((new Date() - startTime) / 1000).toFixed(2);
      log(`❌ Scraper failed after ${duration}s: ${error.message}`);
      console.error(error);

      // Calculate next run time based on cron schedule
      const delayMs = calculateNextRunDelay(cronSchedule);
      const delaySeconds = Math.floor(delayMs / 1000);
      const nextRun = new Date(Date.now() + delayMs);
      log(
        `⏰ Next scheduled run: ${format(
          nextRun,
          "HH:mm:ss"
        )} (in ${delaySeconds}s)`
      );
      reject(error);
    });
  });
}

/**
 * Calculate milliseconds until next aligned cron interval
 */
function calculateNextRunDelay(cronSchedule) {
  const now = new Date();
  const currentMinute = now.getMinutes();
  const currentSecond = now.getSeconds();

  // Parse cron schedule to determine interval
  const parts = cronSchedule.split(" ");
  const minutePart = parts[0];

  let nextMinute;

  if (minutePart === "*") {
    // Every minute - next minute mark
    nextMinute = (currentMinute + 1) % 60;
  } else if (minutePart.startsWith("*/")) {
    // Every N minutes - find next aligned minute
    const interval = parseInt(minutePart.substring(2));
    const minutesSinceHour = currentMinute % interval;
    const minutesToNext =
      minutesSinceHour === 0 && currentSecond === 0
        ? interval // Next interval, not current
        : interval - minutesSinceHour;
    nextMinute = (currentMinute + minutesToNext) % 60;
  } else if (minutePart === "0") {
    // Top of hour - next hour
    nextMinute = 0;
  } else {
    // Specific minute
    nextMinute = parseInt(minutePart);
  }

  // Calculate delay
  let delayMinutes = nextMinute - currentMinute;
  if (delayMinutes <= 0) {
    delayMinutes += 60;
  }

  const delaySeconds = delayMinutes * 60 - currentSecond;
  return delaySeconds * 1000;
}

/**
 * Start the cron scheduler
 */
function startScheduler(cronSchedule) {
  // Validate cron expression
  if (!cron.validate(cronSchedule)) {
    log(`❌ Invalid cron schedule: "${cronSchedule}"`);
    log("📖 Examples:");
    log("   * * * * *        - Every minute");
    log("   */5 * * * *      - Every 5 minutes");
    log("   */15 * * * *     - Every 15 minutes");
    log("   0 * * * *        - Every hour");
    log("   0 */2 * * *      - Every 2 hours");
    process.exit(1);
  }

  const interval = getIntervalFolder(cronSchedule);

  log("⏰ Starting cron scheduler...");
  log(`📅 Schedule: ${getScheduleDescription(cronSchedule)} (${cronSchedule})`);
  log(`📂 Interval folder: ${interval}`);

  // Calculate delay to next aligned interval
  const delayMs = calculateNextRunDelay(cronSchedule);
  const delaySeconds = Math.floor(delayMs / 1000);
  const nextRun = new Date(Date.now() + delayMs);

  log(
    `🕐 Next run at ${format(nextRun, "HH:mm:ss")} (in ${delaySeconds} seconds)`
  );
  log("Press Ctrl+C to stop the scheduler");
  log("=====================================");

  // Wait until the next aligned interval, then start cron
  setTimeout(() => {
    log(`🚀 Starting scheduled runs at ${format(new Date(), "HH:mm:ss")}`);

    // Run immediately at the aligned time
    runScraper(interval, cronSchedule);

    // Then schedule subsequent runs
    const task = cron.schedule(cronSchedule, async () => {
      await runScraper(interval, cronSchedule);
    });
  }, delayMs);
}

// Parse arguments and start the scheduler
const { schedule } = parseArguments();
startScheduler(schedule);

// Handle graceful shutdown
process.on("SIGINT", () => {
  log("\n⚠️  Received SIGINT, shutting down scheduler...");
  process.exit(0);
});

process.on("SIGTERM", () => {
  log("\n⚠️  Received SIGTERM, shutting down scheduler...");
  process.exit(0);
});

// Handle unhandled errors to prevent crashes
process.on("uncaughtException", (error) => {
  log(`\n❌ Uncaught Exception: ${error.message}`);
  console.error(error.stack);
  log("⚠️  Scheduler will continue running...");
});

process.on("unhandledRejection", (reason, promise) => {
  log(`\n❌ Unhandled Promise Rejection: ${reason}`);
  console.error("Promise:", promise);
  log("⚠️  Scheduler will continue running...");
});
