/**
 * Debug script to find the "Today" button and date inputs on betlist page
 */

require("dotenv").config();
const { chromium } = require("playwright");

async function debugBetlistPage() {
  console.log("🔍 Debugging betlist page...\n");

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

    // Navigate to betlist page
    console.log("2️⃣ Navigating to betlist page...");
    await page.goto("https://pd888.nigaxo.com/report/betlist", {
      waitUntil: "networkidle",
    });
    await page.waitForTimeout(3000);
    console.log("✅ Page loaded\n");

    // Find all buttons
    console.log("🔘 ALL BUTTONS AND LINKS:");
    const buttons = await page.evaluate(() => {
      const elements = document.querySelectorAll(
        "button, a.btn, a.l-btn, input[type='button']"
      );
      return Array.from(elements).map((el, index) => ({
        index: index + 1,
        tag: el.tagName,
        id: el.id || "(no id)",
        class: el.className || "",
        text: el.textContent?.trim().substring(0, 50) || "",
        onclick: el.onclick ? "has onclick" : "",
      }));
    });

    buttons.forEach((btn) => {
      console.log(`  ${btn.index}. ${btn.tag}`);
      console.log(`     ID: ${btn.id}`);
      console.log(`     Class: ${btn.class}`);
      console.log(`     Text: ${btn.text}`);
      if (btn.onclick) console.log(`     OnClick: ${btn.onclick}`);
      console.log("");
    });

    // Find date inputs
    console.log("📅 DATE INPUTS:");
    const dateInputs = await page.evaluate(() => {
      const inputs = document.querySelectorAll("input");
      return Array.from(inputs)
        .filter((input) => {
          const id = input.id?.toLowerCase() || "";
          const name = input.name?.toLowerCase() || "";
          const value = input.value || "";
          return (
            id.includes("date") ||
            name.includes("date") ||
            value.match(/\d{4}-\d{2}-\d{2}/)
          );
        })
        .map((input) => ({
          id: input.id || "(no id)",
          name: input.name || "(no name)",
          value: input.value || "",
          class: input.className || "",
        }));
    });

    dateInputs.forEach((input, index) => {
      console.log(`  ${index + 1}. Input`);
      console.log(`     ID: ${input.id}`);
      console.log(`     Name: ${input.name}`);
      console.log(`     Value: ${input.value}`);
      console.log(`     Class: ${input.class}`);
      console.log("");
    });

    // Look for elements with "Today" text
    console.log("📆 ELEMENTS WITH 'TODAY' OR 'THIS' TEXT:");
    const todayElements = await page.evaluate(() => {
      const elements = [];
      const allElements = document.querySelectorAll("*");

      allElements.forEach((el) => {
        const text = el.textContent?.trim().toLowerCase() || "";
        const directText = Array.from(el.childNodes)
          .filter((node) => node.nodeType === 3)
          .map((node) => node.textContent?.trim())
          .join(" ");

        if (
          directText.toLowerCase().includes("today") ||
          directText.toLowerCase().includes("this") ||
          directText.toLowerCase().includes("本日") ||
          directText.toLowerCase().includes("日期")
        ) {
          elements.push({
            tag: el.tagName,
            id: el.id || "(no id)",
            class: el.className || "",
            text: directText.substring(0, 50),
            selector: el.id
              ? `#${el.id}`
              : el.className
              ? `.${el.className.split(" ")[0]}`
              : el.tagName,
          });
        }
      });

      return elements.slice(0, 20);
    });

    todayElements.forEach((el, index) => {
      console.log(`  ${index + 1}. ${el.tag}`);
      console.log(`     Selector: ${el.selector}`);
      console.log(`     ID: ${el.id}`);
      console.log(`     Class: ${el.class}`);
      console.log(`     Text: ${el.text}`);
      console.log("");
    });

    // Check for quick date buttons (common patterns)
    console.log("⚡ QUICK DATE SELECTION BUTTONS:");
    const quickButtons = await page.evaluate(() => {
      const patterns = [
        { selector: 'a[onclick*="today"]', name: "Today onclick" },
        { selector: 'a[onclick*="Today"]', name: "Today onclick (capital)" },
        { selector: 'button[onclick*="today"]', name: "Today button" },
        { selector: "a.quick-date", name: "Quick date class" },
        { selector: '[data-range="today"]', name: "Data range today" },
        { selector: 'a:contains("Today")', name: "Contains Today" },
      ];

      const found = [];
      patterns.forEach((pattern) => {
        try {
          const elements = document.querySelectorAll(pattern.selector);
          elements.forEach((el) => {
            found.push({
              pattern: pattern.name,
              selector: pattern.selector,
              id: el.id || "",
              class: el.className || "",
              text: el.textContent?.trim().substring(0, 50) || "",
              onclick: el.getAttribute("onclick")?.substring(0, 100) || "",
            });
          });
        } catch (e) {
          // Skip invalid selectors
        }
      });

      return found;
    });

    if (quickButtons.length > 0) {
      quickButtons.forEach((btn, index) => {
        console.log(`  ${index + 1}. ${btn.pattern}`);
        console.log(`     Selector: ${btn.selector}`);
        console.log(`     ID: ${btn.id}`);
        console.log(`     Class: ${btn.class}`);
        console.log(`     Text: ${btn.text}`);
        console.log(`     OnClick: ${btn.onclick}`);
        console.log("");
      });
    } else {
      console.log("  ⚠️  No quick date buttons found with common patterns\n");
    }

    console.log("\n⏸️  Browser window is open for manual inspection");
    console.log("   Look for the 'Today' button or date preset buttons");
    console.log("   Press Ctrl+C when done\n");
    await page.waitForTimeout(120000); // Wait 2 minutes
  } catch (error) {
    console.error("❌ Error:", error.message);
  } finally {
    await browser.close();
  }
}

debugBetlistPage();
