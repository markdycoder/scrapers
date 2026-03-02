import { appendFile } from "fs/promises";
import { format } from "date-fns";

/**
 * Logger utility for consistent logging across all scrapers
 * Follows Single Responsibility Principle - only handles logging
 */
class Logger {
  constructor(logFile = "scraper.log") {
    this.logFile = logFile;
  }

  /**
   * Log message with timestamp to both console and file
   */
  async log(message) {
    const timestamp = format(new Date(), "yyyy-MM-dd HH:mm:ss");
    const logMessage = `[${timestamp}] ${message}`;
    console.log(logMessage);

    try {
      await appendFile(this.logFile, logMessage + "\n");
    } catch (e) {
      // Ignore file write errors during logging
    }
  }

  /**
   * Log info message
   */
  async info(message) {
    await this.log(`ℹ️  ${message}`);
  }

  /**
   * Log success message
   */
  async success(message) {
    await this.log(`✅ ${message}`);
  }

  /**
   * Log warning message
   */
  async warn(message) {
    await this.log(`⚠️  ${message}`);
  }

  /**
   * Log error message
   */
  async error(message) {
    await this.log(`❌ ${message}`);
  }

  /**
   * Log section separator
   */
  async separator(message = "") {
    await this.log(`${"=".repeat(40)}`);
    if (message) await this.log(message);
  }
}

export default Logger;
