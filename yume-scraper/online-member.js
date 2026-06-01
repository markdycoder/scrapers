import Config from "./src/config/config.js";
import Logger from "./src/core/logger.js";
import OnlineMemberScraper from "./src/scrapers/online-member-scraper.js";

/**
 * Entry point for Online Member Scraper
 * Uses modular architecture following established patterns
 */
async function main() {
  // Initialize configuration and logger
  const config = new Config();
  const logger = new Logger("online-member-scraper.log");

  try {
    // Create scraper instance
    const scraper = new OnlineMemberScraper(config, logger);

    // Parse command-line arguments
    const options = scraper.parseArguments();
    await logger.log(`Starting online member scraper`);

    // Run the scraper
    await scraper.run(options);

    process.exit(0);
  } catch (error) {
    await logger.error(`Fatal error: ${error.message}`);
    process.exit(1);
  }
}

main();
