/**
 * Debug script to check all possible CSRF token sources
 */

require("dotenv").config();
const { chromium } = require("playwright");

async function debugTokenSources() {
  console.log("🔍 Debugging CSRF token sources...\n");

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    // Login
    console.log("1️⃣ Logging in...");
    await page.goto(process.env.LOGIN_URL, { waitUntil: "networkidle" });
    await page.fill('input[name="username"]', process.env.APP_USERNAME);
    await page.fill('input[name="password"]', process.env.APP_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForLoadState("networkidle");
    console.log("✅ Logged in\n");

    // Navigate to member page
    console.log("2️⃣ Navigating to member page...");
    await page.goto("https://pd888.nigaxo.com/report/member", {
      waitUntil: "networkidle",
    });
    await page.waitForTimeout(3000); // Wait for JS to load
    console.log("✅ Page loaded\n");

    // 1. Check all cookies
    console.log("🍪 COOKIES:");
    const cookies = await context.cookies();
    cookies.forEach((cookie) => {
      console.log(`  ${cookie.name}: ${cookie.value.substring(0, 50)}...`);
    });
    console.log("");

    // 2. Check meta tags
    console.log("📋 META TAGS:");
    const metaTags = await page.evaluate(() => {
      const metas = document.querySelectorAll("meta");
      const result = [];
      metas.forEach((meta) => {
        const name = meta.getAttribute("name");
        const content = meta.getAttribute("content");
        if (content) {
          result.push({
            name,
            content: content.substring(0, 50),
          });
        }
      });
      return result;
    });
    metaTags.forEach((meta) => {
      console.log(`  ${meta.name}: ${meta.content}...`);
    });
    console.log("");

    // 3. Check hidden inputs
    console.log("🔒 HIDDEN INPUTS:");
    const hiddenInputs = await page.evaluate(() => {
      const inputs = document.querySelectorAll('input[type="hidden"]');
      const result = [];
      inputs.forEach((input) => {
        if (input.value) {
          result.push({
            name: input.name,
            value: input.value.substring(0, 50),
          });
        }
      });
      return result;
    });
    hiddenInputs.forEach((input) => {
      console.log(`  ${input.name}: ${input.value}...`);
    });
    console.log("");

    // 4. Check window objects
    console.log("🪟 WINDOW OBJECTS:");
    const windowObjects = await page.evaluate(() => {
      const result = {};
      if (typeof window._token !== "undefined")
        result._token = window._token?.substring(0, 50);
      if (typeof window.Laravel !== "undefined") {
        result.Laravel = JSON.stringify(window.Laravel).substring(0, 100);
      }
      if (typeof window.csrfToken !== "undefined")
        result.csrfToken = window.csrfToken?.substring(0, 50);
      if (typeof window.CSRF_TOKEN !== "undefined")
        result.CSRF_TOKEN = window.CSRF_TOKEN?.substring(0, 50);
      return result;
    });
    Object.entries(windowObjects).forEach(([key, value]) => {
      console.log(`  ${key}: ${value}...`);
    });
    console.log("");

    // 5. Check all script content for token patterns
    console.log("📜 SEARCHING SCRIPTS FOR TOKEN PATTERNS:");
    const scriptsWithTokens = await page.evaluate(() => {
      const scripts = document.querySelectorAll("script");
      const results = [];

      scripts.forEach((script, index) => {
        const content = script.textContent || "";

        // Search for common token patterns
        const patterns = [
          /_token\s*[=:]\s*["']([^"']+)["']/,
          /csrfToken\s*[=:]\s*["']([^"']+)["']/,
          /csrf[_-]?token\s*[=:]\s*["']([^"']+)["']/i,
          /"_token"\s*:\s*"([^"]+)"/,
          /'_token'\s*:\s*'([^']+)'/,
        ];

        patterns.forEach((pattern) => {
          const match = content.match(pattern);
          if (match && match[1]) {
            results.push({
              scriptIndex: index,
              pattern: pattern.source,
              token: match[1].substring(0, 50),
            });
          }
        });
      });

      return results;
    });
    scriptsWithTokens.forEach((item) => {
      console.log(
        `  Script #${item.scriptIndex}: ${item.pattern} => ${item.token}...`
      );
    });
    console.log("");

    // 6. Check page source for token in HTML
    console.log("📄 CHECKING HTML SOURCE:");
    const htmlContent = await page.content();
    const htmlTokenPatterns = [
      /_token\s*=\s*["']([^"']+)["']/,
      /name=["']_token["']\s+value=["']([^"']+)["']/,
      /value=["']([^"']+)["']\s+name=["']_token["']/,
    ];

    htmlTokenPatterns.forEach((pattern) => {
      const match = htmlContent.match(pattern);
      if (match && match[1]) {
        console.log(
          `  Found via ${pattern.source}: ${match[1].substring(0, 50)}...`
        );
      }
    });
    console.log("");

    // 7. Intercept the actual network request to see what token is sent
    console.log("🌐 MAKING TEST API REQUEST TO SEE WHAT GETS SENT:");
    console.log("   Setting up network listener...\n");

    // Listen to network requests
    page.on("request", (request) => {
      if (request.url().includes("/report/member/data")) {
        console.log("📤 INTERCEPTED REQUEST:");
        console.log(`   URL: ${request.url()}`);
        console.log(`   Method: ${request.method()}`);
        console.log(`   Headers:`, request.headers());
        const postData = request.postData();
        if (postData) {
          console.log(`   POST Data: ${postData}`);
        }
      }
    });

    page.on("response", (response) => {
      if (response.url().includes("/report/member/data")) {
        console.log("📥 INTERCEPTED RESPONSE:");
        console.log(`   Status: ${response.status()}`);
        console.log(`   Headers:`, response.headers());
      }
    });

    // Trigger the API call by interacting with the page
    console.log("   Waiting for DataTables to load...");
    await page.waitForSelector("table.dataTable", { timeout: 10000 });
    console.log("   ✅ DataTables loaded, API request should have fired\n");

    // Wait to see if request happens
    await page.waitForTimeout(5000);

    console.log("\n⏸️  Pausing for manual inspection...");
    console.log("   Press Ctrl+C when done");
    await page.waitForTimeout(60000);
  } catch (error) {
    console.error("❌ Error:", error.message);
  } finally {
    await browser.close();
  }
}

debugTokenSources();
