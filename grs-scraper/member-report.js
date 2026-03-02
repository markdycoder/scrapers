import Config from "./src/config/config.js";
import Logger from "./src/core/logger.js";
import MemberReportScraper from "./src/scrapers/member-report-scraper.js";

/**
 * Entry point for Member Report Scraper
 * Uses modular architecture following established patterns
 */
async function main() {
  // Parse site from command-line arguments
  const args = process.argv.slice(2);
  const site = args.find((arg) => arg.startsWith("--site="))?.split("=")[1];

  // Initialize configuration with site and logger
  const config = new Config(site);
  const logger = new Logger("member-report-scraper.log");
  await logger.log(`🌐 Site: ${config.getSiteName()}`);

  try {
    // Create scraper instance
    const scraper = new MemberReportScraper(config, logger);

    // Parse remaining arguments
    const options = scraper.parseArguments();
    await logger.log(`Starting member report scraper`);

    // Run the scraper
    await scraper.run(options);

    process.exit(0);
  } catch (error) {
    await logger.error(`Fatal error: ${error.message}`);
    console.error(error);
    process.exit(1);
  }
}

main();
