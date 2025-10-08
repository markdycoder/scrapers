/**
 * Debug script for member scraper - runs with visible browser
 * to see what's on the page and find the CSRF token
 */

const { chromium } = require("playwright");
require("dotenv").config();

async function debugMemberScraper() {
  const browser = await chromium.launch({
    headless: false, // Show browser
    slowMo: 1000, // Slow down operations
  });

  const page = await browser.newPage();

  try {
    // Login
    console.log("🔗 Logging in...");
    await page.goto(process.env.LOGIN_URL);
    await page.waitForTimeout(2000);

    await page.fill('input[name="username"]', process.env.APP_USERNAME);
    await page.fill('input[name="password"]', process.env.APP_PASSWORD);

    await Promise.all([
      page.waitForNavigation({ waitUntil: "networkidle" }),
      page.click('button[type="submit"]'),
    ]);

    console.log(`✅ Logged in: ${page.url()}`);

    // Navigate to member page
    console.log("\n🔄 Navigating to member page...");
    await page.goto("https://pd888.nigaxo.com/report/member");
    await page.waitForTimeout(5000); // Wait for page to fully load

    console.log(`✅ Current URL: ${page.url()}`);

    // Debug: Get page content and look for token
    console.log("\n🔍 Searching for CSRF token...\n");

    const tokenInfo = await page.evaluate(() => {
      const results = {
        metaTags: [],
        hiddenInputs: [],
        windowVars: [],
        pageScripts: [],
      };

      // Check all meta tags
      document.querySelectorAll("meta").forEach((meta) => {
        const name = meta.getAttribute("name");
        const content = meta.getAttribute("content");
        if (name) {
          results.metaTags.push({
            name: name,
            content: content ? content.substring(0, 50) + "..." : null,
          });
        }
      });

      // Check all hidden inputs
      document.querySelectorAll('input[type="hidden"]').forEach((input) => {
        results.hiddenInputs.push({
          name: input.name,
          value: input.value ? input.value.substring(0, 50) + "..." : null,
        });
      });

      // Check window variables
      const windowKeys = Object.keys(window);
      windowKeys.forEach((key) => {
        if (
          key.toLowerCase().includes("token") ||
          key.toLowerCase().includes("csrf")
        ) {
          results.windowVars.push({
            key: key,
            value:
              typeof window[key] === "string"
                ? window[key].substring(0, 50) + "..."
                : typeof window[key],
          });
        }
      });

      // Check for Laravel object
      if (typeof window.Laravel !== "undefined") {
        results.windowVars.push({
          key: "Laravel",
          value: JSON.stringify(window.Laravel).substring(0, 100),
        });
      }

      // Get inline script content (look for token assignments)
      document
        .querySelectorAll("script:not([src])")
        .forEach((script, index) => {
          const content = script.textContent;
          if (
            content.includes("token") ||
            content.includes("csrf") ||
            content.includes("_token")
          ) {
            results.pageScripts.push({
              index: index,
              snippet: content.substring(0, 200).replace(/\s+/g, " "),
            });
          }
        });

      return results;
    });

    console.log("📋 Meta Tags:");
    tokenInfo.metaTags.forEach((meta) => {
      console.log(`   - ${meta.name}: ${meta.content}`);
    });

    console.log("\n📋 Hidden Inputs:");
    tokenInfo.hiddenInputs.forEach((input) => {
      console.log(`   - ${input.name}: ${input.value}`);
    });

    console.log("\n📋 Window Variables (with 'token' or 'csrf'):");
    tokenInfo.windowVars.forEach((v) => {
      console.log(`   - ${v.key}: ${v.value}`);
    });

    console.log("\n📋 Script Snippets (containing 'token'):");
    tokenInfo.pageScripts.forEach((script) => {
      console.log(`   - Script ${script.index}: ${script.snippet}...`);
    });

    // Try to intercept network requests
    console.log("\n🌐 Intercepting network requests for 5 seconds...");
    console.log("   (Look for POST requests to see actual payload)\n");

    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("member")) {
        console.log(`📤 POST to: ${request.url()}`);
        console.log(`   Payload: ${request.postData()}`);
      }
    });

    // Wait to observe
    await page.waitForTimeout(5000);

    console.log(
      "\n✅ Debug complete! Check the browser window and console output."
    );
    console.log("   Press Ctrl+C when done examining the page.\n");

    // Keep browser open
    await page.waitForTimeout(300000); // 5 minutes
  } catch (error) {
    console.error("❌ Error:", error.message);
    console.error(error.stack);
  } finally {
    await browser.close();
  }
}

debugMemberScraper();
