const { chromium } = require("playwright");
const { CONFIG } = require("../config");
const { getPlaywrightCookies } = require("../config/cookies");
const { Solver } = require("@2captcha/captcha-solver");

const TURNSTILE_RESPONSE_SELECTORS = [
  'textarea[name="cf-turnstile-response"]',
  'input[name="cf-turnstile-response"]',
];

/**
 * Launch a browser instance
 * @returns {Promise<Browser>} Browser instance
 */
async function launchBrowser() {
  console.log("🚀 Launching browser...");
  const launchOptions = { headless: CONFIG.BROWSER.HEADLESS };

  if (CONFIG.BROWSER.PROXY) {
    launchOptions.proxy = CONFIG.BROWSER.PROXY;
    console.log(`🔀 Using proxy: ${CONFIG.BROWSER.PROXY.server}`);
  }

  const browser = await chromium.launch(launchOptions);
  return browser;
}

/**
 * Perform login to the application
 * @param {Page} page - Playwright page instance
 */
async function performLogin(page) {
  const sessionCookies = getPlaywrightCookies();

  await applyPlaywrightCookies(page, sessionCookies);

  const resumed = await resumeSessionWithCookies(page, sessionCookies);
  if (resumed) {
    return;
  }

  console.log("🔗 Navigating to login page...");
  await page.goto(CONFIG.URLS.LOGIN, { waitUntil: "domcontentloaded" });

  console.log("⏳ Waiting for login page to fully load...");
  try {
    await page.waitForLoadState("networkidle", { timeout: 10000 });
  } catch (error) {
    console.log("ℹ️  Network activity still ongoing, proceeding anyway");
  }

  // Check if we still need to solve captcha (cookies should bypass this)
  const needsCaptcha = await page.$("input[name='username']");
  if (!needsCaptcha) {
    console.log("ℹ️  Already authenticated via cookies, no captcha needed");
    return;
  }

  // Solve Turnstile captcha using 2captcha service BEFORE filling credentials
  console.log("⏳ Solving Turnstile captcha via 2captcha...");
  const captchaSuccess = await solveTurnstileWith2Captcha(page);

  if (!captchaSuccess) {
    throw new Error(
      "Turnstile captcha solving failed - check TWOCAPTCHA_API_KEY in .env"
    );
  }

  // Wait for form elements to be ready
  await page.waitForSelector('input[name="username"]', { timeout: 10000 });
  await page.waitForSelector('input[name="password"]', { timeout: 10000 });

  console.log("🔐 Filling login credentials...");
  await page.fill('input[name="username"]', CONFIG.CREDENTIALS.USERNAME);
  await page.fill('input[name="password"]', CONFIG.CREDENTIALS.PASSWORD);

  console.log("👆 Clicking login button...");

  // Wait for navigation after login
  const loginTimeout = CONFIG.TIMEOUTS.LOGIN_NAVIGATION || 45000;
  let navigationCompleted = false;

  try {
    await Promise.all([
      page.waitForNavigation({
        waitUntil: "domcontentloaded",
        timeout: loginTimeout,
      }),
      page.click('button[type="submit"]'),
    ]);
    navigationCompleted = true;
  } catch (error) {
    console.log("⚠️  Login navigation timeout, checking current page state...");
    const currentUrl = page.url();
    if (currentUrl && !currentUrl.includes("/login")) {
      navigationCompleted = true;
      console.log(`ℹ️  Navigation event missed but already on ${currentUrl}`);
    } else {
      throw error;
    }
  }

  if (!navigationCompleted) {
    throw new Error("Login navigation did not complete");
  }

  // Verify we're not still on login page
  const finalUrl = page.url();
  if (finalUrl.includes("/login")) {
    throw new Error(
      "Still on login page - login failed (captcha may need manual solving)"
    );
  }

  // Additional wait for dashboard widgets to render
  await page.waitForTimeout(3000);

  console.log(`✅ Logged in successfully! Current URL: ${page.url()}`);
}
/**
 * Solve Cloudflare Turnstile using 2captcha service
 * @param {Page} page - Playwright page instance
 * @returns {Promise<boolean>} True if successfully solved
 */
