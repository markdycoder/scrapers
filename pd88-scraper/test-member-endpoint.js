/**
 * Simple test to verify the member API endpoint
 * Run this and check the browser Network tab to see the actual request
 */

const { chromium } = require("playwright");
require("dotenv").config();

async function testMemberEndpoint() {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  // Enable request interception to see all requests
  await page.route("**/*", (route) => route.continue());

  page.on("request", (request) => {
    if (request.url().includes("member")) {
      console.log(`\n📤 REQUEST to: ${request.url()}`);
      console.log(`   Method: ${request.method()}`);
      if (request.method() === "POST") {
        console.log(`   Payload: ${request.postData()}`);
      }
      console.log(`   Headers: ${JSON.stringify(request.headers(), null, 2)}`);
    }
  });

  page.on("response", async (response) => {
    if (response.url().includes("member")) {
      console.log(`\n📥 RESPONSE from: ${response.url()}`);
      console.log(`   Status: ${response.status()} ${response.statusText()}`);
      try {
        const body = await response.text();
        console.log(`   Body (first 200 chars): ${body.substring(0, 200)}...`);
      } catch (e) {
        console.log(`   Could not read body: ${e.message}`);
      }
    }
  });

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

    console.log(`✅ Logged in\n`);
    console.log("=" + ".repeat(60)");
    console.log("📡 Now navigating to member page...");
    console.log("   Watch for network requests below:");
    console.log("=".repeat(60) + "\n");

    // Navigate to member page and watch requests
    await page.goto("https://pd888.nigaxo.com/report/member");

    // Wait for network activity
    await page.waitForTimeout(10000);

    console.log("\n" + "=".repeat(60));
    console.log(
      "✅ Check the output above for the actual API endpoint and payload"
    );
    console.log("=".repeat(60));
    console.log(
      "\nBrowser will stay open for 30 seconds for you to inspect...\n"
    );

    await page.waitForTimeout(30000);
  } catch (error) {
    console.error("❌ Error:", error.message);
  } finally {
    await browser.close();
  }
}

testMemberEndpoint();
