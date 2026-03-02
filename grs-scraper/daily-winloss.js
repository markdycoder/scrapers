import Config from "./src/config/config.js";
import Logger from "./src/core/logger.js";
import DailyWinlossScraper from "./src/scrapers/daily-winloss-scraper.js";

/**
 * Entry point for Daily Win/Loss Scraper
 * Uses modular architecture following established patterns
 */
async function main() {
  // Parse site from command-line arguments
  const args = process.argv.slice(2);
  const site = args.find((arg) => arg.startsWith("--site="))?.split("=")[1];

  // Initialize configuration with site and logger
  const config = new Config(site);
  const logger = new Logger("daily-winloss-scraper.log");
  await logger.log(`🌐 Site: ${config.getSiteName()}`);

  try {
    // Create scraper instance
    const scraper = new DailyWinlossScraper(config, logger);

    // Parse remaining arguments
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
