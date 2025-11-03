/**
 * Session Manager
 * Handles persistent browser sessions and cookie storage
 */

const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { CONFIG } = require("../config");

const SESSION_DIR = path.join(__dirname, "..", "..", ".sessions");
const COOKIES_FILE = path.join(SESSION_DIR, "cookies.json");
const SESSION_INFO_FILE = path.join(SESSION_DIR, "session-info.json");
const SESSION_TIMEOUT = 30 * 60 * 1000; // 30 minutes in milliseconds

/**
 * Ensure session directory exists
 */
function ensureSessionDirectory() {
  if (!fs.existsSync(SESSION_DIR)) {
    fs.mkdirSync(SESSION_DIR, { recursive: true });
  }
}

/**
 * Save cookies to file
 * @param {BrowserContext} context - Playwright browser context
 */
async function saveCookies(context) {
  try {
    ensureSessionDirectory();
    const cookies = await context.cookies();
    const sessionInfo = {
      savedAt: new Date().toISOString(),
      timestamp: Date.now(),
      cookieCount: cookies.length,
    };

    fs.writeFileSync(COOKIES_FILE, JSON.stringify(cookies, null, 2));
    fs.writeFileSync(SESSION_INFO_FILE, JSON.stringify(sessionInfo, null, 2));

    console.log(
      `💾 Session saved: ${cookies.length} cookies stored at ${sessionInfo.savedAt}`
    );
    return true;
  } catch (error) {
    console.error("❌ Failed to save cookies:", error.message);
    return false;
  }
}

/**
 * Load cookies from file into context
 * @param {BrowserContext} context - Playwright browser context
 * @returns {Promise<boolean>} Success status
 */
async function loadCookies(context) {
  try {
    if (!fs.existsSync(COOKIES_FILE)) {
      console.log("ℹ️  No saved cookies found");
      return false;
    }

    const cookiesJson = fs.readFileSync(COOKIES_FILE, "utf8");
    const cookies = JSON.parse(cookiesJson);

    if (!cookies || cookies.length === 0) {
      console.log("⚠️  Saved cookies file is empty");
      return false;
    }

    await context.addCookies(cookies);
    console.log(`✅ Loaded ${cookies.length} cookies from storage`);
    return true;
  } catch (error) {
    console.error("❌ Failed to load cookies:", error.message);
    return false;
  }
}

/**
 * Check if saved session is still valid
 * @returns {boolean} True if session exists and is not expired
 */
function isSessionValid() {
  try {
    if (!fs.existsSync(SESSION_INFO_FILE)) {
      console.log("ℹ️  No session info found");
      return false;
    }

    const sessionInfo = JSON.parse(fs.readFileSync(SESSION_INFO_FILE, "utf8"));
    const now = Date.now();
    const age = now - sessionInfo.timestamp;

    if (age > SESSION_TIMEOUT) {
      console.log(
        `⏰ Session expired (${Math.floor(age / 60000)} minutes old, timeout: ${
          SESSION_TIMEOUT / 60000
        } minutes)`
      );
      return false;
    }

    console.log(`✅ Session is valid (${Math.floor(age / 60000)} minutes old)`);
    return true;
  } catch (error) {
    console.error("❌ Failed to check session validity:", error.message);
    return false;
  }
}

/**
 * Clear saved session files
 */
function clearSession() {
  try {
    if (fs.existsSync(COOKIES_FILE)) {
      fs.unlinkSync(COOKIES_FILE);
      console.log("🗑️  Cleared cookies file");
    }
    if (fs.existsSync(SESSION_INFO_FILE)) {
      fs.unlinkSync(SESSION_INFO_FILE);
      console.log("🗑️  Cleared session info file");
    }
    return true;
  } catch (error) {
    console.error("❌ Failed to clear session:", error.message);
    return false;
  }
}

/**
 * Verify session by checking if we're logged in
 * @param {Page} page - Playwright page instance
 * @param {string} testUrl - URL to test (should redirect if not logged in)
 * @returns {Promise<boolean>} True if logged in
 */
async function verifySession(page, testUrl) {
  try {
    console.log("🔍 Verifying session by navigating to protected page...");
    await page.goto(testUrl, { waitUntil: "networkidle", timeout: 10000 });

    const currentUrl = page.url();
    console.log(`📍 Current URL: ${currentUrl}`);

    // Check if we're still on a protected page (not redirected to login)
    if (currentUrl.includes("/login")) {
      console.log("❌ Session invalid - redirected to login page");
      return false;
    }

    // Additional check: look for login form elements
    const hasLoginForm = await page
      .locator('input[name="username"]')
      .count()
      .then((count) => count > 0);

    if (hasLoginForm) {
      console.log("❌ Session invalid - login form detected");
      return false;
    }

    console.log("✅ Session verified - already logged in");
    return true;
  } catch (error) {
    console.error("❌ Session verification failed:", error.message);
    return false;
  }
}

/**
 * Verify page elements are loaded (detect session expiry during scraping)
 * @param {Page} page - Playwright page instance
 * @param {Array<string>} selectors - CSS selectors to check for
 * @param {number} timeout - Timeout in milliseconds (default: 5000)
 * @returns {Promise<boolean>} True if all elements found
 */
async function verifyPageElements(page, selectors = [], timeout = 5000) {
  try {
    for (const selector of selectors) {
      const count = await page.locator(selector).count({ timeout });
      if (count === 0) {
        console.log(`⚠️  Required element not found: ${selector}`);
        return false;
      }
    }
    return true;
  } catch (error) {
    console.error(`❌ Element verification failed: ${error.message}`);
    return false;
  }
}

/**
 * Get session age in minutes
 * @returns {number|null} Age in minutes, or null if no session
 */
function getSessionAge() {
  try {
    if (!fs.existsSync(SESSION_INFO_FILE)) {
      return null;
    }

    const sessionInfo = JSON.parse(fs.readFileSync(SESSION_INFO_FILE, "utf8"));
    const now = Date.now();
    const age = now - sessionInfo.timestamp;
    return Math.floor(age / 60000); // Convert to minutes
  } catch (error) {
    return null;
  }
}

module.exports = {
  saveCookies,
  loadCookies,
  isSessionValid,
  clearSession,
  verifySession,
  verifyPageElements,
  getSessionAge,
  SESSION_TIMEOUT,
};
