/**
 * Parallel Scraper Utility
 * Manages multiple scraper tabs in a single browser session for faster execution
 * Prevents memory leaks and CPU spikes through coordinated session management
 */

import BrowserManager from "./browser.js";
import SessionManager from "./session.js";
import Authenticator from "./auth.js";
import LockManager from "./lock-manager.js";

/**
 * Check if error is session-related (419, authentication failures, etc.)
 */
function isSessionError(errorMessage) {
  if (!errorMessage) return false;

  const sessionKeywords = [
    "419",
    "csrf",
    "token",
    "unauthenticated",
    "unauthorized",
    "session expired",
    "login required",
    "authentication failed",
    "not logged in",
  ];

  const lowerMessage = errorMessage.toLowerCase();
  return sessionKeywords.some((keyword) => lowerMessage.includes(keyword));
}

/**
 * Create browser context with stealth settings
 * @param {Browser} browser - Browser instance
 * @returns {Promise<BrowserContext>} Configured browser context
 */
async function createStealthContext(browser) {
  const context = await browser.newContext({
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

  return context;
}

/**
 * Run all scrapers in parallel using multiple tabs in a single browser
 * @param {Array<Object>} scraperConfigs - Array of scraper configurations
 * @param {Object} config - Configuration object
 * @param {Object} logger - Logger instance
 * @param {Browser} existingBrowser - Optional existing browser instance
 * @param {BrowserContext} existingContext - Optional existing browser context
 * @returns {Promise<Object>} Results from all scrapers and browser/context for reuse
 */
async function runScrapersInParallel(
  scraperConfigs,
  config,
  logger,
  existingBrowser = null,
  existingContext = null,
) {
  const startTime = Date.now();
  await logger.separator("Starting Parallel Batch Execution");

  let browser = existingBrowser;
  let context = existingContext;
  let browserManager = null;
  let needsLogin = false;

  const results = {
    startTime: new Date().toISOString(),
    endTime: null,
    totalDuration: null,
    browser: null,
    context: null,
    scrapers: {},
  };

  try {
    // Initialize browser manager if we need to create a browser
    if (!browser || !browser.isConnected()) {
      if (browser && !browser.isConnected()) {
        await logger.log(
          "⚠️  Previous browser is disconnected, creating new one",
        );
      }
      browserManager = new BrowserManager(config, logger);
      context = await browserManager.launch();
      browser = browserManager.browser;
      await logger.log("✅ Browser launched successfully");
      needsLogin = true;
    } else {
      await logger.log("♻️  Reusing existing browser instance");
    }

    // Validate or recreate context
    if (!context) {
      context = await createStealthContext(browser);
      await logger.log("📋 Created new browser context with stealth settings");
      needsLogin = true;
    } else {
      // Verify context is still valid
      try {
        await context.pages();
        await logger.log("♻️  Reusing existing browser context");
      } catch (contextError) {
        await logger.log("⚠️  Previous context is closed, creating new one");
        context = await createStealthContext(browser);
        await logger.log(
          "📋 Created new browser context with stealth settings",
        );
        needsLogin = true;
      }
    }

    // Initialize session manager and authenticator
    const sessionManager = new SessionManager(logger, config.site);
    const authenticator = new Authenticator(config, logger);
    const lockManager = new LockManager(logger);

    // Check for valid saved session
    if (needsLogin) {
      const cookiesLoaded = await sessionManager.loadCookies(context);

      if (cookiesLoaded) {
        await logger.log("🔍 Validating loaded session...");
        const testPage = await context.newPage();
        const sessionValid = await sessionManager.isSessionValid(
          testPage,
          config.loginUrl,
        );
        await testPage.close();

        if (sessionValid) {
          await logger.log("✅ Session restored successfully");
          needsLogin = false;
        } else {
          await logger.log(
            "⚠️  Saved session is invalid, will perform fresh login",
          );
          needsLogin = true;
        }
      }
    }

    // Perform login if needed with lock coordination
    if (needsLogin) {
      await logger.log("🔐 Performing login with lock coordination...");

      // Check if another process is already authenticating
      if (await lockManager.isLocked()) {
        await logger.log("⏳ Another scraper is authenticating, waiting...");
        await lockManager.waitForLock("parallel-scraper");
        await lockManager.releaseLock("parallel-scraper");

        // Try to load freshly saved cookies
        const cookiesLoaded = await sessionManager.loadCookies(context);
        if (cookiesLoaded) {
          const testPage = await context.newPage();
          const sessionValid = await sessionManager.isSessionValid(
            testPage,
            config.loginUrl,
          );
          await testPage.close();
          if (sessionValid) {
            await logger.log("✓ Used session from concurrent authentication");
            needsLogin = false;
          }
        }
      }

      // Perform login if still needed
      if (needsLogin) {
        await lockManager.waitForLock("parallel-scraper");
        try {
          const loginPage = await context.newPage();
          await authenticator.login(loginPage);
          await loginPage.close();
          await sessionManager.saveCookies(context);
          await logger.log("✅ Login successful, session saved");
        } finally {
          await lockManager.releaseLock("parallel-scraper");
        }
      }
    } else {
      await logger.log("🚀 Skipping login - using existing session");
    }

    // Wait for cookies to be fully set
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // Create abort controller for early termination on session expiry
    const abortController = new AbortController();
    let sessionExpired = false;
    const createdPages = [];
    let abortTimeoutId = null;

    // Create parallel execution promises
    await logger.log(
      `🚀 Starting ${scraperConfigs.length} scrapers in parallel...`,
    );
    const scraperPromises = scraperConfigs.map(async (scraperConfig) => {
      const { name, scraperInstance, options } = scraperConfig;
      const scraperStartTime = Date.now();

      try {
        // Check if abort was signaled before starting
        if (abortController.signal.aborted) {
          const duration = ((Date.now() - scraperStartTime) / 1000).toFixed(2);
          await logger.warn(
            `${name} scraper aborted due to session expiry (${duration}s)`,
          );
          return {
            name,
            success: false,
            error: "Aborted - session expired",
            aborted: true,
            duration: duration,
          };
        }

        // Validate browser/context are still connected
        if (!browser.isConnected()) {
          throw new Error("Browser disconnected before scraper execution");
        }

        // Create new page from context - will inherit session
        const page = await context.newPage();
        createdPages.push(page);
        await logger.log(`📑 Created new tab for ${name} scraper`);

        // Execute scraper with shared session
        const result = await scraperInstance.runParallel({
          browser,
          context,
          page,
          sharedSession: true,
          abortSignal: abortController.signal,
          ...options,
        });

        const duration = ((Date.now() - scraperStartTime) / 1000).toFixed(2);

        // Check for session errors immediately after completion
        if (!result.success && result.error && isSessionError(result.error)) {
          if (!sessionExpired) {
            sessionExpired = true;
            await logger.error(
              `🛑 ${name} detected session expiry - aborting other scrapers`,
            );
            abortController.abort();

            // Force cleanup after 10 seconds if scrapers don't respect abort
            abortTimeoutId = setTimeout(async () => {
              await logger.warn(
                "⏰ Abort timeout reached - forcing page cleanup",
              );
              await Promise.all(
                createdPages.map((p) => p.close().catch(() => {})),
              );
            }, 10000);
          }
        }

        await logger.log(`✅ ${name} scraper completed in ${duration}s`);
        return { name, success: result.success, error: result.error, duration };
      } catch (error) {
        const duration = ((Date.now() - scraperStartTime) / 1000).toFixed(2);

        // Check if this is a session error
        if (error.message && isSessionError(error.message)) {
          if (!sessionExpired) {
            sessionExpired = true;
            await logger.error(
              `🛑 ${name} detected session expiry - aborting other scrapers`,
            );
            abortController.abort();

            // Force cleanup after 10 seconds if scrapers don't respect abort
            abortTimeoutId = setTimeout(async () => {
              await logger.warn(
                "⏰ Abort timeout reached - forcing page cleanup",
              );
              await Promise.all(
                createdPages.map((p) => p.close().catch(() => {})),
              );
            }, 10000);
          }
        } else {
          await logger.error(`${name} scraper failed: ${error.message}`);
        }

        return {
          name,
          success: false,
          error: error.message,
          duration,
        };
      }
    });

    // Wait for all scrapers to complete (even if some fail or abort)
    await logger.log("⏳ Waiting for all scrapers to complete...");
    const settledResults = await Promise.allSettled(scraperPromises);

    // Clear abort timeout if it was set
    if (abortTimeoutId) {
      clearTimeout(abortTimeoutId);
      await logger.log(
        "✅ Abort timeout cleared - all scrapers completed normally",
      );
    }

    // Close all tracked pages that weren't closed by scrapers
    const pageCleanupPromises = createdPages.map((page) =>
      page.isClosed() ? Promise.resolve() : page.close().catch(() => {}),
    );
    await Promise.all(pageCleanupPromises);
    if (pageCleanupPromises.length > 0) {
      await logger.log(`🧹 Cleaned up ${createdPages.length} tracked pages`);
    }

    // Process settled results
    const scraperResults = settledResults.map((settled, index) => {
      if (settled.status === "fulfilled") {
        return settled.value;
      } else {
        const scraperConfig = scraperConfigs[index];
        return {
          name: scraperConfig.name,
          success: false,
          error: settled.reason?.message || "Unknown error",
          duration: "0",
        };
      }
    });

    // Store results by scraper name
    scraperResults.forEach((result) => {
      results.scrapers[result.name] = result;
    });

    const totalDuration = ((Date.now() - startTime) / 1000).toFixed(2);
    results.endTime = new Date().toISOString();
    results.totalDuration = totalDuration;

    // Return browser and context for reuse
    results.browser = browser;
    results.context = context;

    // Print summary
    await logger.separator("PARALLEL EXECUTION COMPLETED");
    await logger.log(`⏱️  Total duration: ${totalDuration}s`);
    await logger.log("\nResults:");

    for (const { name, success, duration } of scraperResults) {
      const status = success ? "✅ Success" : "❌ Failed";
      await logger.log(`  ${name.padEnd(30)} ${status} (${duration}s)`);
    }

    await logger.separator();

    // Check if any scraper had session-related failures
    const hasSessionErrors = scraperResults.some(
      ({ success, error }) => !success && error && isSessionError(error),
    );

    if (hasSessionErrors) {
      await logger.warn(
        "⚠️  Detected session-related errors. Clearing saved session for next run...",
      );
      await sessionManager.clearSession();

      // Close browser after all scrapers complete if session expired
      if (browser) {
        try {
          await browser.close();
          await logger.log("🔒 Browser closed due to session expiry");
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
    const totalDuration = ((Date.now() - startTime) / 1000).toFixed(2);
    await logger.error(`Parallel batch execution failed: ${error.message}`);
    console.error(error);

    // Check if error is browser/context closure or session-related
    const isBrowserClosed =
      error.message &&
      (error.message.includes("browser has been closed") ||
        error.message.includes("context has been closed") ||
        error.message.includes(
          "Target page, context or browser has been closed",
        ) ||
        error.message.includes("Browser disconnected"));

    const hasSessionError = error.message && isSessionError(error.message);

    if (isBrowserClosed || hasSessionError) {
      await logger.error("🛑 Browser/Session error detected - Forcing cleanup");

      const sessionManager = new SessionManager(logger, config.site);
      await sessionManager.clearSession();

      // Try to close browser if it's still connected
      if (browser) {
        try {
          if (browser.isConnected()) {
            await browser.close();
            await logger.log("🔒 Browser closed due to error");
          } else {
            await logger.log("ℹ️  Browser already disconnected");
          }
        } catch (closeError) {
          await logger.warn(
            `⚠️  Error closing browser (ignoring): ${closeError.message}`,
          );
        }
      }

      // Return error result with null browser/context to force fresh start
      const errorResult = {
        startTime: results.startTime,
        endTime: new Date().toISOString(),
        totalDuration: totalDuration,
        browser: null,
        context: null,
        scrapers: {},
      };

      scraperConfigs.forEach(({ name }) => {
        errorResult.scrapers[name] = {
          name,
          success: false,
          error: error.message,
          duration: "0",
        };
      });

      return errorResult;
    }

    throw error;
  }
}

export { runScrapersInParallel, isSessionError };
