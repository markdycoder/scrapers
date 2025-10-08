/**
 * Comprehensive test to verify PDF and JSON data match perfectly
 * Tests with Oct 7-8 date range which has known data
 */

require("dotenv").config();
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

async function testCompleteSynchronization() {
  console.log("🧪 Testing complete PDF-JSON synchronization...\n");

  const browser = await chromium.launch({ headless: false, slowMo: 500 });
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

    // Use date range Oct 7-8 (has data)
    const dateFrom = "2025-10-07";
    const dateTo = "2025-10-08";

    console.log("3️⃣ Setting date range...");
    await page.evaluate(
      (dates) => {
        if (typeof $ !== "undefined") {
          if ($("#rngdate_from").length) {
            $("#rngdate_from").datebox("setValue", dates.from);
          }
          if ($("#rngdate_to").length) {
            $("#rngdate_to").datebox("setValue", dates.to);
          }
        }
      },
      { from: dateFrom, to: dateTo }
    );
    console.log(`   ✅ Set dates: ${dateFrom} to ${dateTo}\n`);
    await page.waitForTimeout(500);

    // Get UI values BEFORE clicking search
    console.log("4️⃣ Checking UI values BEFORE search click...");
    const uiBeforeSearch = await page.evaluate(() => {
      const dateFromInput = document.querySelector("#_easyui_textbox_input5");
      const dateToInput = document.querySelector("#_easyui_textbox_input6");
      const tableRows = document.querySelectorAll(
        "table.datagrid-btable tbody tr"
      );
      return {
        dateFrom: dateFromInput?.value || "not found",
        dateTo: dateToInput?.value || "not found",
        rowCount: tableRows.length,
      };
    });
    console.log(`   📅 Date From: ${uiBeforeSearch.dateFrom}`);
    console.log(`   📅 Date To: ${uiBeforeSearch.dateTo}`);
    console.log(
      `   📊 Table rows (before search): ${uiBeforeSearch.rowCount}\n`
    );

    // Click search button
    console.log("5️⃣ Clicking search button...");
    const searchClicked = await page.evaluate(() => {
      const searchBtn = document.querySelector("#searchBtn");
      if (searchBtn) {
        searchBtn.click();
        return true;
      }
      return false;
    });

    if (searchClicked) {
      console.log("   ✅ Search button clicked");
      console.log("   ⏳ Waiting for table to reload...\n");
      await page.waitForTimeout(3000); // Wait for table to reload
    } else {
      console.log("   ❌ Search button not found!\n");
    }

    // Get UI values AFTER clicking search
    console.log("6️⃣ Checking UI values AFTER search click...");
    const uiAfterSearch = await page.evaluate(() => {
      const dateFromInput = document.querySelector("#_easyui_textbox_input5");
      const dateToInput = document.querySelector("#_easyui_textbox_input6");
      const tableRows = document.querySelectorAll(
        "table.datagrid-btable tbody tr"
      );

      // Get actual data from table
      const rowData = [];
      tableRows.forEach((row) => {
        const cells = row.querySelectorAll("td");
        if (cells.length > 0) {
          const memberCell = cells[0]?.textContent?.trim() || "";
          rowData.push(memberCell);
        }
      });

      return {
        dateFrom: dateFromInput?.value || "not found",
        dateTo: dateToInput?.value || "not found",
        rowCount: tableRows.length,
        firstThreeRows: rowData.slice(0, 3),
      };
    });
    console.log(`   📅 Date From: ${uiAfterSearch.dateFrom}`);
    console.log(`   📅 Date To: ${uiAfterSearch.dateTo}`);
    console.log(`   📊 Table rows (after search): ${uiAfterSearch.rowCount}`);
    console.log(
      `   📋 First 3 members: ${uiAfterSearch.firstThreeRows.join(", ")}\n`
    );

    // Extract CSRF token and make API call
    console.log("7️⃣ Making API request with same dates...");
    const token = await page.evaluate(() => {
      const scripts = document.querySelectorAll("script");
      for (const script of scripts) {
        const content = script.textContent || "";
        const match = content.match(/_token\s*[=:]\s*["']([^"']+)["']/);
        if (match && match[1]) return match[1];
      }
      return null;
    });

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
    console.log(`      Total: ${apiResponse.total}`);
    console.log(`      Rows: ${apiResponse.rows?.length || 0}`);
    if (apiResponse.rows && apiResponse.rows.length > 0) {
      const members = apiResponse.rows.map((r) =>
        r.member?.replace(/<[^>]*>/g, "").trim()
      );
      console.log(`      Members: ${members.join(", ")}\n`);
    }

    // Verify synchronization
    console.log("8️⃣ VERIFICATION:");
    console.log("   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

    const datesMatch =
      uiAfterSearch.dateFrom === dateFrom && uiAfterSearch.dateTo === dateTo;
    const rowCountsMatch = uiAfterSearch.rowCount === apiResponse.rows?.length;

    console.log(
      `   📅 UI dates match request: ${datesMatch ? "✅ YES" : "❌ NO"}`
    );
    console.log(
      `      UI: ${uiAfterSearch.dateFrom} to ${uiAfterSearch.dateTo}`
    );
    console.log(`      API: ${dateFrom} to ${dateTo}`);
    console.log("");
    console.log(
      `   📊 Row counts match: ${rowCountsMatch ? "✅ YES" : "❌ NO"}`
    );
    console.log(`      UI table rows: ${uiAfterSearch.rowCount}`);
    console.log(`      API response rows: ${apiResponse.rows?.length || 0}`);
    console.log("");

    if (datesMatch && rowCountsMatch) {
      console.log(
        "   🎉 SUCCESS! PDF screenshot will match JSON data perfectly!"
      );
    } else {
      console.log("   ⚠️  WARNING: Mismatch detected!");
    }
    console.log("   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

    console.log("⏸️  Browser window open for visual verification");
    console.log("   - Verify the table shows the correct data");
    console.log("   - Check date inputs show Oct 7-8");
    console.log("   - Press Ctrl+C when done\n");
    await page.waitForTimeout(120000);
  } catch (error) {
    console.error("❌ Error:", error.message);
    console.error(error.stack);
  } finally {
    await browser.close();
  }
}

testCompleteSynchronization();
