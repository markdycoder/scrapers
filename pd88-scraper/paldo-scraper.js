const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

(async () => {
  let browser;
  try {
    console.log("🚀 Launching browser...");
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();

    // Generate run timestamp at the start for folder naming
    const runTimestamp = new Date().toISOString().replace(/[:.]/g, "-");
    console.log(`⏰ Run timestamp: ${runTimestamp}`);

    // Navigate to login page
    console.log("🔗 Navigating to login page...");
    await page.goto("https://pd888.nigaxo.com/login");
    await page.waitForTimeout(2000);

    // Fill login credentials
    console.log("🔐 Filling login credentials...");
    await page.fill('input[name="username"]', "datascraper");
    await page.fill('input[name="password"]', "superdata");

    // Submit login
    console.log("👆 Clicking login button...");
    await page.click('button[type="submit"]');
    await page.waitForTimeout(5000);

    console.log("✅ Logged in successfully!");

    // Navigate to reports page to establish proper context
    console.log("🔄 Navigating to reports page...");
    await page.goto("https://pd888.nigaxo.com/report/summary-new");
    await page.waitForTimeout(3000);

    // Get today's date in YYYY-MM-DD format
    const today = new Date().toISOString().split("T")[0];
    console.log(`📅 Using date range: ${today} to ${today}`);

    // Define the API endpoints to scrape
    const endpoints = [
      {
        url: "https://pd888.vobaka.com/api/report/summary-transaction",
        name: "transactionSummary",
        description: "Transaction Summary",
      },
      {
        url: "https://pd888.vobaka.com/api/report/summary-bonus",
        name: "bonusSummary",
        description: "Bonus Summary",
      },
      {
        url: "https://pd888.vobaka.com/api/report/summary-winlose",
        name: "winloseSummary",
        description: "Win/Loss Summary",
      },
    ];

    // Object to store all API responses
    const allSummaries = {};

    // Fetch data from all endpoints
    for (const endpoint of endpoints) {
      console.log(`\n${"=".repeat(50)}`);
      console.log(`📊 Fetching ${endpoint.description}...`);
      console.log(`🔗 Endpoint: ${endpoint.url}`);

      const apiResponse = await page.evaluate(
        async (params) => {
          try {
            const response = await fetch(params.apiUrl, {
              method: "POST",
              headers: {
                Accept: "application/json, text/javascript, */*; q=0.01",
                "Content-Type":
                  "application/x-www-form-urlencoded; charset=UTF-8",
                "X-API-Key": "ZwZykNvUs7q5rj4QTJjE5fCtYH38SF7j",
                Origin: "https://pd888.nigaxo.com",
                Referer: "https://pd888.nigaxo.com/",
                "User-Agent": navigator.userAgent,
              },
              body: `website=0&currency=PHP&date_from=${params.dateString}&date_to=${params.dateString}&sort=&order=`,
            });

            console.log("📡 Response status:", response.status);

            if (!response.ok) {
              const errorText = await response.text();
              console.log("❌ Error response:", errorText);
              return {
                error: true,
                status: response.status,
                statusText: response.statusText,
                response: errorText,
              };
            }

            const text = await response.text();
            console.log("📄 Response length:", text.length);

            try {
              const parsed = JSON.parse(text);
              console.log("✅ Successfully parsed JSON response");

              // Log details about the structure
              if (parsed.rows) {
                console.log("📋 Found", parsed.rows.length, "records");
              }

              return parsed;
            } catch (e) {
              console.log("❌ Failed to parse JSON:", e.message);
              return { raw_response: text, parse_error: e.message };
            }
          } catch (fetchError) {
            console.log("❌ Fetch error:", fetchError.message);
            return { error: true, fetch_error: fetchError.message };
          }
        },
        { apiUrl: endpoint.url, dateString: today }
      );

      if (apiResponse.error) {
        console.log(`❌ ${endpoint.description} request failed:`, apiResponse);
        allSummaries[endpoint.name] = { error: true, ...apiResponse };
      } else {
        console.log(`✅ ${endpoint.description} request successful!`);
        if (apiResponse.rows) {
          console.log(`📋 Total rows: ${apiResponse.rows.length}`);
        }
        // Store the response in the combined object
        allSummaries[endpoint.name] = apiResponse;
      }

      // Wait a bit between requests to avoid rate limiting
      await page.waitForTimeout(1000);
    }

    console.log(`\n${"=".repeat(50)}`);
    console.log("🎉 All reports processed successfully!");

    // Save all summaries to a single JSON file
    console.log(`\n${"=".repeat(50)}`);
    console.log("� Saving combined summary data...");

    // Create folder structure: summary-YYYY-MM-DD/summary-timestamp/
    const dateFolderName = `summary-${today}`;
    const runFolderName = `summary-${runTimestamp}`;
    const dateFolderPath = path.join(__dirname, dateFolderName);
    const runFolderPath = path.join(dateFolderPath, runFolderName);

    // Create directories if they don't exist
    if (!fs.existsSync(runFolderPath)) {
      fs.mkdirSync(runFolderPath, { recursive: true });
      console.log(`� Created folder: ${dateFolderName}/${runFolderName}`);
    }

    // Create combined JSON filename
    const jsonFilename = `summary-${runTimestamp}.json`;
    const jsonPath = path.join(runFolderPath, jsonFilename);

    // Write combined data as JSON with pretty formatting
    fs.writeFileSync(jsonPath, JSON.stringify(allSummaries, null, 2), "utf8");

    console.log(
      `✅ Combined data saved to JSON: ${dateFolderName}/${runFolderName}/${jsonFilename}`
    );
    console.log(`📁 File location: ${jsonPath}`);
    console.log(`📊 Summary keys: ${Object.keys(allSummaries).join(", ")}`);

    // Take screenshot and save as PDF
    console.log(`\n${"=".repeat(50)}`);
    console.log("📸 Taking screenshot of summary page...");

    // Make sure we're on the summary page
    await page.goto("https://pd888.nigaxo.com/report/summary-new");

    // Set viewport to a larger size to capture more content
    await page.setViewportSize({ width: 1280, height: 670 });
    console.log("🖥️ Set browser to fullscreen size (1280x670)");

    // Wait for page to fully load and render
    await page.waitForTimeout(5000);

    // Generate PDF filename
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const pdfFilename = `summary-page-${timestamp}.pdf`;
    const pdfPath = path.join(runFolderPath, pdfFilename);

    // Save page as PDF with fullscreen dimensions
    await page.pdf({
      path: pdfPath,
      format: "A3", // Changed to A3 for more space
      landscape: true, // Landscape orientation for wider content
      printBackground: true,
      margin: {
        top: "10px",
        right: "10px",
        bottom: "10px",
        left: "10px",
      },
    });

    console.log(
      `✅ Screenshot saved as PDF: ${dateFolderName}/${runFolderName}/${pdfFilename}`
    );
    console.log(`📁 PDF location: ${pdfPath}`);

    console.log(`\n${"=".repeat(50)}`);
    console.log("🎉 All tasks completed successfully!");
    console.log(`📂 Output folder: ${dateFolderName}/${runFolderName}/`);
    console.log(`   - ${jsonFilename}`);
    console.log(`   - ${pdfFilename}`);
  } catch (error) {
    console.error("❌ Error occurred:", error.message);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
})();
