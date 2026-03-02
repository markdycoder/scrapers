import Config from "./src/config/config.js";
import Logger from "./src/core/logger.js";
import SummaryScraper from "./src/scrapers/summary-scraper.js";

/**
 * Entry point for Summary Scraper
 * Uses new modular architecture
 */
async function main() {
  // Parse site from command-line arguments
  const args = process.argv.slice(2);
  const site = args.find((arg) => arg.startsWith("--site="))?.split("=")[1];

  // Initialize configuration with site and logger
  const config = new Config(site);
  const logger = new Logger("summary-scraper.log");
  await logger.log(`🌐 Site: ${config.getSiteName()}`);

  try {
    // Create scraper instance
    const scraper = new SummaryScraper(config, logger);

    // Parse remaining arguments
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
