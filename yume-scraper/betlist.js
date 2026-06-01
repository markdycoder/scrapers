import BetlistScraper from "./src/scrapers/betlist-scraper.js";
import Config from "./src/config/config.js";
import Logger from "./src/core/logger.js";
import { addDays, format } from "date-fns";

/**
 * Betlist Scraper Entry Point
 *
 * Usage:
 *   node betlist.js                                    # Auto mode (last hour + 10min overlap)
 *   node betlist.js "2026-01-07 14:00:00" "2026-01-07 15:10:00"  # Manual date range
 *   node betlist.js "2026-01-07 00:00:00" "2026-01-07 23:59:59" --daily-until-today
 *
 * Features:
 * - Smart gap detection and automatic backfill
 * - Batch inserts (1000 records/transaction)
 * - Checkpoint/resume for crash recovery
 * - Optimized for 300K+ records/day
 */

function getDatePart(dateTime) {
  return dateTime.split(" ")[0];
}

function parseDatePart(datePart) {
  const [year, month, day] = datePart.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function getManilaTodayDatePart() {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const parts = formatter.formatToParts(new Date());
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function isFullDayRange(dateFrom, dateTo) {
  return (
    getDatePart(dateFrom) === getDatePart(dateTo) &&
    dateFrom.endsWith("00:00:00") &&
    dateTo.endsWith("23:59:59")
  );
}

function buildFullDayWindow(day) {
  const datePart = format(day, "yyyy-MM-dd");
  return {
    dateFrom: `${datePart} 00:00:00`,
    dateTo: `${datePart} 23:59:59`,
  };
}

function parseArguments(args) {
  const options = {};

  const positionalArgs = args.filter((arg) => !arg.startsWith("--"));
  if (positionalArgs.length >= 2) {
    options.dateFrom = positionalArgs[0];
    options.dateTo = positionalArgs[1];
  }

  args.forEach((arg) => {
    if (arg.startsWith("--limit=")) {
      options.limit = parseInt(arg.split("=")[1], 10);
    } else if (arg.startsWith("--throttle=")) {
      options.throttle = parseInt(arg.split("=")[1], 10);
    } else if (arg === "--daily-until-today") {
      options.dailyUntilToday = true;
    }
  });

  return options;
}

async function runSingleScrape(config, logger, options) {
  const scraper = new BetlistScraper(config, logger);
  const result = await scraper.run(options);

  if (!result.success) {
    throw new Error(result.error || "Betlist scraper failed");
  }

  return result;
}

async function runDailyUntilToday(config, logger, options) {
  if (!options.dateFrom || !options.dateTo) {
    throw new Error(
      "--daily-until-today requires a manual full-day date range",
    );
  }

  if (!isFullDayRange(options.dateFrom, options.dateTo)) {
    throw new Error(
      "--daily-until-today requires date range format YYYY-MM-DD 00:00:00 to YYYY-MM-DD 23:59:59 for the same day",
    );
  }

  const startDay = parseDatePart(getDatePart(options.dateFrom));
  const today = parseDatePart(getManilaTodayDatePart());

  if (startDay > today) {
    throw new Error("Start date cannot be later than today in Asia/Manila");
  }

  await logger.log(
    `🔁 Daily backfill mode: ${format(startDay, "yyyy-MM-dd")} to ${format(
      today,
      "yyyy-MM-dd",
    )} (Asia/Manila)`,
  );

  let currentDay = startDay;
  let completedDays = 0;

  while (currentDay <= today) {
    const dayWindow = buildFullDayWindow(currentDay);
    const dayLabel = format(currentDay, "yyyy-MM-dd");

    await logger.separator(`Betlist Daily Run ${dayLabel}`);
    await logger.log(
      `📅 Processing ${dayWindow.dateFrom} to ${dayWindow.dateTo}`,
    );

    await runSingleScrape(config, logger, {
      ...options,
      dateFrom: dayWindow.dateFrom,
      dateTo: dayWindow.dateTo,
      dailyUntilToday: undefined,
    });

    completedDays += 1;
    currentDay = addDays(currentDay, 1);
  }

  await logger.log(`✅ Daily backfill completed for ${completedDays} day(s)`);
}

async function main() {
  const config = new Config();
  const logger = new Logger("betlist-scraper.log");

  try {
    await logger.separator("Betlist Scraper");
    await logger.log("🎰 Starting betlist scraper...");

    const args = process.argv.slice(2);
    const options = parseArguments(args);

    if (options.dateFrom && options.dateTo) {
      await logger.log(
        `📅 Manual mode: ${options.dateFrom} to ${options.dateTo}`,
      );
    } else {
      await logger.log(
        "🤖 Auto mode: Will use smart time window with gap detection",
      );
    }

    if (Number.isFinite(options.limit)) {
      await logger.log(`📊 Custom limit: ${options.limit} records per page`);
    }

    if (Number.isFinite(options.throttle)) {
      await logger.log(
        `⏱️  Custom throttle: ${options.throttle}ms between pages`,
      );
    }

    if (options.dailyUntilToday) {
      await runDailyUntilToday(config, logger, options);
    } else {
      await runSingleScrape(config, logger, options);
    }

    await logger.separator("Scraper Completed Successfully");
    process.exit(0);
  } catch (error) {
    await logger.error(`❌ Fatal error: ${error.message}`);
    await logger.error(error.stack);
    await logger.separator("Scraper Failed");
    process.exit(1);
  }
}

main();
