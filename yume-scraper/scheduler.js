import cron from "node-cron";
import { spawn } from "child_process";
import { format } from "date-fns";

/**
 * Multi-Scraper Scheduler with Priority Queue
 * Follows best practices and SOLID principles
 *
 * Features:
 * - Multiple scrapers with independent schedules
 * - Priority-based execution queue
 * - Non-blocking: queues overlap, doesn't interrupt running scrapers
 * - Graceful error handling
 */
class ScraperScheduler {
  constructor() {
    this.scrapers = new Map();
    this.runningScrapers = new Set();
    this.queue = [];
    this.isShuttingDown = false;
  }

  /**
   * Register a scraper with schedule and priority
   */
  registerScraper(config) {
    const {
      name,
      script,
      schedule,
      priority = 0,
      description,
      interval,
    } = config;

    if (!cron.validate(schedule)) {
      throw new Error(`Invalid cron schedule for ${name}: ${schedule}`);
    }

    this.scrapers.set(name, {
      name,
      script,
      schedule,
      priority,
      interval: interval || this.getIntervalFromSchedule(schedule),
      description: description || schedule,
      task: null,
    });

    this.log(`📝 Registered scraper: ${name}`);
    this.log(`   Schedule: ${description || schedule}`);
    this.log(
      `   Priority: ${priority} (${priority === 1 ? "HIGH" : "NORMAL"})`,
    );
  }

