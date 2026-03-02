import cron from "node-cron";
import { format } from "date-fns";
import Config from "./src/config/config.js";
import Logger from "./src/core/logger.js";
import { runScrapersInParallel } from "./src/core/parallel-scraper.js";
import MemberReportScraper from "./src/scrapers/member-report-scraper.js";
import SummaryScraper from "./src/scrapers/summary-scraper.js";
import DailyWinlossScraper from "./src/scrapers/daily-winloss-scraper.js";

/**
 * Parallel Scraper Scheduler — GRS
 * Runs 3 scrapers: summary (1m), daily-winloss (1m), member-report (2m)
 * Uses a single persistent browser session with shared authentication.
 *
 * Features:
 * - Parallel execution in multiple tabs
 * - Persistent browser between runs (recycled every 6 hours)
 * - Session cookie reuse (30-min TTL)
 * - Coordinated auth lock (file-based, 60-s max)
 * - Abort controller — session error in any scraper stops remaining scrapers early
 * - Graceful shutdown on SIGINT / SIGTERM
 */
class ParallelScheduler {
  constructor(site = null) {
    this.site = site;
    this.config = new Config(site);
    this.logger = new Logger(`parallel-scheduler-${this.config.site}.log`);
    this.persistentBrowser = null;
    this.persistentContext = null;
    this.isShuttingDown = false;
    this.schedules = new Map();
    this.isExecuting = false;
    this.onlyScrapers = null;
    this.pendingScrapers = new Set();
    this.executionTimer = null;
    this.executionCount = 0;
    this.browserRecycleInterval = 360; // recycle every 6 hours (360 min)
  }

  /**
   * Register a scraper with a cron schedule.
   * Scrapers not in the --only filter are silently skipped.
   */
  registerScraper(config) {
    const { name, schedule, scraperClass, priority = 0, description } = config;

    if (this.onlyScrapers && !this.onlyScrapers.includes(name)) {
      return;
    }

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

    this.log(`📝 Registered: ${name} — ${description || schedule}`);
  }

  /** Map common cron expressions to human-readable interval folder names. */
  getIntervalFromSchedule(cronSchedule) {
    const intervals = {
      "* * * * *": "1m",
      "*/2 * * * *": "2m",
      "*/5 * * * *": "5m",
      "*/10 * * * *": "10m",
      "*/15 * * * *": "15m",
      "*/30 * * * *": "30m",
      "0 * * * *": "1hr",
      "0 */6 * * *": "6hr",
      "0 0 * * *": "daily",
    };
    return intervals[cronSchedule] || "custom";
  }

  getNextRunTime() {
    const now = new Date();
    const next = new Date(now.getTime() + 60000);
    return format(next, "HH:mm");
  }

  /** Start all registered scrapers and their cron schedules. */
  async start() {
    await this.logger.separator(
      `🕐 GRS Parallel Scheduler Started — ${this.config.getSiteName()}`,
    );
    await this.logger.log("📅 Registered schedules:");
    for (const [name, s] of this.schedules) {
      await this.logger.log(
        `   - ${name}: ${s.description} (priority: ${s.priority === 1 ? "HIGH" : "NORMAL"})`,
      );
    }
    await this.logger.log(`⏰ Next run: ${this.getNextRunTime()}`);
    await this.logger.log("⌨️  Press Ctrl+C to stop\n");
    await this.logger.separator();

    this.setupShutdownHandlers();

    for (const [name, scraper] of this.schedules) {
      this.startSchedule(name, scraper);
    }

    await this.logger.log("✅ All scrapers scheduled");
  }

  /** Attach a cron task to a scraper entry. */
  startSchedule(name, scraper) {
    scraper.task = cron.schedule(scraper.schedule, async () => {
      if (this.isShuttingDown) {
        await this.logger.log(`⚠️  Skipping ${name} — shutdown in progress`);
        return;
      }

      this.pendingScrapers.add(name);

      // Debounce: batch multiple triggers that fire within the same second
      if (this.executionTimer) clearTimeout(this.executionTimer);
      this.executionTimer = setTimeout(() => this.executeParallel(), 100);
    });
  }

