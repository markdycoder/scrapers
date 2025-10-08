/**
 * Debug script to find the search button on member page
 */

require("dotenv").config();
const { chromium } = require("playwright");

async function findSearchButton() {
  console.log("🔍 Finding search button on member page...\n");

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

    // Find all buttons
    console.log("🔘 ALL BUTTONS:");
    const buttons = await page.evaluate(() => {
      const btns = document.querySelectorAll(
        "button, a.btn, input[type='button'], input[type='submit']"
      );
      return Array.from(btns).map((btn) => ({
        tag: btn.tagName,
        type: btn.type || "",
        id: btn.id || "(no id)",
        class: btn.className || "",
        text: btn.textContent?.trim().substring(0, 50) || "",
        onclick: btn.onclick ? "has onclick" : "",
        value: btn.value || "",
      }));
    });

    buttons.forEach((btn, index) => {
      console.log(`  ${index + 1}. ${btn.tag} [${btn.type}]`);
      console.log(`     ID: ${btn.id}`);
      console.log(`     Class: ${btn.class}`);
      console.log(`     Text: ${btn.text}`);
      if (btn.onclick) console.log(`     OnClick: ${btn.onclick}`);
      if (btn.value) console.log(`     Value: ${btn.value}`);
      console.log("");
    });

    // Find elements with "search" in text or attributes
    console.log("🔍 ELEMENTS WITH 'SEARCH' TEXT:");
    const searchElements = await page.evaluate(() => {
      const elements = [];

      // Check all elements
      const allElements = document.querySelectorAll("*");
      allElements.forEach((el) => {
        const text = el.textContent?.trim().toLowerCase() || "";
        const id = el.id?.toLowerCase() || "";
        const className = el.className?.toLowerCase() || "";

        if (
          text.includes("search") ||
          id.includes("search") ||
          className.includes("search") ||
          text.includes("filter") ||
          id.includes("filter")
        ) {
          // Only get direct text (not children's text)
          const directText = Array.from(el.childNodes)
            .filter((node) => node.nodeType === 3)
            .map((node) => node.textContent?.trim())
            .join(" ");

          if (
            directText ||
            id.includes("search") ||
            className.includes("search")
          ) {
            elements.push({
              tag: el.tagName,
              id: el.id || "",
              class: el.className || "",
              text: directText.substring(0, 50),
              selector: el.id
                ? `#${el.id}`
                : el.className
                ? `.${el.className.split(" ")[0]}`
                : el.tagName,
            });
          }
        }
      });

      return elements.slice(0, 20); // Limit to first 20
    });

    searchElements.forEach((el, index) => {
      console.log(`  ${index + 1}. ${el.tag}`);
      console.log(`     Selector: ${el.selector}`);
      console.log(`     ID: ${el.id}`);
      console.log(`     Class: ${el.class}`);
      console.log(`     Text: ${el.text}`);
      console.log("");
    });

    // Look for DataTables search/filter functionality
    console.log("📊 CHECKING FOR DATATABLES FUNCTIONALITY:");
    const dtInfo = await page.evaluate(() => {
      if (typeof $ !== "undefined" && $.fn.dataTable) {
        const tables = $("table.dataTable");
        if (tables.length > 0) {
          return {
            hasDataTable: true,
            tableCount: tables.length,
            tableId: tables.first().attr("id") || "no id",
          };
        }
      }
      return { hasDataTable: false };
    });

    if (dtInfo.hasDataTable) {
      console.log(`   ✅ DataTable found: ${dtInfo.tableCount} table(s)`);
      console.log(`   📋 Table ID: ${dtInfo.tableId}`);
    } else {
      console.log(`   ⚠️  No DataTable detected`);
    }

    console.log("\n⏸️  Browser window is open for manual inspection");
    console.log("   Look for the search/filter button visually");
    console.log("   Press Ctrl+C when done\n");
    await page.waitForTimeout(120000); // Wait 2 minutes
  } catch (error) {
    console.error("❌ Error:", error.message);
  } finally {
    await browser.close();
  }
}

findSearchButton();
