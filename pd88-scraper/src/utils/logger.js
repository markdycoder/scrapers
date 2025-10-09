const fs = require("fs");
const path = require("path");

/**
 * Logger utility for production monitoring
 * Provides timestamped console logs and file logging
 */

/**
 * Get current timestamp in readable format
 * @returns {string} Formatted timestamp
 */
function getTimestamp() {
  const now = new Date();
  return now.toISOString().replace("T", " ").substring(0, 23);
}

/**
 * Format duration in human-readable format
 * @param {number} milliseconds - Duration in milliseconds
 * @returns {string} Formatted duration (e.g., "2m 30s", "45.2s", "1.5s")
 */
function formatDuration(milliseconds) {
  const seconds = milliseconds / 1000;

  if (seconds < 1) {
    return `${milliseconds}ms`;
  } else if (seconds < 60) {
    return `${seconds.toFixed(1)}s`;
  } else {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.floor(seconds % 60);
    return `${minutes}m ${remainingSeconds}s`;
  }
}

/**
 * Ensure logs directory exists
 * @returns {string} Path to logs directory
 */
function ensureLogsDirectory() {
  const logsDir = path.join(process.cwd(), "logs");
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }
  return logsDir;
}

/**
 * Get log file path for today
 * @returns {string} Path to today's log file
 */
function getLogFilePath() {
  const logsDir = ensureLogsDirectory();
  const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
  return path.join(logsDir, `scraper-${today}.log`);
}

/**
 * Write log entry to file
 * @param {string} message - Log message
 * @param {string} level - Log level (INFO, WARN, ERROR, SUCCESS)
 */
function writeToLogFile(message, level = "INFO") {
  try {
    const logFilePath = getLogFilePath();
    const timestamp = getTimestamp();
    const logEntry = `[${timestamp}] [${level}] ${message}\n`;

    fs.appendFileSync(logFilePath, logEntry, "utf8");
  } catch (error) {
    console.error(`Failed to write to log file: ${error.message}`);
  }
}

/**
 * Log info message (console + file)
 * @param {string} message - Message to log
 */
function logInfo(message) {
  const timestamp = getTimestamp();
  console.log(`[${timestamp}] ${message}`);
  writeToLogFile(message, "INFO");
}

/**
 * Log success message (console + file)
 * @param {string} message - Message to log
 */
function logSuccess(message) {
  const timestamp = getTimestamp();
  console.log(`[${timestamp}] ✅ ${message}`);
  writeToLogFile(`✅ ${message}`, "SUCCESS");
}

/**
 * Log warning message (console + file)
 * @param {string} message - Message to log
 */
function logWarn(message) {
  const timestamp = getTimestamp();
  console.warn(`[${timestamp}] ⚠️  ${message}`);
  writeToLogFile(`⚠️ ${message}`, "WARN");
}

/**
 * Log error message (console + file)
 * @param {string} message - Message to log
 * @param {Error} error - Optional error object
 */
function logError(message, error = null) {
  const timestamp = getTimestamp();
  console.error(`[${timestamp}] ❌ ${message}`);
  writeToLogFile(`❌ ${message}`, "ERROR");

  if (error && error.stack) {
    console.error(`[${timestamp}] Stack: ${error.stack}`);
    writeToLogFile(`Stack: ${error.stack}`, "ERROR");
  }
}

/**
 * Log section separator
 * @param {string} title - Optional title for the section
 */
function logSeparator(title = null) {
  const timestamp = getTimestamp();
  const separator = "=".repeat(60);

  if (title) {
    console.log(`[${timestamp}] ${separator}`);
    console.log(`[${timestamp}] ${title}`);
    console.log(`[${timestamp}] ${separator}`);
    writeToLogFile(separator, "INFO");
    writeToLogFile(title, "INFO");
    writeToLogFile(separator, "INFO");
  } else {
    console.log(`[${timestamp}] ${separator}`);
    writeToLogFile(separator, "INFO");
  }
}

/**
 * Create a timer object for tracking duration
 * @param {string} operationName - Name of the operation being timed
 * @returns {Object} Timer object with start() and end() methods
 */
function createTimer(operationName) {
  let startTime = null;

  return {
    start: () => {
      startTime = Date.now();
      logInfo(`⏱️  Starting: ${operationName}`);
    },
    end: () => {
      if (!startTime) {
        logWarn(`Timer for "${operationName}" was not started`);
        return 0;
      }
      const duration = Date.now() - startTime;
      const formattedDuration = formatDuration(duration);
      logInfo(
        `⏱️  Completed: ${operationName} (Duration: ${formattedDuration})`
      );
      return duration;
    },
    getDuration: () => {
      if (!startTime) return 0;
      return Date.now() - startTime;
    },
  };
}

/**
 * Log scraper result summary
 * @param {string} scraperName - Name of the scraper
 * @param {Object} result - Result object from scraper
 * @param {number} duration - Duration in milliseconds
 */
function logScraperResult(scraperName, result, duration) {
  const formattedDuration = formatDuration(duration);

  logSeparator(`${scraperName} Scraper Result`);

  if (result.success) {
    logSuccess(`${scraperName} scraper completed successfully`);
    logInfo(`Duration: ${formattedDuration}`);
    if (result.folder) {
      logInfo(`Output folder: ${result.folder}`);
    }
    if (result.files) {
      logInfo(`JSON file: ${result.files.json}`);
      logInfo(`PDF file: ${result.files.pdf}`);
    }
    if (result.upload && result.upload.success) {
      logSuccess(`Files uploaded to B2: ${result.upload.filesUploaded} files`);
    }
  } else {
    logError(`${scraperName} scraper failed`, new Error(result.error));
    logInfo(`Duration: ${formattedDuration}`);
  }

  logSeparator();
}

/**
 * Clean up old log files (keep last 30 days)
 * @param {number} daysToKeep - Number of days to keep logs (default: 30)
 */
function cleanupOldLogs(daysToKeep = 30) {
  try {
    const logsDir = ensureLogsDirectory();
    const files = fs.readdirSync(logsDir);
    const now = Date.now();
    const maxAge = daysToKeep * 24 * 60 * 60 * 1000; // days to milliseconds

    let deletedCount = 0;

    files.forEach((file) => {
      const filePath = path.join(logsDir, file);
      const stats = fs.statSync(filePath);
      const age = now - stats.mtimeMs;

      if (age > maxAge && file.endsWith(".log")) {
        fs.unlinkSync(filePath);
        deletedCount++;
      }
    });

    if (deletedCount > 0) {
      logInfo(`Cleaned up ${deletedCount} old log file(s)`);
    }
  } catch (error) {
    logWarn(`Failed to cleanup old logs: ${error.message}`);
  }
}

module.exports = {
  getTimestamp,
  formatDuration,
  logInfo,
  logSuccess,
  logWarn,
  logError,
  logSeparator,
  createTimer,
  logScraperResult,
  getLogFilePath,
  cleanupOldLogs,
};
