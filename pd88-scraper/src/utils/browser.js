const { chromium } = require("playwright");
const { CONFIG } = require("../config");

/**
 * Launch a browser instance
 * @returns {Promise<Browser>} Browser instance
 */
async function launchBrowser() {
  console.log("🚀 Launching browser...");
  const browser = await chromium.launch({ headless: CONFIG.BROWSER.HEADLESS });
  return browser;
}

/**
 * Perform login to the application
 * @param {Page} page - Playwright page instance
 */
async function performLogin(page) {
  console.log("🔗 Navigating to login page...");
  await page.goto(CONFIG.URLS.LOGIN);
  await page.waitForTimeout(CONFIG.TIMEOUTS.PAGE_LOAD);

  console.log("🔐 Filling login credentials...");
  await page.fill('input[name="username"]', CONFIG.CREDENTIALS.USERNAME);
  await page.fill('input[name="password"]', CONFIG.CREDENTIALS.PASSWORD);

  console.log("👆 Clicking login button...");

  // Wait for navigation after login (use 'load' instead of 'networkidle' to avoid timeout on dashboard)
  await Promise.all([
    page.waitForNavigation({ waitUntil: "load", timeout: 15000 }),
    page.click('button[type="submit"]'),
  ]);

  // Additional wait for dashboard to render
  await page.waitForTimeout(2000);

  console.log(`✅ Logged in successfully! Current URL: ${page.url()}`);
}

/**
 * Navigate to a specific page with viewport configuration
 * @param {Page} page - Playwright page instance
 * @param {string} url - URL to navigate to
 * @param {number} timeout - Wait timeout after navigation
 */
async function navigateToPage(page, url, timeout = CONFIG.TIMEOUTS.REPORTS) {
  console.log(`🔄 Navigating to page...`);
  console.log(`📍 URL: ${url}`);

  await page.setViewportSize(CONFIG.BROWSER.VIEWPORT);
  console.log(
    `🖥️  Browser set to fullscreen (${CONFIG.BROWSER.VIEWPORT.width}x${CONFIG.BROWSER.VIEWPORT.height})`
  );

  await page.goto(url);
  await page.waitForTimeout(timeout);
}

/**
 * Fetch data from an API endpoint using page.evaluate
 * @param {Page} page - Playwright page instance
 * @param {string} apiUrl - API endpoint URL
 * @param {Object} requestBody - Request body parameters
 * @returns {Promise<Object>} API response
 */
async function fetchApiData(page, apiUrl, requestBody) {
  const apiResponse = await page.evaluate(
    async (params) => {
      try {
        const response = await fetch(params.apiUrl, {
          method: "POST",
          headers: params.headers,
          body: new URLSearchParams(params.body).toString(),
        });

        if (!response.ok) {
          const errorText = await response.text();
          return {
            error: true,
            status: response.status,
            statusText: response.statusText,
            response: errorText,
          };
        }

        const text = await response.text();
        const parsed = JSON.parse(text);
        return parsed;
      } catch (error) {
        return { error: true, message: error.message };
      }
    },
    {
      apiUrl,
      headers: {
        ...CONFIG.API.HEADERS,
        "X-API-Key": CONFIG.API.KEY,
        "User-Agent": "Mozilla/5.0", // Will be replaced by actual browser UA
      },
      body: requestBody,
    }
  );

  return apiResponse;
}

/**
 * Check if page shows signs of session expiry
 * @param {Page} page - Playwright page instance
 * @returns {Promise<boolean>} True if session appears expired
 */
async function isSessionExpired(page) {
  try {
    // Check if redirected to login page
    const currentUrl = page.url();
    if (currentUrl.includes("/login")) {
      console.log("⚠️  Detected redirect to login page");
      return true;
    }

    // Check if login form exists
    const hasLoginForm = await page.locator('input[name="username"]').count();
    if (hasLoginForm > 0) {
      console.log("⚠️  Detected login form on page");
      return true;
    }

    return false;
  } catch (error) {
    console.error("❌ Error checking session:", error.message);
    return false;
  }
}

module.exports = {
  launchBrowser,
  performLogin,
  navigateToPage,
  fetchApiData,
  isSessionExpired,
};
