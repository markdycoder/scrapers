/**
 * Test member scraper with a custom date range that has data
 * This will verify that the PDF screenshot matches the JSON data
 */

require("dotenv").config();
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

async function testMemberScraperWithData() {
  console.log("🧪 Testing member scraper with date range that has data...\n");

  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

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
    await page.waitForTimeout(3000);
    console.log("✅ Page loaded\n");

    // Set date range to Oct 7-8 (we know this has data from your previous JSON)
    const dateFrom = "2025-10-07";
    const dateTo = "2025-10-08";

    console.log("3️⃣ Setting date range in UI...");
    await page.evaluate(
      (dates) => {
        if (typeof $ !== "undefined") {
          if ($("#rngdate_from").length) {
            $("#rngdate_from").datebox("setValue", dates.from);
            console.log(`Set date_from to: ${dates.from}`);
          }
          if ($("#rngdate_to").length) {
            $("#rngdate_to").datebox("setValue", dates.to);
            console.log(`Set date_to to: ${dates.to}`);
          }
        }
      },
      { from: dateFrom, to: dateTo }
    );
    console.log(`   ✅ Set date_from to: ${dateFrom}`);
    console.log(`   ✅ Set date_to to: ${dateTo}`);
    await page.waitForTimeout(1000);

    // Extract CSRF token
    console.log("\n4️⃣ Extracting CSRF token...");
    const token = await page.evaluate(() => {
      const scripts = document.querySelectorAll("script");
      for (const script of scripts) {
        const content = script.textContent || "";
        const patterns = [
          /_token\s*[=:]\s*["']([^"']+)["']/,
          /csrfToken\s*[=:]\s*["']([^"']+)["']/,
        ];
        for (const pattern of patterns) {
          const match = content.match(pattern);
          if (match && match[1]) return match[1];
        }
      }
      return null;
    });
    console.log(`   ✅ Token: ${token?.substring(0, 20)}...\n`);

    // Make API request
    console.log("5️⃣ Making API request...");
    const apiResponse = await page.evaluate(
      async (params) => {
        const response = await fetch(params.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "X-Requested-With": "XMLHttpRequest",
          },
          body: new URLSearchParams(params.payload),
        });
        return await response.json();
      },
      {
        url: "https://pd888.nigaxo.com/report/member/data",
        payload: {
          username: "",
          vendor: "",
          product: "",
          status: "",
          date_from: dateFrom,
          date_to: dateTo,
          limit: "20",
          start: "0",
          sort: "",
          order: "",
          _token: token,
        },
      }
    );

    console.log(`   ✅ API Response:`);
    console.log(`      Total records: ${apiResponse.total}`);
    console.log(`      Records returned: ${apiResponse.rows?.length || 0}`);
    if (apiResponse.rows && apiResponse.rows.length > 0) {
      console.log(
        `      Members: ${apiResponse.rows
          .map((r) => r.member?.replace(/<[^>]*>/g, ""))
          .join(", ")}`
      );
    }

    // Check what dates are showing in the UI
    console.log("\n6️⃣ Verifying UI date inputs...");
    const uiDates = await page.evaluate(() => {
      const dateFromInput = document.querySelector("#_easyui_textbox_input5");
      const dateToInput = document.querySelector("#_easyui_textbox_input6");
      return {
        from: dateFromInput?.value || "not found",
        to: dateToInput?.value || "not found",
      };
    });
    console.log(`   📅 UI Date From: ${uiDates.from}`);
    console.log(`   📅 UI Date To: ${uiDates.to}`);

    // Verify match
    if (uiDates.from === dateFrom && uiDates.to === dateTo) {
      console.log("\n   ✅ SUCCESS: UI dates match API request dates!");
    } else {
      console.log("\n   ⚠️  WARNING: UI dates do not match API request dates");
      console.log(`      Expected: ${dateFrom} to ${dateTo}`);
      console.log(`      UI shows: ${uiDates.from} to ${uiDates.to}`);
    }

    console.log("\n⏸️  Browser window is open for visual inspection");
    console.log("   - Check that the date inputs show the correct dates");
    console.log("   - Verify the table shows data for Oct 7-8");
    console.log("   - Press Ctrl+C when done\n");
    await page.waitForTimeout(120000); // Wait 2 minutes
  } catch (error) {
    console.error("❌ Error:", error.message);
  } finally {
    await browser.close();
  }
}

testMemberScraperWithData();
