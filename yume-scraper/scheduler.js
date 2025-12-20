import cron from "node-cron";
import { exec } from "child_process";
import { promisify } from "util";
import { format } from "date-fns";

const execAsync = promisify(exec);

/**
 * Parse command-line arguments
 */
function parseArguments() {
  const args = process.argv.slice(2);
  const scheduleArg = args
    .find((arg) => arg.startsWith("--schedule="))
    ?.split("=")[1];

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
async function runScraper(interval) {
  const startTime = new Date();
  log("🚀 Starting scheduled scraper run...");

  try {
    const { stdout, stderr } = await execAsync(
      `node scraper.js --interval=${interval}`,
      {
        cwd: process.cwd(),
        timeout: 300000, // 5 minute timeout
      }
    );

    if (stdout) {
      console.log(stdout);
    }

    if (stderr) {
      console.error("STDERR:", stderr);
    }

    const duration = ((new Date() - startTime) / 1000).toFixed(2);
    log(`✅ Scraper completed in ${duration}s`);

    // Calculate next run time
    const now = new Date();
    const secondsUntilNextMinute = 60 - now.getSeconds();
    const nextRun = new Date(now.getTime() + secondsUntilNextMinute * 1000);
    log(
      `⏰ Next scheduled run: ${format(
        nextRun,
        "HH:mm:ss"
      )} (in ${secondsUntilNextMinute}s)`
    );
  } catch (error) {
    const duration = ((new Date() - startTime) / 1000).toFixed(2);
    log(`❌ Scraper failed after ${duration}s: ${error.message}`);
    console.error(error);

    // Calculate next run time
    const now = new Date();
    const secondsUntilNextMinute = 60 - now.getSeconds();
    const nextRun = new Date(now.getTime() + secondsUntilNextMinute * 1000);
    log(
      `⏰ Next scheduled run: ${format(
        nextRun,
        "HH:mm:ss"
      )} (in ${secondsUntilNextMinute}s)`
    );
  }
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

  // Calculate seconds until next minute mark
  const now = new Date();
  const secondsUntilNextMinute = 60 - now.getSeconds();
  log(
    `🕐 Next run in ${secondsUntilNextMinute} seconds at ${new Date(
      now.getTime() + secondsUntilNextMinute * 1000
    )
      .toTimeString()
      .slice(0, 8)}`
  );
  log("Press Ctrl+C to stop the scheduler");
  log("=====================================");

  // Run with the specified cron schedule
  const task = cron.schedule(cronSchedule, async () => {
    await runScraper(interval);
  });

  return task;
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
