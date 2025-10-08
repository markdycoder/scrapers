/**
 * Debug script to find date input selectors on member page
 */

require("dotenv").config();
const { chromium } = require("playwright");

async function debugDateInputs() {
  console.log("🔍 Finding date input selectors...\n");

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

    // Find all input fields
    console.log("📋 ALL INPUT FIELDS:");
    const allInputs = await page.evaluate(() => {
      const inputs = document.querySelectorAll("input");
      return Array.from(inputs).map((input) => ({
        type: input.type,
        name: input.name || "(no name)",
        id: input.id || "(no id)",
        value: input.value?.substring(0, 30) || "",
        placeholder: input.placeholder || "",
        class: input.className || "",
      }));
    });

    allInputs.forEach((input, index) => {
      console.log(`  ${index + 1}. Type: ${input.type}`);
      console.log(`     Name: ${input.name}`);
      console.log(`     ID: ${input.id}`);
      console.log(`     Value: ${input.value}`);
      console.log(`     Placeholder: ${input.placeholder}`);
      console.log(`     Class: ${input.class}`);
      console.log("");
    });

    // Try to find date-related inputs
    console.log("📅 DATE-RELATED INPUTS:");
    const dateInputs = await page.evaluate(() => {
      const inputs = document.querySelectorAll(
        'input[type="date"], input[type="text"][name*="date"], input[placeholder*="date" i], input.date, input[name="date_from"], input[name="date_to"]'
      );
      return Array.from(inputs).map((input) => ({
        selector: input.name
          ? `input[name="${input.name}"]`
          : input.id
          ? `input[id="${input.id}"]`
          : `input.${input.className}`,
        type: input.type,
        name: input.name,
        id: input.id,
        value: input.value,
        class: input.className,
      }));
    });

    if (dateInputs.length > 0) {
      dateInputs.forEach((input, index) => {
        console.log(`  ${index + 1}. ${input.selector}`);
        console.log(`     Current value: ${input.value}`);
        console.log("");
      });
    } else {
      console.log("  ⚠️  No date inputs found with common patterns\n");
    }

    // Check for hidden inputs that might store dates
    console.log("🔒 HIDDEN INPUTS (might contain dates):");
    const hiddenInputs = await page.evaluate(() => {
      const inputs = document.querySelectorAll('input[type="hidden"]');
      return Array.from(inputs)
        .filter((input) => input.value)
        .map((input) => ({
          name: input.name,
          value: input.value.substring(0, 50),
        }));
    });

    hiddenInputs.forEach((input) => {
      console.log(`  ${input.name}: ${input.value}`);
    });

    console.log("\n⏸️  Browser window is open for manual inspection");
    console.log("   Check the page to see the date inputs");
    console.log("   Press Ctrl+C when done\n");
    await page.waitForTimeout(120000); // Wait 2 minutes
  } catch (error) {
    console.error("❌ Error:", error.message);
  } finally {
    await browser.close();
  }
}

debugDateInputs();
