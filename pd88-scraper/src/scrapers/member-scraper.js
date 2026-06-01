const { CONFIG, MEMBER_ENDPOINT, MEMBER_URL } = require("../config");
const {
  launchBrowser,
  performLogin,
  navigateToPage,
  fetchApiData,
} = require("../utils/browser");
const {
  generateTimestamp,
  getTodayDate,
  getMinuteInterval,
  printSeparator,
  createFolderStructure,
  saveJsonData,
  savePageAsHtml,
  printSuccessSummary,
  generateB2FolderPath,
} = require("../utils/file");
const { uploadFolderToB2 } = require("../utils/b2-upload");
const { createTimer, logInfo, logError } = require("../utils/logger");
const {
  insertScrapeRun,
  updateScrapeRunStatus,
  insertMembers,
} = require("../utils/db-operations");
const { testConnection } = require("../config/database");

/**
 * Extract CSRF token from the page
 * @param {Page} page - Playwright page instance
 * @returns {Promise<string|null>} CSRF token or null if not found
 */
async function extractCsrfToken(page) {
  try {
    // Wait a bit to ensure page is fully loaded
    await page.waitForTimeout(1000);

    // Try to get token from page sources
    const token = await page.evaluate(() => {
      // Method 1: Check all script tags for _token pattern
      const scripts = document.querySelectorAll("script");
      for (const script of scripts) {
        const content = script.textContent || "";

        // Search for common token patterns in scripts
        const patterns = [
          /_token\s*[=:]\s*["']([^"']+)["']/,
          /csrfToken\s*[=:]\s*["']([^"']+)["']/,
          /csrf[_-]?token\s*[=:]\s*["']([^"']+)["']/i,
          /"_token"\s*:\s*"([^"]+)"/,
          /'_token'\s*:\s*'([^']+)'/,
        ];

        for (const pattern of patterns) {
          const match = content.match(pattern);
          if (match && match[1]) {
            return match[1];
          }
        }
      }

      // Method 2: Try meta tag with name="csrf-token"
      const metaTag = document.querySelector('meta[name="csrf-token"]');
      if (metaTag) {
        const content = metaTag.getAttribute("content");
        if (content) return content;
      }

      // Method 3: Try hidden input field
      const inputField = document.querySelector('input[name="_token"]');
      if (inputField && inputField.value) {
        return inputField.value;
      }

      // Method 4: Try window object
      if (typeof window._token !== "undefined" && window._token) {
        return window._token;
      }

      // Method 5: Try Laravel.csrfToken
      if (typeof window.Laravel !== "undefined" && window.Laravel.csrfToken) {
        return window.Laravel.csrfToken;
      }

      return null;
    });

    if (token) {
      console.log(`     🔑 CSRF token extracted: ${token.substring(0, 20)}...`);
      return token;
    } else {
      console.log(`     ⚠️  CSRF token not found, continuing without it`);
      return null;
    }
  } catch (error) {
    console.log(`     ⚠️  Error extracting token: ${error.message}`);
    return null;
  }
}

/**
 * Fetch data from member endpoint
 * @param {Page} page - Playwright page instance
 * @param {string} dateString - Date string for API query
 * @returns {Promise<Object>} Member data
 */
async function fetchMemberData(page, dateString) {
  printSeparator();
  console.log("📊 Fetching member data from API endpoint...");
  console.log(`\n   → ${MEMBER_ENDPOINT.description}`);
  console.log(`     URL: ${MEMBER_ENDPOINT.url}`);

  // Extract CSRF token from the page (may or may not be needed)
  const csrfToken = await extractCsrfToken(page);

  // Use the correct payload format for member API
  const requestBody = {
    username: "",
    vendor: "",
    product: "",
    status: "1", // "1" for active members
    date_from: dateString,
    date_to: dateString,
    limit: "50",
    start: "0",
    sort: "",
    order: "",
  };

  // Add token if found
  if (csrfToken) {
    requestBody._token = csrfToken;
    console.log(`     🔑 Using CSRF token in request`);
  } else {
    console.log(`     ⚠️  No CSRF token - trying request without it`);
  }

  console.log(
    `     📋 Request parameters: date_from=${dateString}, date_to=${dateString}, limit=20`
  );

  const apiResponse = await fetchApiData(
    page,
    MEMBER_ENDPOINT.url,
    requestBody
  );

  if (apiResponse.error) {
    console.log(`     ❌ Failed with status ${apiResponse.status}`);

    // If it's a 500 error with HTML response, the API might be down or URL is wrong
    if (apiResponse.response && apiResponse.response.includes("<!DOCTYPE")) {
      console.log(
        `     ⚠️  Received HTML response instead of JSON - possible API error or wrong endpoint`
      );
    }

    return { [MEMBER_ENDPOINT.name]: { error: true, ...apiResponse } };
  } else {
    const rowCount = apiResponse.rows ? apiResponse.rows.length : 0;
    console.log(`     ✅ Success: ${rowCount} records`);
    return { [MEMBER_ENDPOINT.name]: apiResponse };
  }
}