  /** Execute all pending scrapers in a single parallel batch. */
  async executeParallel() {
    if (this.isExecuting) {
      await this.logger.log("⏭️  Skipping — execution already in progress");
      return;
    }

    const scrapersToRun = Array.from(this.pendingScrapers);
    this.pendingScrapers.clear();
    if (scrapersToRun.length === 0) return;

    this.isExecuting = true;
    try {
      const executionId = format(new Date(), "HH:mm:ss");

      // Browser recycling every 6 hours
      if (
        this.executionCount > 0 &&
        this.executionCount % this.browserRecycleInterval === 0
      ) {
        await this.logger.log(
          `♻️  Recycling browser after ${this.executionCount} executions`,
        );
        if (this.persistentBrowser) {
          try {
            await this.persistentBrowser.close();
          } catch (_) {
            // ignore
          }
        }
        this.persistentBrowser = null;
        this.persistentContext = null;
      }

      await this.logger.separator(
        `🚀 Parallel Batch [${executionId}] #${this.executionCount + 1}`,
      );

      const currentDate = format(new Date(), "yyyy-MM-dd");
      const scraperConfigs = [];

      for (const name of scrapersToRun) {
        const config = this.schedules.get(name);
        if (!config) continue;
        scraperConfigs.push({
          name,
          scraperInstance: new config.scraperClass(this.config, this.logger),
          options: {
            interval: config.interval,
            dateFrom: currentDate,
            dateTo: currentDate,
          },
        });
      }

      const results = await runScrapersInParallel(
        scraperConfigs,
        this.config,
        this.logger,
        this.persistentBrowser,
        this.persistentContext,
      );

      this.persistentBrowser = results.browser;
      this.persistentContext = results.context;
      this.executionCount++;

      const allSuccess = Object.values(results.scrapers).every(
        (r) => r.success,
      );
      if (allSuccess) {
        await this.logger.log("✅ All scrapers completed successfully");
      } else {
        await this.logger.warn("⚠️  Some scrapers failed — see details above");
      }
    } catch (error) {
      await this.logger.error(`Parallel execution failed: ${error.message}`);
      console.error(error);
      if (this.persistentBrowser) {
        try {
          await this.persistentBrowser.close();
        } catch (_) {
          // ignore
        }
      }
      this.persistentBrowser = null;
      this.persistentContext = null;
    } finally {
      this.isExecuting = false;
    }
  }

  /** Wire up graceful shutdown for SIGINT / SIGTERM. */
  setupShutdownHandlers() {
    const shutdown = async (signal) => {
      if (this.isShuttingDown) return;
      this.isShuttingDown = true;

      await this.logger.separator(`🛑 ${signal} — Shutdown signal received`);
      for (const [name, s] of this.schedules) {
        if (s.task) {
          s.task.stop();
          await this.logger.log(`⏸️  Stopped ${name}`);
        }
      }
      if (this.persistentBrowser) {
        try {
          await this.persistentBrowser.close();
          await this.logger.log("🔒 Browser closed");
        } catch (e) {
          await this.logger.error(`Error closing browser: ${e.message}`);
        }
      }
      await this.logger.log("👋 Goodbye!");
      process.exit(0);
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  }

  async log(message) {
    await this.logger.log(message);
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const site = args.find((a) => a.startsWith("--site="))?.split("=")[1] || "grs";
const onlyArg = args.find((a) => a.startsWith("--only="))?.split("=")[1];

const scheduler = new ParallelScheduler(site);

if (onlyArg) {
  scheduler.onlyScrapers = onlyArg.split(",").map((s) => s.trim());
  await scheduler.logger.log(
    `🔍 Filter: only running — ${scheduler.onlyScrapers.join(", ")}`,
  );
}

await scheduler.logger.log(`🌐 Site: ${scheduler.config.getSiteName()}`);

// ── Register the 3 GRS scrapers ───────────────────────────────────────────────

scheduler.registerScraper({
  name: "summary",
  scraperClass: SummaryScraper,
  schedule: "* * * * *", // every minute
  priority: 1, // HIGH
  description: "Every 1 minute",
});

scheduler.registerScraper({
  name: "daily-winloss",
  scraperClass: DailyWinlossScraper,
  schedule: "* * * * *", // every minute
  priority: 1, // HIGH
  description: "Every 1 minute",
});

scheduler.registerScraper({
  name: "member-report",
  scraperClass: MemberReportScraper,
  schedule: "*/2 * * * *", // every 2 minutes
  priority: 0, // NORMAL
  description: "Every 2 minutes",
});

// ── Start ─────────────────────────────────────────────────────────────────────
await scheduler.start();
