import BetlistScraper from "./src/scrapers/betlist-scraper.js";
import Config from "./src/core/config.js";
import Logger from "./src/core/logger.js";
import { format } from "date-fns";

/**
 * Betlist Scraper Entry Point
 *
 * Usage:
 *   node betlist.js                                    # Auto mode (last hour + 10min overlap)
 *   node betlist.js "2026-01-07 14:00:00" "2026-01-07 15:10:00"  # Manual date range
 *
 * Features:
 * - Smart gap detection and automatic backfill
 * - Batch inserts (1000 records/transaction)
 * - Checkpoint/resume for crash recovery
 * - Optimized for 300K+ records/day
 */

async function main() {
  const config = new Config();
  const logger = new Logger(config, "betlist");

  try {
    await logger.separator("Betlist Scraper");
    await logger.log("🎰 Starting betlist scraper...");

    // Parse command line arguments for manual date range
    const args = process.argv.slice(2);
    const options = {};

    if (args.length >= 2) {
      options.dateFrom = args[0];
      options.dateTo = args[1];
      await logger.log(
        `📅 Manual mode: ${options.dateFrom} to ${options.dateTo}`
      );
    } else {
      await logger.log(
        "🤖 Auto mode: Will use smart time window with gap detection"
      );
    }

    // Create and run scraper
    const scraper = new BetlistScraper(config, logger);
    await scraper.run(options);

    await logger.separator("Scraper Completed Successfully");
    process.exit(0);
  } catch (error) {
    await logger.error(`❌ Fatal error: ${error.message}`);
    await logger.error(error.stack);
    await logger.separator("Scraper Failed");
    process.exit(1);
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}

export default main;