/**
 * Main function to scrape member reports
 * @param {Object} options - Optional execution context for parallel mode
 * @param {Browser} options.browser - Existing browser instance (for parallel execution)
 * @param {Page} options.page - Existing page instance (for parallel execution)
 * @param {boolean} options.dbConnected - DB connection status (for parallel execution)
 * @param {boolean} options.sharedSession - Whether using shared login session
 * @returns {Promise<Object>} Result with success status and file paths
 */
async function scrapeMemberReport(options = {}) {
  const mainTimer = createTimer("Member Report Scraper");
  mainTimer.start();

  const isParallel = options.sharedSession || false;
  let browser = options.browser;
  let page = options.page;
  let dbConnected = options.dbConnected;
  let runId;
  const today = getTodayDate();

  try {
    // Test database connection (only if not provided)
    if (dbConnected === undefined) {
      printSeparator();
      console.log("🗄️  Testing database connection...");
      dbConnected = await testConnection();
      if (!dbConnected) {
        console.log(
          "⚠️  Warning: Database connection failed. Will continue without DB save."
        );
      }
    }

    // Launch browser only if not provided (standalone mode)
    if (!browser) {
      const browserTimer = createTimer("Browser Launch");
      browserTimer.start();
      browser = await launchBrowser();
      page = await browser.newPage();
      browserTimer.end();
    }

    const runTimestamp = generateTimestamp();
    const interval = getMinuteInterval();
    runId = runTimestamp;
    console.log(`⏰ Run timestamp: ${runTimestamp}`);
    console.log(`📊 1-minute interval: ${interval} of 1439`);

    // Insert initial scrape run record
    if (dbConnected) {
      await insertScrapeRun({
        runId: runTimestamp,
        scrapeType: "member",
        scrapeDate: today,
        scrapeIntervalNumber: parseInt(interval),
        status: "pending",
        startedAt: new Date().toISOString(),
      });
    }

    // Step 1: Login (only if not in shared session mode)
    if (!isParallel) {
      const loginTimer = createTimer("Login");
      loginTimer.start();
      await performLogin(page);
      loginTimer.end();
    } else {
      console.log("🔐 Using shared login session (parallel mode)");
    }

    // Step 2: Setup folder structure
    console.log(`📅 Using date range: ${today} to ${today}`);
    const { dateFolderName, runFolderName, runFolderPath } =
      createFolderStructure("member", today, runTimestamp, interval);

    // Step 3: Navigate to member page
    printSeparator();
    console.log("🎯 Navigating to member report page");
    const navTimer = createTimer("Page Navigation");
    navTimer.start();
    await navigateToPage(page, MEMBER_URL);
    navTimer.end();

    // Wait for page JavaScript to fully render UI elements
    console.log("⏳ Waiting for page elements to load...");
    await page.waitForTimeout(3000); // Increased from 1000ms to 3000ms

    // Step 3.5: Click Today button (+0D) and trigger search
    console.log("📅 Clicking 'Today' (+0D) button...");
    try {
      const todayClicked = await page.evaluate(() => {
        // Find the +0D link that calls doChangeDate
        const links = Array.from(document.querySelectorAll("a"));
        const todayLink = links.find(
          (link) =>
            link.textContent?.trim() === "+0D" &&
            link.getAttribute("onclick")?.includes("doChangeDate")
        );
        if (todayLink) {
          todayLink.click();
          return true;
        }
        return false;
      });

      if (todayClicked) {
        console.log("     ✅ Clicked '+0D' button");
        await page.waitForTimeout(500);
      } else {
        console.log("     ❌ '+0D' button not found - SESSION EXPIRED");
        throw new Error(
          "SESSION_EXPIRED: '+0D' button not found. Session may have expired."
        );
      }

      // Click search button to apply filters
      console.log("🔍 Clicking search button...");
      const searchButtonClicked = await page.evaluate(() => {
        const searchBtn = document.querySelector("#searchBtn");
        if (searchBtn) {
          searchBtn.click();
          return true;
        }
        return false;
      });

      if (searchButtonClicked) {
        console.log("     ✅ Search button clicked");
        await page.waitForTimeout(2000); // Wait for data to load
      } else {
        console.log("     ❌ Search button not found - SESSION EXPIRED");
        throw new Error(
          "SESSION_EXPIRED: Search button not found. Session may have expired."
        );
      }
    } catch (error) {
      // Re-throw SESSION_EXPIRED errors to stop execution
      if (error.message && error.message.includes("SESSION_EXPIRED")) {
        console.log(`     ⚠️  ${error.message}`);
        throw error; // Stop scraper immediately
      }
      console.log(`     ⚠️  Error with date filter: ${error.message}`);
    }

    printSeparator();
    console.log("📸 Fetching API data and capturing page");

    // Step 4: Fetch member data
    const apiTimer = createTimer("API Data Fetching");
    apiTimer.start();
    const memberData = await fetchMemberData(page, today);
    apiTimer.end();

    // Step 5: Save JSON data
    const jsonFilename = `member-${today}-${runTimestamp}_${interval}.json`;
    saveJsonData(memberData, runFolderPath, jsonFilename);

    // Step 6: Capture HTML page
    const htmlTimer = createTimer("HTML Page Save");
    htmlTimer.start();
    const htmlFilename = `member-${today}-${runTimestamp}_${interval}.html`;
    await savePageAsHtml(page, runFolderPath, htmlFilename);
    htmlTimer.end();

    // Step 7: Save data to database
    if (dbConnected) {
      const dbTimer = createTimer("Database Save");
      dbTimer.start();
      printSeparator();
      console.log("💾 Saving data to database...");

      try {
        if (memberData && memberData.rows) {
          const memberCount = await insertMembers(
            runTimestamp,
            today,
            memberData.rows
          );
          console.log(`   ✅ Saved ${memberCount} member records`);
        }

        dbTimer.end();
      } catch (dbError) {
        logError("Database save failed", dbError);
        console.log(
          "   ⚠️  Warning: Database save failed, but files were saved locally"
        );
      }
    }

    // Step 8: Print success summary
    printSuccessSummary(
      "Member",
      dateFolderName,
      runFolderName,
      jsonFilename,
      htmlFilename
    );

    // Step 9: Upload to B2 if enabled
    let uploadResult = null;
    if (CONFIG.B2.ENABLED) {
      const uploadTimer = createTimer("B2 Upload");
      uploadTimer.start();

      const b2Config = {
        applicationKeyId: CONFIG.B2.APPLICATION_KEY_ID,
        applicationKey: CONFIG.B2.APPLICATION_KEY,
        bucketId: CONFIG.B2.BUCKET_ID,
        bucketName: CONFIG.B2.BUCKET_NAME,
      };

      // Generate new B2 folder path: YYYY/MM/DD/1m/member/
      const b2Prefix = `${CONFIG.B2.FOLDER_PREFIX}${generateB2FolderPath(
        today,
        "member"
      )}`;
      uploadResult = await uploadFolderToB2(b2Config, runFolderPath, b2Prefix);
      uploadTimer.end();
    }

    // Step 10: Update scrape run status to success
    if (dbConnected) {
      await updateScrapeRunStatus(runTimestamp, "success");
      const duration = mainTimer.getDuration();
      await insertScrapeRun({
        runId: runTimestamp,
        scrapeType: "member",
        scrapeDate: today,
        scrapeIntervalNumber: parseInt(interval),
        status: "success",
        jsonFilename,
        pdfFilename: htmlFilename, // Store HTML filename in pdfFilename field
        folderPath: runFolderPath,
        b2Uploaded: uploadResult?.success || false,
        b2Prefix: uploadResult?.success
          ? `${CONFIG.B2.FOLDER_PREFIX}${generateB2FolderPath(today, "member")}`
          : null,
        startedAt: new Date(Date.now() - duration).toISOString(),
        completedAt: new Date().toISOString(),
      });
    }

    mainTimer.end();

    return {
      success: true,
      folder: `${dateFolderName}/${runFolderName}`,
      files: { json: jsonFilename, html: htmlFilename },
      upload: uploadResult,
    };
  } catch (error) {
    console.error("❌ Error occurred:", error.message);
    console.error("Stack trace:", error.stack);
    logError("Member scraper failed", error);

    // Update scrape run status to failed
    if (runId) {
      try {
        await updateScrapeRunStatus(runId, "failed", error.message);
      } catch (dbError) {
        logError("Failed to update scrape run status", dbError);
      }
    }

    mainTimer.end();
    return { success: false, error: error.message };
  } finally {
    // Only close browser if we created it (standalone mode)
    if (browser && !isParallel) {
      await browser.close();
    }
  }
}

module.exports = {
  scrapeMemberReport,
  fetchMemberData,
  extractCsrfToken,
};
