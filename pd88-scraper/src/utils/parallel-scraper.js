/**
 * Parallel Scraper Utility
 * Manages multiple scraper tabs in a single browser session for faster execution
 */

const { launchBrowser, performLogin, isSessionExpired } = require("./browser");
const {
  createTimer,
  logInfo,
  logSuccess,
  logError,
  logWarn,
} = require("./logger");
const { testConnection } = require("../config/database");
const {
  saveCookies,
  loadCookies,
  isSessionValid,
  verifySession,
  clearSession,
  getSessionAge,
} = require("./session-manager");
const { handleSessionExpiry } = require("./session-recovery");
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
    // Validate that browser is connected before reusing
    if (!browser || !browser.isConnected()) {
      if (browser && !browser.isConnected()) {
        logInfo("⚠️  Previous browser is disconnected, creating new one");
      }
      const browserTimer = createTimer("Browser Launch");
      browserTimer.start();
      browser = await launchBrowser();
      createdNewBrowser = true;
      browserTimer.end();
      logSuccess("Browser launched successfully");

      // If browser was recreated, context must also be recreated
      context = null;
    } else {
      logInfo("♻️  Reusing existing browser instance");
    }

    // Create or reuse browser context
    // Validate context is still usable before reusing
    if (!context) {
      context = await browser.newContext({
        userAgent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        viewport: { width: 1920, height: 1080 },
        locale: "en-US",
        timezoneId: "Asia/Manila",
        extraHTTPHeaders: {
          "Accept-Language": "en-US,en;q=0.9",
        },
      });

      // Hide webdriver property
      await context.addInitScript(() => {
        Object.defineProperty(navigator, "webdriver", {
          get: () => undefined,
        });
      });

      logInfo("📋 Created new browser context with stealth settings");
      needsLogin = true;
    } else {
      // Verify context is still valid by trying to use it
      try {
        // Test if context is usable (this will throw if context is closed)
        await context.pages();
        logInfo("♻️  Reusing existing browser context");
      } catch (contextError) {
        logInfo("⚠️  Previous context is closed, creating new one");
        context = await browser.newContext({
          userAgent:
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          viewport: { width: 1920, height: 1080 },
          locale: "en-US",
          timezoneId: "Asia/Manila",
          extraHTTPHeaders: {
            "Accept-Language": "en-US,en;q=0.9",
          },
        });

        // Hide webdriver property
        await context.addInitScript(() => {
          Object.defineProperty(navigator, "webdriver", {
            get: () => undefined,
          });
        });

        logInfo("📋 Created new browser context with stealth settings");
        needsLogin = true;
      }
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

    // Create abort controller for early termination on session expiry
    const abortController = new AbortController();
    let sessionExpired = false;

    // Create parallel execution promises
    logInfo(`🚀 Starting ${scraperConfigs.length} scrapers in parallel...`);
    const scraperPromises = scraperConfigs.map(async (config) => {
      const { name, scraperFunction } = config;
      const scraperTimer = createTimer(`${name} Scraper`);
      scraperTimer.start();

      try {
        // Check if abort was signaled before starting
        if (abortController.signal.aborted) {
          scraperTimer.end();
          logWarn(`${name} scraper aborted due to session expiry`);
          return {
            name,
            result: { success: false, error: "Aborted - session expired" },
            success: false,
            aborted: true,
          };
        }

        // Validate browser/context are still connected
        if (!browser.isConnected()) {
          throw new Error("Browser disconnected before scraper execution");
        }

        // Create new page from context - will inherit session
        const page = await context.newPage();
        logInfo(`📑 Created new tab for ${name} scraper`);

        // Execute scraper with the browser and page
        const result = await scraperFunction({
          browser,
          page,
          dbConnected,
          sharedSession: true,
          abortSignal: abortController.signal,
        });

        const duration = scraperTimer.end();

        // Check for session errors immediately after completion
        if (!result.success && result.error) {
          const isSessionErr =
            result.error.includes("SESSION_EXPIRED") ||
            result.error.includes("button not found") ||
            result.error.includes("redirected to login") ||
            result.error.includes("unauthorized") ||
            result.error.includes("authentication failed");

          if (isSessionErr && !sessionExpired) {
            sessionExpired = true;
            logError(
              `🛑 ${name} detected session expiry - aborting other scrapers`
            );
            abortController.abort();
          }
        }

        logSuccess(`${name} scraper completed in ${duration}ms`);
        return { name, result, success: result.success };
      } catch (error) {
        scraperTimer.end();

        // Check if this is a session error
        const isSessionErr =
          error.message &&
          (error.message.includes("SESSION_EXPIRED") ||
            error.message.includes("button not found") ||
            error.message.includes("redirected to login") ||
            error.message.includes("unauthorized") ||
            error.message.includes("authentication failed"));

        if (isSessionErr && !sessionExpired) {
          sessionExpired = true;
          logError(
            `🛑 ${name} detected session expiry - aborting other scrapers`
          );
          abortController.abort();
        } else {
          logError(`${name} scraper failed`, error);
        }

        // Return failure result instead of throwing
        return {
          name,
          result: { success: false, error: error.message },
          success: false,
        };
      }
    });

    // Wait for all scrapers to complete (even if some fail or abort)
    logInfo("⏳ Waiting for all scrapers to complete...");
    const settledResults = await Promise.allSettled(scraperPromises);

    // Process settled results
    const scraperResults = settledResults.map((settled, index) => {
      if (settled.status === "fulfilled") {
        return settled.value;
      } else {
        // Promise rejected - extract scraper name from config
        const scraperConfig = scraperConfigs[index];
        return {
          name: scraperConfig.name,
          result: {
            success: false,
            error: settled.reason?.message || "Unknown error",
          },
          success: false,
        };
      }
    });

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

    // Check if any scraper had session-related failures
    const hasSessionErrors = scraperResults.some(
      ({ success, result }) =>
        !success &&
        result &&
        result.error &&
        (result.error.includes("SESSION_EXPIRED") ||
          result.error.includes("button not found") ||
          result.error.includes("redirected to login"))
    );

    if (hasSessionErrors) {
      logWarn(
        "⚠️  Detected session-related errors. Clearing saved session for next run..."
      );
      clearSession();

      // Close browser after all scrapers complete if session expired
      if (browser) {
        try {
          await browser.close();
          logInfo("🔒 Browser closed due to session expiry");
        } catch (closeError) {
          // Ignore close errors
        }
      }

      // Return null for browser/context to force fresh start on next run
      results.browser = null;
      results.context = null;
    }

    return results;
  } catch (error) {
    batchTimer.end();
    logError("Parallel batch execution failed", error);

    // Check if error is browser/context closure or session-related
    const isBrowserClosed =
      error.message &&
      (error.message.includes("browser has been closed") ||
        error.message.includes("context has been closed") ||
        error.message.includes(
          "Target page, context or browser has been closed"
        ) ||
        error.message.includes("Browser disconnected"));

    const isSessionError =
      error.message &&
      (error.message.includes("SESSION_EXPIRED") ||
        error.message.includes("button not found") ||
        error.message.includes("redirected to login"));

    if (isBrowserClosed || isSessionError) {
      logError("🛑 Browser/Session error detected - Forcing cleanup");
      clearSession();

      // Try to close browser if it's still connected
      if (browser) {
        try {
          if (browser.isConnected()) {
            await browser.close();
            logInfo("🔒 Browser closed due to error");
          } else {
            logInfo("ℹ️  Browser already disconnected");
          }
        } catch (closeError) {
          logError("⚠️  Error closing browser (ignoring)", closeError);
        }
      }

      // Return error result with null browser/context to force fresh start
      return {
        summary: { success: false, error: error.message },
        member: { success: false, error: error.message },
        betlist: { success: false, error: error.message },
        creditStatement: { success: false, error: error.message },
        startTime: results.startTime,
        endTime: new Date().toISOString(),
        totalDuration: "0s",
        browser: null, // Force fresh browser on next run
        context: null, // Force new context on next run
      };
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
