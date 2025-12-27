import Config from "./src/config/config.js";
import Logger from "./src/core/logger.js";
import MemberInquiryScraper from "./src/scrapers/member-inquiry-scraper.js";

/**
 * Entry point for Member Inquiry Scraper
 * Uses modular architecture following established patterns
 */
async function main() {
  // Initialize configuration and logger
  const config = new Config();
  const logger = new Logger("member-inquiry-scraper.log");

  try {
    // Create scraper instance
    const scraper = new MemberInquiryScraper(config, logger);

    // Parse command-line arguments
    const options = scraper.parseArguments();
    await logger.log(`Starting member inquiry scraper`);

    // Run the scraper
    await scraper.run(options);

    process.exit(0);
  } catch (error) {
    await logger.error(`Fatal error: ${error.message}`);
    process.exit(1);
  }
}

main();
