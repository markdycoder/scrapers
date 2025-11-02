/**
 * Parallel Scraper Utility
 * Manages multiple scraper tabs in a single browser session for faster execution
 */

const { launchBrowser, performLogin } = require("./browser");
const { createTimer, logInfo, logSuccess, logError } = require("./logger");
const { testConnection } = require("../config/database");

/**
 * Run all scrapers in parallel using multiple tabs in a single browser
 * @param {Array<Object>} scraperConfigs - Array of scraper configurations
 * @returns {Promise<Object>} Results from all scrapers
 */
async function runScrapersInParallel(scraperConfigs) {
  const batchTimer = createTimer("Parallel Batch Execution");
  batchTimer.start();

  let browser;
  const results = {
    summary: null,
    member: null,
    betlist: null,
    creditStatement: null,
    startTime: new Date().toISOString(),
    endTime: null,
    totalDuration: null,
  };

  try {
    // Test database connection once
    logInfo("🗄️  Testing database connection...");
    const dbConnected = await testConnection();
    if (!dbConnected) {
      logInfo(
        "⚠️  Warning: Database connection failed. Will continue without DB save."
      );
    }

    // Launch single browser instance
    const browserTimer = createTimer("Browser Launch");
    browserTimer.start();
    browser = await launchBrowser();
    browserTimer.end();
    logSuccess("Browser launched successfully");

    // Create a browser context (all pages will share cookies in this context)
    const context = await browser.newContext();
    logInfo("📋 Created browser context for session sharing");

    // Create a shared login page and perform login once
    logInfo("🔐 Performing login (shared for all scrapers)...");
    const loginTimer = createTimer("Shared Login");
    loginTimer.start();
    const loginPage = await context.newPage();
    await performLogin(loginPage);
    loginTimer.end();
    logSuccess("Login successful - session will be shared across all tabs");

    // Wait a moment to ensure cookies are fully set
    await loginPage.waitForTimeout(2000);

    // Create parallel execution promises
    logInfo(`🚀 Starting ${scraperConfigs.length} scrapers in parallel...`);
    const scraperPromises = scraperConfigs.map(async (config) => {
      const { name, scraperFunction } = config;
      const scraperTimer = createTimer(`${name} Scraper`);
      scraperTimer.start();

      try {
        // Create new page from context - will inherit session
        const page = await context.newPage();
        logInfo(`📑 Created new tab for ${name} scraper`);

        // Execute scraper with the browser and page
        const result = await scraperFunction({
          browser,
          page,
          dbConnected,
          sharedSession: true,
        });

        const duration = scraperTimer.end();
        logSuccess(`${name} scraper completed in ${duration}ms`);

        return { name, result, success: result.success };
      } catch (error) {
        scraperTimer.end();
        logError(`${name} scraper failed`, error);
        return {
          name,
          result: { success: false, error: error.message },
          success: false,
        };
      }
    });

    // Wait for all scrapers to complete
    logInfo("⏳ Waiting for all scrapers to complete...");
    const scraperResults = await Promise.all(scraperPromises);

    // Close the login page now that scraping is complete
    await loginPage.close();

    // Map results back to result object
    scraperResults.forEach(({ name, result }) => {
      const key = name.toLowerCase().replace(/\s+/g, "");
      if (key === "creditstatement") {
        results.creditStatement = result;
      } else {
        results[key] = result;
      }
    });

    const batchDuration = batchTimer.end();
    results.endTime = new Date().toISOString();
    results.totalDuration = `${(batchDuration / 1000).toFixed(2)}s`;

    // Print summary
    console.log("\n" + "=".repeat(60));
    console.log("📊 PARALLEL EXECUTION COMPLETED");
    console.log("=".repeat(60));
    console.log(`⏱️  Total duration: ${results.totalDuration}`);
    console.log("\nResults:");

    scraperResults.forEach(({ name, success }) => {
      const status = success ? "✅ Success" : "❌ Failed";
      console.log(`  ${name.padEnd(30)} ${status}`);
    });

    console.log("=".repeat(60) + "\n");

    return results;
  } catch (error) {
    batchTimer.end();
    logError("Parallel batch execution failed", error);
    throw error;
  } finally {
    // Always close the browser
    if (browser) {
      logInfo("🔒 Closing browser...");
      await browser.close();
      logSuccess("Browser closed");
    }
  }
}

/**
 * Run a single scraper with an existing browser session and page
 * This is a wrapper that handles the context properly
 * @param {Object} context - Execution context with browser, page, etc.
 * @param {Function} scraperFunction - The original scraper function to wrap
 * @returns {Promise<Object>} Scraper result
 */
async function wrapScraperForParallel(context, scraperFunction) {
  const { browser, page, dbConnected, sharedSession } = context;

  // Execute the scraper with the provided context
  return await scraperFunction({
    browser,
    page,
    dbConnected,
    sharedSession,
  });
}

module.exports = {
  runScrapersInParallel,
  wrapScraperForParallel,
};
