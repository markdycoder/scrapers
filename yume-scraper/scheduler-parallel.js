import cron from "node-cron";
import { format } from "date-fns";
import Config from "./src/config/config.js";
import Logger from "./src/core/logger.js";
import { runScrapersInParallel } from "./src/core/parallel-scraper.js";
import AgentWinlossScraper from "./src/scrapers/agent-winloss-scraper.js";
import SummaryScraper from "./src/scrapers/summary-scraper.js";
import MemberBanksScraper from "./src/scrapers/member-banks-scraper.js";
import MemberInquiryScraper from "./src/scrapers/member-inquiry-scraper.js";
import OnlineMemberScraper from "./src/scrapers/online-member-scraper.js";
import DailyWinlossScraper from "./src/scrapers/daily-winloss-scraper.js";
import BetlistScraper from "./src/scrapers/betlist-scraper.js";

/**
 * Parallel Scraper Scheduler
 * Runs multiple scrapers in parallel using a single browser session
 * Prevents memory leaks and CPU spikes through coordinated session management
 *
 * Features:
 * - Parallel execution in multiple tabs
 * - Persistent browser between runs
 * - Session cookie reuse
 * - Graceful shutdown handling
 * - Automatic error recovery
 */
class ParallelScheduler {
  constructor() {
    this.config = new Config();
    this.logger = new Logger("parallel-scheduler.log");
    this.persistentBrowser = null;
    this.persistentContext = null;
    this.isShuttingDown = false;
    this.schedules = new Map();
    this.isExecuting = false; // Prevent concurrent executions
    this.pendingScrapers = new Set(); // Track which scrapers need to run
    this.executionTimer = null; // Debounce timer for batch execution
    this.executionCount = 0; // Track total executions for browser recycling
    this.browserRecycleInterval = 360; // Recycle browser every 6 hours (360 minutes)
  }

