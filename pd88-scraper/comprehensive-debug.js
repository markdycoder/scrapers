const { chromium } = require("playwright");
const createCsvWriter = require("csv-writer").createObjectCsvWriter;
const fs = require("fs");
const path = require("path");

(async () => {
  let browser;
  try {
    console.log("🚀 Starting comprehensive debugging session...");
    browser = await chromium.launch({
      headless: false,
      slowMo: 100,
    });
    const page = await browser.newPage();

    // Enable request/response interception
    await page.route("**/*", (route) => {
      const request = route.request();
      console.log(`🌐 Request: ${request.method()} ${request.url()}`);
      if (request.url().includes("api") || request.url().includes("report")) {
        console.log(`📋 Headers:`, request.headers());
        console.log(`📄 Post Data:`, request.postData());
      }
      route.continue();
    });

    page.on("response", (response) => {
      if (response.url().includes("api") || response.url().includes("report")) {
        console.log(`📡 Response: ${response.status()} ${response.url()}`);
      }
    });

    // Navigate to login page
    console.log("🔗 Navigating to login page...");
    await page.goto("https://pd888.nigaxo.com/login");
    await page.waitForTimeout(2000);

    console.log("🔐 Filling login credentials...");
    await page.fill('input[name="username"]', "datascraper");
    await page.fill('input[name="password"]', "superdata");

    console.log("👆 Clicking login button...");
    await page.click('button[type="submit"]');
    await page.waitForTimeout(5000);

    console.log("📍 Current URL after login:", page.url());

    // Navigate to reports page
    console.log("🔄 Navigating to reports page...");
    await page.goto("https://pd888.vobaka.com/reports");
    await page.waitForTimeout(3000);

    // COMPREHENSIVE PAGE ANALYSIS
    console.log("\n" + "=".repeat(50));
    console.log("📊 COMPREHENSIVE PAGE ANALYSIS");
    console.log("=".repeat(50));

    const pageAnalysis = await page.evaluate(() => {
      // 1. Get all cookies
      const cookies = document.cookie.split(";").map((c) => c.trim());

      // 2. Get all meta tags (especially CSRF)
      const metaTags = Array.from(document.querySelectorAll("meta")).map(
        (meta) => ({
          name: meta.name || meta.getAttribute("property"),
          content: meta.content,
        })
      );

      // 3. Get all hidden inputs (often contain tokens)
      const hiddenInputs = Array.from(
        document.querySelectorAll('input[type="hidden"]')
      ).map((input) => ({
        name: input.name,
        value: input.value,
      }));

      // 4. Check localStorage and sessionStorage
      const localStorage = {};
      const sessionStorage = {};
      try {
        for (let i = 0; i < window.localStorage.length; i++) {
          const key = window.localStorage.key(i);
          localStorage[key] = window.localStorage.getItem(key);
        }
        for (let i = 0; i < window.sessionStorage.length; i++) {
          const key = window.sessionStorage.key(i);
          sessionStorage[key] = window.sessionStorage.getItem(key);
        }
      } catch (e) {
        console.log("Storage access error:", e.message);
      }

      // 5. Check global JavaScript variables
      const globalVars = {};
      if (window.Laravel) globalVars.Laravel = window.Laravel;
      if (window.App) globalVars.App = window.App;
      if (window.csrf_token) globalVars.csrf_token = window.csrf_token;
      if (window._token) globalVars._token = window._token;

      // 6. Look for forms and their actions
      const forms = Array.from(document.querySelectorAll("form")).map(
        (form) => ({
          action: form.action,
          method: form.method,
          id: form.id,
          className: form.className,
          inputs: Array.from(form.querySelectorAll("input")).map((input) => ({
            name: input.name,
            type: input.type,
            value: input.type !== "password" ? input.value : "[HIDDEN]",
          })),
        })
      );

      // 7. Look for any AJAX/fetch calls in script tags
      const scripts = Array.from(document.querySelectorAll("script"))
        .map(
          (script) =>
            script.src ||
            (script.innerHTML.length > 100
              ? script.innerHTML.substring(0, 200) + "..."
              : script.innerHTML)
        )
        .filter(
          (content) =>
            content &&
            (content.includes("fetch") ||
              content.includes("ajax") ||
              content.includes("api"))
        );

      return {
        cookies,
        metaTags,
        hiddenInputs,
        localStorage,
        sessionStorage,
        globalVars,
        forms,
        relevantScripts: scripts,
        url: window.location.href,
        title: document.title,
      };
    });

    // Print analysis results
    console.log("\n🍪 COOKIES:");
    pageAnalysis.cookies.forEach((cookie) => console.log(`  ${cookie}`));

    console.log("\n🔐 META TAGS:");
    pageAnalysis.metaTags.forEach((meta) => {
      if (meta.name) console.log(`  ${meta.name}: ${meta.content}`);
    });

    console.log("\n🔒 HIDDEN INPUTS:");
    pageAnalysis.hiddenInputs.forEach((input) =>
      console.log(`  ${input.name}: ${input.value}`)
    );

    console.log("\n💾 LOCAL STORAGE:");
    Object.entries(pageAnalysis.localStorage).forEach(([key, value]) =>
      console.log(`  ${key}: ${value}`)
    );

    console.log("\n🗂️ SESSION STORAGE:");
    Object.entries(pageAnalysis.sessionStorage).forEach(([key, value]) =>
      console.log(`  ${key}: ${value}`)
    );

    console.log("\n🌐 GLOBAL VARIABLES:");
    Object.entries(pageAnalysis.globalVars).forEach(([key, value]) =>
      console.log(`  ${key}:`, value)
    );

    console.log("\n📝 FORMS:");
    pageAnalysis.forms.forEach((form, i) => {
      console.log(`  Form ${i + 1}: ${form.method} ${form.action}`);
      form.inputs.forEach((input) =>
        console.log(`    ${input.name} (${input.type}): ${input.value}`)
      );
    });

    // NOW TRY THE API CALL WITH ALL AVAILABLE INFO
    console.log("\n" + "=".repeat(50));
    console.log("📊 TESTING API CALL WITH ALL TOKENS");
    console.log("=".repeat(50));

    const apiResponse = await page.evaluate(async (analysis) => {
      // Gather all possible authentication tokens
      let csrfToken = "";

      // Priority order for CSRF token
      const csrfMeta = document.querySelector('meta[name="csrf-token"]');
      if (csrfMeta) csrfToken = csrfMeta.getAttribute("content");

      const csrfInput = document.querySelector('input[name="_token"]');
      if (csrfInput && !csrfToken) csrfToken = csrfInput.value;

      if (window.Laravel?.csrfToken && !csrfToken)
        csrfToken = window.Laravel.csrfToken;
      if (window._token && !csrfToken) csrfToken = window._token;

      console.log("🔐 Using CSRF token:", csrfToken ? "Found" : "Not found");

      const headers = {
        "Content-Type": "application/x-www-form-urlencoded",
        "X-Requested-With": "XMLHttpRequest",
        Accept: "application/json, text/javascript, */*; q=0.01",
        Referer: window.location.href,
        Origin: window.location.origin,
        "User-Agent": navigator.userAgent,
      };

      if (csrfToken) {
        headers["X-CSRF-TOKEN"] = csrfToken;
      }

      // Try different body formats
      const bodyFormats = [
        "website=0&currency=PHP&date_from=2025-10-06&date_to=2025-10-06&sort=&order=",
        `website=0&currency=PHP&date_from=2025-10-06&date_to=2025-10-06&sort=&order=${
          csrfToken ? "&_token=" + csrfToken : ""
        }`,
        JSON.stringify({
          website: 0,
          currency: "PHP",
          date_from: "2025-10-06",
          date_to: "2025-10-06",
          sort: "",
          order: "",
        }),
      ];

      const results = [];

      for (let i = 0; i < bodyFormats.length; i++) {
        const body = bodyFormats[i];
        const testHeaders = { ...headers };

        if (i === 2) {
          // JSON format
          testHeaders["Content-Type"] = "application/json";
        }

        console.log(`\n🧪 Test ${i + 1}: Body format ${i + 1}`);
        console.log("Headers:", testHeaders);
        console.log("Body:", body);

        try {
          const response = await fetch(
            "https://pd888.vobaka.com/api/report/summary-transaction",
            {
              method: "POST",
              headers: testHeaders,
              body: body,
              credentials: "same-origin",
            }
          );

          const text = await response.text();
          results.push({
            test: i + 1,
            status: response.status,
            statusText: response.statusText,
            headers: Object.fromEntries(response.headers.entries()),
            response: text.substring(0, 500),
          });

          console.log(
            `📡 Test ${i + 1} Result: ${response.status} ${response.statusText}`
          );

          if (response.ok) {
            console.log("✅ SUCCESS! Found working format");
            break;
          }
        } catch (error) {
          results.push({
            test: i + 1,
            error: error.message,
          });
          console.log(`❌ Test ${i + 1} Error:`, error.message);
        }
      }

      return results;
    }, pageAnalysis);

    console.log("\n📊 API TEST RESULTS:");
    apiResponse.forEach((result) => {
      console.log(`\nTest ${result.test}:`);
      console.log(JSON.stringify(result, null, 2));
    });

    // Save results to file for analysis
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const debugFile = path.join(__dirname, `debug-analysis-${timestamp}.json`);

    const fullResults = {
      pageAnalysis,
      apiResults: apiResponse,
      timestamp: new Date().toISOString(),
    };

    fs.writeFileSync(debugFile, JSON.stringify(fullResults, null, 2));
    console.log(`\n📁 Full debug analysis saved to: ${debugFile}`);

    console.log(
      "\n🔍 Keeping browser open for 15 seconds for manual inspection..."
    );
    await page.waitForTimeout(15000);
  } catch (error) {
    console.error("❌ Error during debugging:", error.message);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
})();