async function solveTurnstileWith2Captcha(page) {
  const apiKey = process.env.TWOCAPTCHA_API_KEY;
  if (!apiKey) {
    console.log(
      "⚠️  TWOCAPTCHA_API_KEY not found in .env, skipping automated solving"
    );
    return false;
  }

  const widgetSelector = ".cf-turnstile";

  try {
    // Check if widget exists
    const hasWidget = await page.$(widgetSelector);
    if (!hasWidget) {
      console.log("ℹ️  No Turnstile widget found - proceeding without captcha");
      return true;
    }

    console.log("🛡️  Turnstile widget detected");

    // Extract sitekey from the widget
    const sitekey = await page.evaluate(() => {
      const widget = document.querySelector(".cf-turnstile");
      return widget ? widget.getAttribute("data-sitekey") : null;
    });

    if (!sitekey) {
      console.log("❌ Could not extract Turnstile sitekey");
      return false;
    }

    console.log("🔑 Extracted sitekey:", sitekey);
    console.log("🤖 Requesting solution from 2captcha...");

    const solver = new Solver(apiKey);
    const captchaParams = {
      pageurl: page.url(),
      sitekey: sitekey,
    };

    // Add proxy if configured
    const proxyServer = process.env.PROXY_SERVER;
    if (proxyServer) {
      captchaParams.proxytype = "HTTP";
      captchaParams.proxy = proxyServer;
      console.log(`🔀 Sending proxy to 2captcha: ${proxyServer}`);
    }

    const result = await solver.cloudflareTurnstile(captchaParams);

    if (!result || !result.data) {
      console.log("❌ 2captcha did not return a valid token");
      return false;
    }

    console.log("✅ Received token from 2captcha");

    // Inject the token into the response field
    const injected = await page.evaluate(
      ({ token, selectors }) => {
        for (const selector of selectors) {
          const node = document.querySelector(selector);
          if (node) {
            node.value = token;
            return true;
          }
        }
        return false;
      },
      { token: result.data, selectors: TURNSTILE_RESPONSE_SELECTORS }
    );

    if (!injected) {
      console.log("⚠️  Could not inject token into response field");
      return false;
    }

    console.log("✅ Token injected successfully");
    await page.waitForTimeout(1000);
    return true;
  } catch (error) {
    console.log("❌ 2captcha solving error:", error.message);
    return false;
  }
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

function normalizeSameSite(value) {
  if (!value) return undefined;
  const normalized = String(value).toLowerCase();
  if (normalized === "no_restriction" || normalized === "none") {
    return "None";
  }
  if (normalized === "lax") {
    return "Lax";
  }
  if (normalized === "strict") {
    return "Strict";
  }
  return undefined;
}

async function applyPlaywrightCookies(page, cookieList = []) {
  if (!Array.isArray(cookieList) || cookieList.length === 0) {
    return;
  }

  const cookies = cookieList
    .map((cookie) => {
      if (!cookie || !cookie.name || !cookie.value || !cookie.domain) {
        return null;
      }

      const normalized = {
        name: cookie.name,
        value: cookie.value,
        domain: cookie.domain,
        path: cookie.path || "/",
        secure: Boolean(cookie.secure),
        httpOnly: Boolean(cookie.httpOnly),
      };

      const sameSite = normalizeSameSite(cookie.sameSite);
      if (sameSite) {
        normalized.sameSite = sameSite;
      }

      if (cookie.expirationDate) {
        normalized.expires = Math.floor(cookie.expirationDate);
      }

      return normalized;
    })
    .filter(Boolean);

  if (cookies.length === 0) {
    return;
  }

  try {
    await page.context().addCookies(cookies);
    console.log(
      `🍪 Loaded ${cookies.length} preloaded cookie(s) into browser context`
    );
  } catch (error) {
    console.log(`⚠️  Failed to apply preloaded cookies: ${error.message}`);
  }
}

async function resumeSessionWithCookies(page, cookieList = []) {
  if (!Array.isArray(cookieList) || cookieList.length === 0) {
    return false;
  }

  const sessionUrl = CONFIG.URLS.REPORTS || CONFIG.URLS.LOGIN;
  console.log("🔁 Attempting to resume authenticated session using cookies...");

  try {
    await page.goto(sessionUrl, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2000);

    const expired = await isSessionExpired(page);
    if (!expired) {
      console.log(
        `✅ Session restored via cookies, skipping manual login (URL: ${page.url()})`
      );
      return true;
    }

    console.log(
      "ℹ️  Cookie-based session appears invalid. Proceeding with login flow..."
    );
    return false;
  } catch (error) {
    console.log(`⚠️  Failed to resume session via cookies: ${error.message}`);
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