  /**
   * Get interval folder name from cron schedule
   */
  getIntervalFromSchedule(cronSchedule) {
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
   * Start all registered scrapers
   */
  start() {
    this.log("=".repeat(50));
    this.log("🚀 Starting Multi-Scraper Scheduler");
    this.log("=".repeat(50));

    for (const [name, scraper] of this.scrapers) {
      this.startScraper(name, scraper);
    }

    this.log("=".repeat(50));
    this.log("✅ All scrapers scheduled");
    this.log("Press Ctrl+C to stop the scheduler");
    this.log("=".repeat(50));
  }

  /**
   * Start individual scraper with cron schedule
   */
  startScraper(name, scraper) {
    // Calculate initial delay to align with cron schedule
    const delayMs = this.calculateNextRunDelay(scraper.schedule);
    const nextRun = new Date(Date.now() + delayMs);

    this.log(
      `⏰ ${name}: First run at ${format(nextRun, "HH:mm:ss")} (in ${Math.floor(
        delayMs / 1000,
      )}s)`,
    );

    // Wait until aligned time, then start cron
    setTimeout(() => {
      this.log(`🎯 ${name}: Starting scheduled runs`);

      // Run immediately at the aligned time
      this.queueScraper(name, scraper);

      // Schedule subsequent runs
      scraper.task = cron.schedule(scraper.schedule, () => {
        this.queueScraper(name, scraper);
      });
    }, delayMs);
  }

  /**
   * Queue scraper for execution with priority handling
   */
  async queueScraper(name, scraper) {
    // Skip queuing during shutdown
    if (this.isShuttingDown) {
      this.log(`⚠️  ${name}: Skipping - shutdown in progress`);
      return;
    }

    const queueItem = {
      name,
      scraper,
      priority: scraper.priority,
      timestamp: Date.now(),
    };

    // Check if this scraper is already running
    if (this.runningScrapers.has(name)) {
      this.log(`⚠️  ${name}: Already running, skipping this execution`);
      return;
    }

    // If no scrapers running, execute immediately
    if (this.runningScrapers.size === 0) {
      await this.executeScraper(queueItem);
      return;
    }

    // Queue with priority (higher priority scrapers go first)
    this.log(
      `⏳ ${name}: Queued (${this.runningScrapers.size} running, ${this.queue.length} queued)`,
    );
    this.queue.push(queueItem);

    // Sort queue by priority (descending) and timestamp (ascending)
    this.queue.sort((a, b) => {
      if (b.priority !== a.priority) {
        return b.priority - a.priority; // Higher priority first
      }
      return a.timestamp - b.timestamp; // Earlier timestamp first
    });
  }

  /**
   * Execute scraper
   */
  async executeScraper(queueItem) {
    const { name, scraper } = queueItem;
    const startTime = Date.now();

    this.runningScrapers.add(name);
    this.log(`🚀 ${name}: Starting execution...`);

    const args = scraper.interval ? [`--interval=${scraper.interval}`] : [];

    return new Promise((resolve) => {
      const child = spawn("node", [scraper.script, ...args], {
        cwd: process.cwd(),
        stdio: "inherit",
      });

      child.on("close", async (code) => {
        const duration = ((Date.now() - startTime) / 1000).toFixed(2);
        this.runningScrapers.delete(name);

        if (code === 0) {
          this.log(`✅ ${name}: Completed in ${duration}s`);
        } else {
          this.log(`❌ ${name}: Failed after ${duration}s (exit code ${code})`);
        }

        // Process next in queue
        await this.processQueue();

        resolve();
      });

      child.on("error", async (error) => {
        const duration = ((Date.now() - startTime) / 1000).toFixed(2);
        this.runningScrapers.delete(name);
        this.log(`❌ ${name}: Error after ${duration}s - ${error.message}`);

        // Process next in queue
        await this.processQueue();

        resolve();
      });
    });
  }

  /**
   * Process next item in queue
   */
  async processQueue() {
    if (this.queue.length === 0) {
      return;
    }

    // Get highest priority item
    const nextItem = this.queue.shift();

    // Check if this scraper is already running (race condition check)
    if (this.runningScrapers.has(nextItem.name)) {
      this.log(`⚠️  ${nextItem.name}: Already running when dequeued, skipping`);
      await this.processQueue(); // Try next in queue
      return;
    }

    this.log(
      `▶️  ${nextItem.name}: Starting from queue (${this.queue.length} remaining)`,
    );
    await this.executeScraper(nextItem);
  }

  /**
   * Calculate milliseconds until next aligned cron interval
   */
  calculateNextRunDelay(cronSchedule) {
    const now = new Date();
    const currentMinute = now.getMinutes();
    const currentSecond = now.getSeconds();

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
          ? interval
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
   * Log message with timestamp
   */
  log(message) {
    const timestamp = format(new Date(), "yyyy-MM-dd HH:mm:ss");
    console.log(`[${timestamp}] ${message}`);
  }

  /**
   * Stop all scrapers
   */
  stop() {
    this.log("⚠️  Stopping all scrapers...");

    for (const [name, scraper] of this.scrapers) {
      if (scraper.task) {
        scraper.task.stop();
        this.log(`✓ Stopped ${name}`);
      }
    }

    this.log("✅ All scrapers stopped");
  }

  /**
   * Graceful shutdown - wait for running scrapers to complete
   */
  async gracefulShutdown() {
    this.isShuttingDown = true;
    this.log("\n⚠️  Initiating graceful shutdown...");
    this.log(`   ${this.runningScrapers.size} scraper(s) running`);
    this.log(`   ${this.queue.length} scraper(s) queued`);

    // Stop scheduling new scrapers
    this.stop();

    // Clear the queue
    this.queue = [];
    this.log("✓ Queue cleared");

    // Wait for running scrapers to complete (max 5 minutes)
    const maxWaitTime = 5 * 60 * 1000; // 5 minutes
    const startTime = Date.now();
    const checkInterval = 2000; // Check every 2 seconds

    while (this.runningScrapers.size > 0) {
      const elapsed = Date.now() - startTime;

      if (elapsed > maxWaitTime) {
        this.log(
          `⚠️  Timeout waiting for scrapers. Force exiting with ${this.runningScrapers.size} still running.`,
        );
        break;
      }

      this.log(
        `⏳ Waiting for ${
          this.runningScrapers.size
        } scraper(s) to complete... (${Math.floor(elapsed / 1000)}s elapsed)`,
      );
      await new Promise((resolve) => setTimeout(resolve, checkInterval));
    }

    if (this.runningScrapers.size === 0) {
      this.log("✅ All scrapers completed successfully");
    }

    this.log("👋 Shutdown complete");
  }
}

// ============================================
// Configuration
// ============================================

const scheduler = new ScraperScheduler();

// Register scrapers with priorities (higher number = higher priority)
scheduler.registerScraper({
  name: "summary",
  script: "summary.js",
  schedule: "* * * * *", // Every minute
  priority: 1, // HIGH priority
  description: "Every minute",
});

scheduler.registerScraper({
  name: "daily-winloss",
  script: "daily-winloss.js",
  schedule: "* * * * *", // Every minute
  priority: 1, // HIGH priority
  description: "Every minute",
});

// scheduler.registerScraper({
//   name: "agent-winloss",
//   script: "agent-winloss.js",
//   schedule: "*/5 * * * *", // Every 5 minutes
//   priority: 0, // NORMAL priority
//   description: "Every 5 minutes",
// });

// Disabled scrapers - uncomment to re-enable
scheduler.registerScraper({
  name: "member-banks",
  script: "member-banks.js",
  schedule: "*/15 * * * *", // Every 15 minutes
  priority: 0, // NORMAL priority
  description: "Every 15 minutes",
});

// scheduler.registerScraper({
//   name: "online-member",
//   script: "online-member.js",
//   schedule: "*/15 * * * *", // Every 15 minutes
//   priority: 0, // NORMAL priority
//   description: "Every 15 minutes",
// });

// Betlist scraper - DISABLED for manual historical backfill
// TODO: Re-enable after backfilling historical data
// scheduler.registerScraper({
//   name: "betlist",
//   script: "betlist.js",
//   schedule: "0 * * * *", // Every hour (top of the hour)
//   priority: 1, // HIGH priority - critical financial data
//   description: "Every hour (with 10-min overlap)",
// });

// scheduler.registerScraper({
//   name: "member-inquiry",
//   script: "member-inquiry.js",
//   schedule: "*/15 * * * *", // Every 15 minutes
//   priority: 0, // NORMAL priority
//   description: "Every 15 minutes",
// });

// Start scheduler
scheduler.start();

// Handle graceful shutdown
let isShuttingDown = false;

process.on("SIGINT", async () => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log("\n");
  await scheduler.gracefulShutdown();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log("\n");
  await scheduler.gracefulShutdown();
  process.exit(0);
});

// Handle unhandled errors to prevent crashes
process.on("uncaughtException", (error) => {
  scheduler.log(`\n❌ Uncaught Exception: ${error.message}`);
  console.error(error.stack);
  scheduler.log("⚠️  Scheduler will continue running...");
});

process.on("unhandledRejection", (reason, promise) => {
  scheduler.log(`\n❌ Unhandled Promise Rejection: ${reason}`);
  console.error("Promise:", promise);
  scheduler.log("⚠️  Scheduler will continue running...");
});

export default ScraperScheduler;