  /**
   * Register a scraper with schedule
   */
  registerScraper(config) {
    const { name, schedule, scraperClass, priority = 0, description } = config;

    if (!cron.validate(schedule)) {
      throw new Error(`Invalid cron schedule for ${name}: ${schedule}`);
    }

    const interval = this.getIntervalFromSchedule(schedule);

    this.schedules.set(name, {
      name,
      schedule,
      scraperClass,
      priority,
      interval,
      description: description || schedule,
      task: null,
    });

    this.log(`📝 Registered scraper: ${name}`);
    this.log(`   Schedule: ${description || schedule}`);
    this.log(
      `   Priority: ${priority} (${priority === 1 ? "HIGH" : "NORMAL"})`,
    );
    this.log(`   Interval: ${interval}`);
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
   * Calculate next run time for display
   */
  getNextRunTime() {
    const now = new Date();
    const minutes = now.getMinutes();
    const hours = now.getHours();

    const nextMinute = minutes + 1;
    let nextHour = hours;
    let adjustedMinute = nextMinute;

    if (nextMinute === 60) {
      adjustedMinute = 0;
      nextHour = (hours + 1) % 24;
    }

    const hourStr = nextHour.toString().padStart(2, "0");
    const minStr = adjustedMinute.toString().padStart(2, "0");

    return `${hourStr}:${minStr}`;
  }

  /**
   * Start all registered scrapers
   */
  async start() {
    await this.logger.separator("🕐 Parallel Scheduler Started");
    await this.logger.log("📅 Configured schedules:");

    for (const [name, scraper] of this.schedules) {
      await this.logger.log(
        `   - ${name}: ${scraper.description} (priority: ${scraper.priority})`,
      );
    }

    await this.logger.log("   - Using persistent browser with session cookies");
    await this.logger.log("   - Login only once, reuse session across runs");
    await this.logger.log("   - Parallel execution in multiple tabs");
    await this.logger.log(`⏰ Next scheduled run: ${this.getNextRunTime()}`);
    await this.logger.log("\n⌨️  Press Ctrl+C to stop the scheduler");
    await this.logger.separator();

    // Set up graceful shutdown
    this.setupShutdownHandlers();

    // Start all scraper schedules
    for (const [name, scraper] of this.schedules) {
      this.startSchedule(name, scraper);
    }

    await this.logger.log("✅ All scrapers scheduled");
  }

  /**
   * Start individual scraper schedule
   */
  startSchedule(name, scraper) {
    scraper.task = cron.schedule(scraper.schedule, async () => {
      if (this.isShuttingDown) {
        await this.logger.log(`⚠️  Skipping ${name} - shutdown in progress`);
        return;
      }

      // Add this scraper to pending queue
      this.pendingScrapers.add(name);

      // Debounce execution to batch multiple triggers within same second
      if (this.executionTimer) {
        clearTimeout(this.executionTimer);
      }

      this.executionTimer = setTimeout(async () => {
        await this.executeParallel();
      }, 100); // 100ms debounce window
    });
  }

  /**
   * Execute pending scrapers in parallel
   */
  async executeParallel() {
    // Prevent concurrent executions
    if (this.isExecuting) {
      await this.logger.log("⏭️  Skipping - execution already in progress");
      return;
    }

    // Get pending scrapers and clear the queue
    const scrapersToRun = Array.from(this.pendingScrapers);
    this.pendingScrapers.clear();

    if (scrapersToRun.length === 0) {
      return;
    }

    this.isExecuting = true;

    try {
      const executionId = format(new Date(), "HH:mm:ss");

      // Browser recycling: Close and restart browser every 6 hours
      if (
        this.executionCount > 0 &&
        this.executionCount % this.browserRecycleInterval === 0
      ) {
        await this.logger.log(
          `♻️  Browser recycling triggered (${
            this.executionCount
          } executions = ${this.executionCount / 60} hours)`,
        );

        if (this.persistentBrowser) {
          try {
            await this.persistentBrowser.close();
            await this.logger.log("✅ Old browser closed successfully");
          } catch (error) {
            await this.logger.warn(
              `Failed to close old browser: ${error.message}`,
            );
          }
        }

        this.persistentBrowser = null;
        this.persistentContext = null;
        await this.logger.log("🔄 Browser will be recreated on next execution");
      }

      await this.logger.separator(
        `🚀 Executing Parallel Batch [${executionId}] (execution #${
          this.executionCount + 1
        })`,
      );

      // Prepare scraper configurations
      const scraperConfigs = [];

      // Generate default date range (current date)
      const currentDate = format(new Date(), "yyyy-MM-dd");

      // Only run scrapers that are pending
      for (const name of scrapersToRun) {
        const config = this.schedules.get(name);
        if (!config) continue;

        const scraperInstance = new config.scraperClass(
          this.config,
          this.logger,
        );
        scraperConfigs.push({
          name,
          scraperInstance,
          options: {
            interval: config.interval,
            dateFrom: currentDate,
            dateTo: currentDate,
          },
        });
      }

      // Execute all scrapers in parallel
      const results = await runScrapersInParallel(
        scraperConfigs,
        this.config,
        this.logger,
        this.persistentBrowser,
        this.persistentContext,
      );

      // Update persistent browser and context for next run
      this.persistentBrowser = results.browser;
      this.persistentContext = results.context;

      // Increment execution counter
      this.executionCount++;

      // Log overall success/failure
      const allSuccess = Object.values(results.scrapers).every(
        (result) => result.success,
      );

      if (allSuccess) {
        await this.logger.log(`✅ All scrapers completed successfully`);
      } else {
        await this.logger.warn(`⚠️  Some scrapers failed - see details above`);
      }
    } catch (error) {
      await this.logger.error(`Parallel execution failed: ${error.message}`);
      console.error(error);

      // Clear persistent browser/context on error
      if (this.persistentBrowser) {
        try {
          await this.persistentBrowser.close();
        } catch (closeError) {
          // Ignore close errors
        }
      }
      this.persistentBrowser = null;
      this.persistentContext = null;
    } finally {
      // Always release execution lock
      this.isExecuting = false;
    }
  }

  /**
   * Setup graceful shutdown handlers
   */
  setupShutdownHandlers() {
    const shutdown = async (signal) => {
      if (this.isShuttingDown) return;
      this.isShuttingDown = true;

      await this.logger.separator(`🛑 ${signal} - Shutdown Signal Received`);
      await this.logger.log("Cleaning up before exit...");

      // Stop all cron tasks
      for (const [name, scraper] of this.schedules) {
        if (scraper.task) {
          scraper.task.stop();
          await this.logger.log(`⏸️  Stopped ${name} schedule`);
        }
      }

      // Close persistent browser
      if (this.persistentBrowser) {
        try {
          await this.logger.log("🔒 Closing persistent browser...");
          await this.persistentBrowser.close();
          await this.logger.log("✅ Browser closed successfully");
        } catch (error) {
          await this.logger.error(`Failed to close browser: ${error.message}`);
        }
      }

      await this.logger.log("👋 Goodbye!");
      process.exit(0);
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  }

  /**
   * Log message
   */
  async log(message) {
    await this.logger.log(message);
  }
}

// ============================================
// Main execution
// ============================================

const scheduler = new ParallelScheduler();

// Register scrapers
scheduler.registerScraper({
  name: "summary",
  scraperClass: SummaryScraper,
  schedule: "* * * * *", // Every minute
  priority: 1,
  description: "Every minute (HIGH priority)",
});

scheduler.registerScraper({
  name: "daily-winloss",
  scraperClass: DailyWinlossScraper,
  schedule: "* * * * *", // Every minute
  priority: 1,
  description: "Every minute (HIGH priority)",
});

// scheduler.registerScraper({
//   name: "agent-winloss",
//   scraperClass: AgentWinlossScraper,
//   schedule: "*/5 * * * *", // Every 5 minutes
//   priority: 0,
//   description: "Every 5 minutes",
// });

scheduler.registerScraper({
  name: "member-banks",
  scraperClass: MemberBanksScraper,
  schedule: "*/15 * * * *", // Every 15 minutes
  priority: 0,
  description: "Every 15 minutes",
});

scheduler.registerScraper({
  name: "member-inquiry",
  scraperClass: MemberInquiryScraper,
  schedule: "*/15 * * * *", // Every 15 minutes
  priority: 0,
  description: "Every 15 minutes",
});

scheduler.registerScraper({
  name: "online-member",
  scraperClass: OnlineMemberScraper,
  schedule: "*/3 * * * *", // Every 3 minutes
  priority: 1,
  description: "Every 3 minutes (HIGH priority)",
});

// Betlist scraper - DISABLED for manual historical backfill
// TODO: Re-enable after backfilling historical data
// scheduler.registerScraper({
//   name: "betlist",
//   scraperClass: BetlistScraper,
//   schedule: "0 * * * *", // Every hour (top of the hour)
//   priority: 1,
//   description: "Every hour (HIGH priority, with 10-min overlap)",
// });

// Start the scheduler
await scheduler.start();
