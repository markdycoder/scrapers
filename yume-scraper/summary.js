import Config from "./src/config/config.js";
import Logger from "./src/core/logger.js";
import SummaryScraper from "./src/scrapers/summary-scraper.js";

/**
 * Entry point for Summary Scraper
 * Uses new modular architecture
 */
async function main() {
  // Initialize configuration and logger
  const config = new Config();
  const logger = new Logger("summary-scraper.log");

  try {
    // Create scraper instance
    const scraper = new SummaryScraper(config, logger);

    // Parse command-line arguments
    const options = scraper.parseArguments();
    await logger.log(`Date range: ${options.dateFrom} to ${options.dateTo}`);

    // Run the scraper
    await scraper.run(options);

    process.exit(0);
  } catch (error) {
    await logger.error(`Fatal error: ${error.message}`);
    process.exit(1);
  }
}

main();
