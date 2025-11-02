/**
 * Parallel Scraper Utility
 * Manages multiple scraper tabs in a single browser session for faster execution
 */

const { launchBrowser, performLogin } = require("./browser");
const { createTimer, logInfo, logSuccess, logError } = require("./logger");
const { testConnection } = require("../config/database");
const {
  saveCookies,
  loadCookies,
  isSessionValid,
  verifySession,
  clearSession,
  getSessionAge,
} = require("./session-manager");
const { CONFIG } = require("../config");

/**
 * Run all scrapers in parallel using multiple tabs in a single browser
 * @param {Array<Object>} scraperConfigs - Array of scraper configurations
 * @param {Browser} existingBrowser - Optional existing browser instance
 * @param {BrowserContext} existingContext - Optional existing browser context
 * @returns {Promise<Object>} Results from all scrapers and browser/context for reuse
 */
async function runScrapersInParallel(
  scraperConfigs,
  existingBrowser = null,
  existingContext = null
) {
  const batchTimer = createTimer("Parallel Batch Execution");
  batchTimer.start();

  let browser = existingBrowser;
  let context = existingContext;
  let createdNewBrowser = false;
  let needsLogin = false;

  const results = {
    summary: null,
    member: null,
    betlist: null,
    creditStatement: null,
    startTime: new Date().toISOString(),
    endTime: null,
    totalDuration: null,
    browser: null,
    context: null,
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

    // Check if we need to create a new browser
    if (!browser) {
      const browserTimer = createTimer("Browser Launch");
      browserTimer.start();
      browser = await launchBrowser();
      createdNewBrowser = true;
      browserTimer.end();
      logSuccess("Browser launched successfully");
    } else {
      logInfo("♻️  Reusing existing browser instance");
    }

    // Create or reuse browser context
    if (!context) {
      context = await browser.newContext();
      logInfo("📋 Created new browser context");
      needsLogin = true;
    } else {
      logInfo("♻️  Reusing existing browser context");
    }

    // Check if we have a valid saved session
    if (needsLogin && isSessionValid()) {
      logInfo("🔍 Found saved session, attempting to restore...");
      const loadSuccess = await loadCookies(context);

      if (loadSuccess) {
        // Verify the session is actually valid by testing a protected page
        const testPage = await context.newPage();
        const sessionVerified = await verifySession(
          testPage,
          CONFIG.URLS.REPORTS
        );
        await testPage.close();

        if (sessionVerified) {
          logSuccess(
            `✅ Session restored successfully (age: ${getSessionAge()} minutes)`
          );
          needsLogin = false;
        } else {
          logInfo("⚠️  Saved session is invalid, will perform fresh login");
          clearSession();
          needsLogin = true;
        }
      }
    } else if (needsLogin) {
      logInfo("ℹ️  No valid saved session found, will perform fresh login");
    }

    // Perform login if needed
    if (needsLogin) {
      logInfo("🔐 Performing login...");
      const loginTimer = createTimer("Shared Login");
      loginTimer.start();
      const loginPage = await context.newPage();
      await performLogin(loginPage);
      await loginPage.close();
      loginTimer.end();
      logSuccess("Login successful");

      // Save the session for next time
      await saveCookies(context);
      logInfo("💾 Session saved for future runs");
    } else {
      logSuccess("🚀 Skipping login - using existing session");
    }

    // Wait a moment to ensure cookies are fully set
    await new Promise((resolve) => setTimeout(resolve, 1000));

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

    // Return browser and context for reuse
    results.browser = browser;
    results.context = context;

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

    // Clear invalid session on error
    if (needsLogin) {
      clearSession();
    }

    throw error;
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
