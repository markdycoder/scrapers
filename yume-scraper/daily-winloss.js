import Config from "./src/config/config.js";
import Logger from "./src/core/logger.js";
import DailyWinlossScraper from "./src/scrapers/daily-winloss-scraper.js";

/**
 * Entry point for Daily Win/Loss Scraper
 * Uses modular architecture following established patterns
 */
async function main() {
  // Initialize configuration and logger
  const config = new Config();
  const logger = new Logger("daily-winloss-scraper.log");

  try {
    // Create scraper instance
    const scraper = new DailyWinlossScraper(config, logger);

    // Parse command-line arguments
    const options = scraper.parseArguments();
    await logger.log(`Starting daily win/loss scraper`);

    // Run the scraper
    await scraper.run(options);

    process.exit(0);
  } catch (error) {
    await logger.error(`Fatal error: ${error.message}`);
    process.exit(1);
  }
}

main();
