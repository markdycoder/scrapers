import { chromium } from "playwright";
import dotenv from "dotenv";
import { subDays, format } from "date-fns";
import { writeFile, mkdir, appendFile, readFile } from "fs/promises";
import { existsSync } from "fs";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { readFile as readFileSync } from "fs/promises";
import { initDatabase, saveAgentWinloss, closeDatabase } from "./database.js";

// Load environment variables
dotenv.config();

// Log file setup
const LOG_FILE = "scraper.log";

/**
 * Log message with timestamp to both console and file
 */
async function log(message) {
  const timestamp = format(new Date(), "yyyy-MM-dd HH:mm:ss");
  const logMessage = `[${timestamp}] ${message}`;
  console.log(logMessage);
  try {
    await appendFile(LOG_FILE, logMessage + "\n");
  } catch (e) {
    // Ignore file write errors during logging
  }
}

/**
 * Save session cookies to file
 */
async function saveCookies(context) {
  try {
    const cookies = await context.cookies();
    await writeFile("session-cookies.json", JSON.stringify(cookies, null, 2));
    await log(`🍪 Session cookies saved to session-cookies.json`);
  } catch (e) {
    await log(`⚠️  Failed to save cookies: ${e.message}`);
  }
}

/**
 * Load session cookies from file
 */
async function loadCookies(context) {
  try {
    if (!existsSync("session-cookies.json")) {
      await log(`ℹ️  No saved session cookies found`);
      return false;
    }
    const cookiesJson = await readFile("session-cookies.json", "utf-8");
    const cookies = JSON.parse(cookiesJson);
    await context.addCookies(cookies);
    await log(`🍪 Loaded ${cookies.length} session cookies`);
    return true;
  } catch (e) {
    await log(`⚠️  Failed to load cookies: ${e.message}`);
    return false;
  }
}

/**
 * Check if session is still valid by navigating to dashboard
 */
async function isSessionValid(page, CONFIG) {
  try {
    await log("🔍 Validating existing session...");
    const dashboardUrl = CONFIG.loginUrl.replace("/login", "/dashboard");
    await page.goto(dashboardUrl, {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });

    // Wait a moment for potential redirects
    await page.waitForTimeout(1000);

    const currentUrl = page.url();
    const isValid = !currentUrl.includes("/login");

    if (isValid) {
      await log("✅ Session is still valid, skipping login");
    } else {
      await log("⚠️  Session expired, need to login");
    }

    return isValid;
  } catch (e) {
    await log(`⚠️  Session validation failed: ${e.message}`);
    return false;
  }
}

/**
 * Get configuration from environment variables
 */
function getConfig() {
  const config = {
    loginUrl: process.env.LOGIN_URL,
    username: process.env.LOGIN_USERNAME,
    password: process.env.LOGIN_PASSWORD,
    apiEndpoint: process.env.API_ENDPOINT,
    proxy: {
      server: process.env.PROXY_SERVER
        ? `http://${process.env.PROXY_SERVER}`
        : null,
      username: process.env.PROXY_USERNAME,
      password: process.env.PROXY_PASSWORD,
    },
  };

  // Validate required config
  if (!config.loginUrl || !config.username || !config.password) {
    throw new Error(
      `Missing configuration. Please check your .env file for LOGIN_URL, LOGIN_USERNAME, and LOGIN_PASSWORD.`
    );
  }

  return config;
}

/**
 * Parse command-line arguments for date range
 */
function parseArguments() {
  const args = process.argv.slice(2);
  const dateFrom = args
    .find((arg) => arg.startsWith("--date-from="))
    ?.split("=")[1];
  const dateTo = args
    .find((arg) => arg.startsWith("--date-to="))
    ?.split("=")[1];
  const interval = args
    .find((arg) => arg.startsWith("--interval="))
    ?.split("=")[1];

  const defaultDateTo = new Date();
  const defaultDateFrom = new Date();

  return {
    dateFrom: dateFrom || format(defaultDateFrom, "yyyy-MM-dd"),
    dateTo: dateTo || format(defaultDateTo, "yyyy-MM-dd"),
    interval: interval || "manual", // manual, 1hr, 10m, daily, etc.
  };
}

/**
 * Launch browser instance
 */
async function launchBrowser(CONFIG) {
  await log("🚀 Launching browser...");

  const launchOptions = {
    headless: true, // MUST be false for bot detection bypass
    args: [
      "--disable-blink-features=AutomationControlled",
      "--disable-features=IsolateOrigins,site-per-process",
      "--disable-site-isolation-trials",
      "--disable-web-security",
      "--disable-features=BlockInsecurePrivateNetworkRequests",
      "--disable-features=Autofill",
      "--disable-features=PasswordManager",
      "--disable-save-password-bubble",
      "--password-store=basic",
    ],
  };

  // Add proxy if configured
  if (CONFIG.proxy.server) {
    launchOptions.proxy = CONFIG.proxy;
    await log(`🔀 Using proxy: ${CONFIG.proxy.server}`);
  }

  const browser = await chromium.launch(launchOptions);
  return browser;
}

/**
 * Perform login to the application
 */
async function performLogin(page, CONFIG) {
  await log("🔗 Navigating to login page...");
  await page.goto(CONFIG.loginUrl, {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });

  await log("⏳ Waiting for login page to fully load...");
  try {
    await page.waitForLoadState("networkidle", { timeout: 10000 });
  } catch (error) {
    await log("ℹ️  Network activity still ongoing, proceeding anyway");
  }

  // Take screenshot for debugging
  await page.screenshot({
    path: "before_login.png",
    fullPage: true,
  });
  await log("📸 Screenshot saved: before_login.png");

  // Check page state
  const pageTitle = await page.title();
  const pageUrl = page.url();
  await log(`Page title: "${pageTitle}"`);
  await log(`Page URL: ${pageUrl}`);

  // Wait for form elements
  await page.waitForSelector('input[name="username"]', { timeout: 10000 });
  await page.waitForSelector('input[name="password"]', { timeout: 10000 });

  await log("🔐 Filling and submitting login...");

  // Fill form fields
  await page.fill('input[name="username"]', CONFIG.username);
  await page.fill('input[name="password"]', CONFIG.password);

  // Verify values were set correctly
  const usernameValue = await page.inputValue('input[name="username"]');
  await log(`Username filled: ${usernameValue.length} characters`);

  // Click submit button with navigation wait
  await log("👆 Clicking login button...");
  try {
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 45000 }),
      page.click('button[type="submit"]'),
    ]);
  } catch (error) {
    await log("⚠️  Navigation timeout, checking current state...");
  }

  // Brief wait for page to stabilize
  await page.waitForTimeout(1000);

  // Take screenshot after login
  await page.screenshot({
    path: "after_login.png",
    fullPage: true,
  });
  await log("📸 Screenshot saved: after_login.png");

  // Verify we're not still on login page
  const finalUrl = page.url();
  await log(`Current URL: ${finalUrl}`);

  if (finalUrl.includes("/login")) {
    // Check for error messages on the page
    const pageContent = await page.evaluate(() => {
      const body = document.body.innerText;

      if (body.includes("page expired") || body.includes("Page Expired")) {
        return "Page Expired (CSRF token issue - try reloading)";
      }
      if (
        body.includes("The username must be") ||
        body.includes("validation")
      ) {
        return body.substring(0, 200);
      }
      if (
        body.includes("credentials do not match") ||
        body.includes("invalid")
      ) {
        return "Invalid credentials";
      }

      const alertEl = document.querySelector(
        ".alert-danger, .alert-error, .error-message, .invalid-feedback, .text-danger"
      );
      if (alertEl) return alertEl.textContent.trim();

      return `Page still shows login form. Page text preview: ${body.substring(
        0,
        300
      )}`;
    });
    throw new Error(`Login failed: ${pageContent}`);
  }

  await log(`✅ Logged in successfully! Current URL: ${finalUrl}`);
}

/**
 * Extract CSRF token from the authenticated page
 */
async function extractToken(page, targetPagePath = "/agent/winloss-new") {
  await log("🔍 Extracting CSRF token...");

  // Navigate to target page to get token
  const baseUrl = page.url().split("/").slice(0, 3).join("/");
  const targetUrl = baseUrl + targetPagePath;

  await page.goto(targetUrl, {
    waitUntil: "networkidle",
  });

  // Wait for page to load fully
  await page.waitForTimeout(2000);

  // Try to extract token from various sources
  const token = await page.evaluate(() => {
    // Method 1: Check meta tag (most common in Laravel)
    const metaToken = document
      .querySelector('meta[name="csrf-token"]')
      ?.getAttribute("content");
    if (metaToken) {
      console.log("Found token in meta tag");
      return metaToken;
    }

    // Method 2: Check hidden input fields
    const inputToken = document.querySelector('input[name="_token"]')?.value;
    if (inputToken) {
      console.log("Found token in hidden input");
      return inputToken;
    }

    // Method 3: Check window/global variables
    if (typeof _token !== "undefined") return _token;
    if (typeof window._token !== "undefined") return window._token;
    if (typeof window.csrfToken !== "undefined") return window.csrfToken;
    if (typeof Laravel !== "undefined" && Laravel.csrfToken)
      return Laravel.csrfToken;

    // Method 4: Search for any form with _token
    const allForms = document.querySelectorAll('form input[name="_token"]');
    for (const input of allForms) {
      if (input.value) return input.value;
    }

    return null;
  });

  if (token) {
    await log(`✓ Token extracted: ${token.substring(0, 20)}...`);
    return token;
  }

  // Try to find any token-like strings in the page source
  const debugInfo = await page.evaluate(() => {
    const html = document.documentElement.outerHTML;
    const csrfMatch = html.match(
      /csrf[-_]?token['":\s]+['"]?([a-zA-Z0-9]{20,})/i
    );
    const tokenMatch = html.match(/_token['":\s]+['"]?([a-zA-Z0-9]{20,})/i);

    return {
      title: document.title,
      url: window.location.href,
      csrfMatch: csrfMatch ? csrfMatch[1] : null,
      tokenMatch: tokenMatch ? tokenMatch[1] : null,
    };
  });

  await log(`Page: ${debugInfo.title} at ${debugInfo.url}`);
  if (debugInfo.csrfMatch)
    await log(
      `✓ Found csrf pattern: ${debugInfo.csrfMatch.substring(0, 20)}...`
    );
  if (debugInfo.tokenMatch)
    await log(
      `✓ Found _token pattern: ${debugInfo.tokenMatch.substring(0, 20)}...`
    );

  // Return any found token from pattern matching
  if (debugInfo.csrfMatch) return debugInfo.csrfMatch;
  if (debugInfo.tokenMatch) return debugInfo.tokenMatch;

  throw new Error("Failed to extract CSRF token from page");
}

/**
 * Fetch agent winloss data from API
 */
async function fetchAgentWinlossData(page, token, dateFrom, dateTo, CONFIG) {
  await log(`📊 Fetching agent winloss data from ${dateFrom} to ${dateTo}...`);

  // Ensure API endpoint ends with /data
  let apiUrl =
    CONFIG.apiEndpoint || "https://yume.nigaxo.com/agent/winloss-new/data";
  if (!apiUrl.endsWith("/data")) {
    apiUrl += "/data";
  }

  const payload = {
    agent: "",
    date_from: dateFrom,
    date_to: dateTo,
    limit: NaN,
    start: NaN,
    sort: "",
    order: "",
    _token: token,
  };

  await log(`🌐 Making API request to: ${apiUrl}`);

  // Set up network listener to track when the request completes
  let requestComplete = false;
  page.on("response", async (response) => {
    if (response.url().includes("/agent/winloss-new/data")) {
      requestComplete = true;
      await log("✅ Detected winloss data response");
    }
  });

  const response = await page.evaluate(
    async ({ url, data }) => {
      const formData = new URLSearchParams();
      for (const [key, value] of Object.entries(data)) {
        formData.append(key, value);
      }

      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: formData.toString(),
      });

      return {
        status: res.status,
        data: await res.json(),
      };
    },
    { url: apiUrl, data: payload }
  );

  if (response.status !== 200) {
    throw new Error(`API request failed with status ${response.status}`);
  }

  await log(`✅ Received ${response.data.total} agent records`);
  await log(`📈 Total agents: ${response.data.rows.length}`);

  return response.data;
}

/**
 * Strip HTML tags from string
 */
function stripHtml(html) {
  // Extract text from anchor tags
  const match = html.match(/>([^<]+)<\/a>/);
  return match ? match[1] : html.replace(/<[^>]*>/g, "");
}

/**
 * Capture actual HTML from the page
 */
async function capturePageHtml(page, expectedRowCount) {
  await log("📸 Capturing actual page HTML...");

  // Wait for the table to be populated with data
  await log(`⏳ Waiting for ${expectedRowCount} rows to render...`);

  try {
    // First wait for at least one row to appear in the main data view
    await page.waitForSelector(
      ".datagrid-view2 .datagrid-body tr.datagrid-row",
      {
        timeout: 3000,
      }
    );

    // Wait for the datagrid body to contain the expected number of rows
    // Use datagrid-view2 which contains the actual data (not row numbers)
    await page.waitForFunction(
      (count) => {
        const rows = document.querySelectorAll(
          ".datagrid-view2 .datagrid-body tr.datagrid-row"
        );
        return rows.length >= count;
      },
      { timeout: 5000 },
      expectedRowCount
    );

    await log(`✅ Found ${expectedRowCount} rows in table`);

    // Small wait to ensure everything is rendered
    await page.waitForTimeout(500);
  } catch (e) {
    await log(`⚠️  Warning: Could not verify all rows rendered: ${e.message}`);

    // Check what we actually have
    const actualCount = await page.evaluate(() => {
      return document.querySelectorAll(
        ".datagrid-view2 .datagrid-body tr.datagrid-row"
      ).length;
    });

    await log(
      `⚠️  Found ${actualCount} rows instead of expected ${expectedRowCount}`
    );
    await log(`⏳ Waiting 1 second more...`);
    await page.waitForTimeout(1000);
  }

  // Get the full page HTML
  const html = await page.content();

  // Inject CSS to fix offline rendering issues (negative margins, hidden rows)
  const fixedHtml = html.replace(
    "</head>",
    `<style>
      /* Fix for offline viewing - ensure table rows are visible */
      .datagrid-body {
        margin-top: 0 !important;
        overflow: visible !important;
      }
      .datagrid-body-inner {
        margin-top: 0 !important;
      }
      .datagrid-btable {
        margin-top: 0 !important;
      }
      /* Ensure proper spacing */
      .datagrid-row {
        display: table-row !important;
        visibility: visible !important;
      }
    </style>
  </head>`
  );

  await log("✅ Page HTML captured with offline rendering fixes");
  return fixedHtml;
}

/**
 * Generate HTML report from agent winloss data (DEPRECATED - keeping for reference)
 */
function generateHtmlReport_OLD(data, dateFrom, dateTo) {
  const timestamp = format(new Date(), "yyyy-MM-dd HH:mm:ss");

  let html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Agent Winloss - ${dateFrom}</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.10.0/font/bootstrap-icons.css" rel="stylesheet">
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            background: #f8f9fa;
            font-size: 14px;
        }
        .navbar {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            box-shadow: 0 2px 4px rgba(0,0,0,.08);
        }
        .page-header {
            background: white;
            padding: 20px;
            margin-bottom: 20px;
            border-radius: 8px;
            box-shadow: 0 1px 3px rgba(0,0,0,.08);
        }
        .page-header h1 {
            font-size: 24px;
            font-weight: 600;
            color: #2d3748;
            margin: 0;
        }
        .page-header .breadcrumb {
            font-size: 13px;
            margin: 5px 0 0 0;
            padding: 0;
            background: none;
        }
        .stats-card {
            background: white;
            border-radius: 8px;
            padding: 20px;
            margin-bottom: 20px;
            box-shadow: 0 1px 3px rgba(0,0,0,.08);
            border-left: 4px solid;
            transition: transform 0.2s;
        }
        .stats-card:hover {
            transform: translateY(-2px);
            box-shadow: 0 4px 12px rgba(0,0,0,.15);
        }
        .stats-card .icon {
            width: 48px;
            height: 48px;
            border-radius: 8px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 24px;
            margin-bottom: 12px;
        }
        .stats-card.primary { border-left-color: #667eea; }
        .stats-card.primary .icon { background: #eef2ff; color: #667eea; }
        .stats-card.success { border-left-color: #48bb78; }
        .stats-card.success .icon { background: #f0fff4; color: #48bb78; }
        .stats-card.danger { border-left-color: #f56565; }
        .stats-card.danger .icon { background: #fff5f5; color: #f56565; }
        .stats-card.warning { border-left-color: #ed8936; }
        .stats-card.warning .icon { background: #fffaf0; color: #ed8936; }
        .stats-card.info { border-left-color: #4299e1; }
        .stats-card.info .icon { background: #ebf8ff; color: #4299e1; }
        .stats-card .label {
            font-size: 12px;
            color: #718096;
            text-transform: uppercase;
            font-weight: 600;
            letter-spacing: 0.5px;
            margin-bottom: 4px;
        }
        .stats-card .value {
            font-size: 28px;
            font-weight: 700;
            color: #2d3748;
            line-height: 1;
        }
        .table-container {
            background: white;
            border-radius: 8px;
            box-shadow: 0 1px 3px rgba(0,0,0,.08);
            overflow: hidden;
        }
        .table-header {
            background: #f7fafc;
            padding: 15px 20px;
            border-bottom: 2px solid #e2e8f0;
        }
        .table-header h5 {
            margin: 0;
            font-size: 16px;
            font-weight: 600;
            color: #2d3748;
        }
        table {
            margin: 0;
            width: 100%;
        }
        thead th {
            background: #f7fafc;
            color: #4a5568;
            font-weight: 600;
            font-size: 12px;
            text-transform: uppercase;
            padding: 12px 16px;
            border-bottom: 2px solid #e2e8f0;
            white-space: nowrap;
        }
        tbody td {
            padding: 12px 16px;
            color: #2d3748;
            border-bottom: 1px solid #e2e8f0;
            font-size: 13px;
        }
        tbody tr:hover {
            background-color: #f7fafc;
        }
        tbody tr:last-child td {
            border-bottom: none;
        }
        tfoot td {
            background: #f7fafc;
            font-weight: 700;
            padding: 14px 16px;
            border-top: 2px solid #cbd5e0;
            color: #2d3748;
            font-size: 14px;
        }
        .text-success { color: #48bb78 !important; font-weight: 600; }
        .text-danger { color: #f56565 !important; font-weight: 600; }
        .badge {
            font-size: 11px;
            padding: 4px 8px;
            font-weight: 600;
        }
        .agent-name {
            font-weight: 600;
            color: #667eea;
        }
        .timestamp {
            font-size: 12px;
            color: #718096;
        }
    </style>
</head>
<body>
    <nav class="navbar navbar-dark">
        <div class="container-fluid">
            <span class="navbar-brand mb-0 h1">
                <i class="bi bi-speedometer2"></i> Yume Cash Console
            </span>
            <span class="text-white timestamp">
                <i class="bi bi-clock"></i> ${timestamp}
            </span>
        </div>
    </nav>
    
    <div class="container-fluid mt-4">
        <div class="page-header">
            <h1><i class="bi bi-graph-up"></i> Agent > Winloss Report</h1>
            <nav aria-label="breadcrumb">
                <ol class="breadcrumb">
                    <li class="breadcrumb-item">Agent</li>
                    <li class="breadcrumb-item active">Winloss</li>
                    <li class="breadcrumb-item active">${dateFrom} - ${dateTo}</li>
                </ol>
            </nav>
        </div>

        <div class="row">
            <div class="col-md-4 col-lg-2">
                <div class="stats-card primary">
                    <div class="icon"><i class="bi bi-people-fill"></i></div>
                    <div class="label">Total Agents</div>
                    <div class="value">${data.total}</div>
                </div>
            </div>
            <div class="col-md-4 col-lg-2">
                <div class="stats-card info">
                    <div class="icon"><i class="bi bi-person-check-fill"></i></div>
                    <div class="label">Active Members</div>
                    <div class="value">${data.footer[0]?.active || 0}</div>
                </div>
            </div>
            <div class="col-md-4 col-lg-3">
                <div class="stats-card success">
                    <div class="icon"><i class="bi bi-arrow-down-circle-fill"></i></div>
                    <div class="label">Total Deposit</div>
                    <div class="value text-success">₱${parseFloat(
                      data.footer[0]?.deposit || 0
                    ).toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                    })}</div>
                </div>
            </div>
            <div class="col-md-4 col-lg-2">
                <div class="stats-card danger">
                    <div class="icon"><i class="bi bi-arrow-up-circle-fill"></i></div>
                    <div class="label">Total Withdrawal</div>
                    <div class="value text-danger">₱${Math.abs(
                      parseFloat(data.footer[0]?.withdrawal || 0)
                    ).toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                    })}</div>
                </div>
            </div>
            <div class="col-md-4 col-lg-3">
                <div class="stats-card ${
                  data.footer[0]?.netpnl >= 0 ? "success" : "danger"
                }">
                    <div class="icon"><i class="bi bi-cash-stack"></i></div>
                    <div class="label">Net P&L</div>
                    <div class="value ${
                      data.footer[0]?.netpnl >= 0
                        ? "text-success"
                        : "text-danger"
                    }">₱${parseFloat(
    data.footer[0]?.netpnl || 0
  ).toLocaleString("en-US", { minimumFractionDigits: 2 })}</div>
                </div>
            </div>
        </div>

        <div class="table-container">
            <div class="table-header">
                <h5><i class="bi bi-table"></i> Agent Performance Details</h5>
            </div>
            <div class="table-responsive">
                <table class="table table-hover mb-0">
                    <thead>
                        <tr>
                            <th>Agent</th>
                            <th class="text-center">Register</th>
                            <th class="text-center">Active</th>
                            <th class="text-end">Deposit</th>
                            <th class="text-end">Withdrawal</th>
                            <th class="text-end">Valid Stake</th>
                            <th class="text-end">Winloss</th>
                            <th class="text-end">Net P&L</th>
                            <th class="text-end">Subtotal</th>
                        </tr>
                    </thead>
                    <tbody>
`;

  // Add data rows
  data.rows.forEach((row) => {
    const agentName = stripHtml(row.account);
    const netpnlClass =
      parseFloat(row.netpnl) >= 0 ? "text-success" : "text-danger";
    const winlossClass =
      parseFloat(row.winloss) >= 0 ? "text-success" : "text-danger";

    html += `                        <tr>
                            <td><span class="agent-name">${agentName}</span></td>
                            <td class="text-center">
                                ${
                                  row.register > 0
                                    ? `<span class="badge bg-success">${row.register}</span>`
                                    : row.register
                                }
                            </td>
                            <td class="text-center">
                                <span class="badge bg-info">${row.active}</span>
                            </td>
                            <td class="text-end text-success">₱${parseFloat(
                              row.deposit
                            ).toLocaleString("en-US", {
                              minimumFractionDigits: 2,
                            })}</td>
                            <td class="text-end text-danger">₱${Math.abs(
                              parseFloat(row.withdrawal)
                            ).toLocaleString("en-US", {
                              minimumFractionDigits: 2,
                            })}</td>
                            <td class="text-end">₱${parseFloat(
                              row.validstake
                            ).toLocaleString("en-US", {
                              minimumFractionDigits: 2,
                            })}</td>
                            <td class="text-end ${winlossClass}">₱${parseFloat(
      row.winloss
    ).toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
                            <td class="text-end ${netpnlClass}">₱${parseFloat(
      row.netpnl
    ).toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
                            <td class="text-end ${netpnlClass}">₱${parseFloat(
      row.subtotal
    ).toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
                        </tr>
`;
  });

  // Add footer row
  if (data.footer && data.footer.length > 0) {
    const footer = data.footer[0];
    const footerNetpnlClass =
      parseFloat(footer.netpnl) >= 0 ? "text-success" : "text-danger";
    const footerWinlossClass =
      parseFloat(footer.winloss) >= 0 ? "text-success" : "text-danger";

    html += `                    </tbody>
                    <tfoot>
                        <tr>
                            <td><i class="bi bi-calculator"></i> <strong>${
                              footer.account
                            }</strong></td>
                            <td class="text-center">${footer.register}</td>
                            <td class="text-center">${footer.active}</td>
                            <td class="text-end text-success">₱${parseFloat(
                              footer.deposit
                            ).toLocaleString("en-US", {
                              minimumFractionDigits: 2,
                            })}</td>
                            <td class="text-end text-danger">₱${Math.abs(
                              parseFloat(footer.withdrawal)
                            ).toLocaleString("en-US", {
                              minimumFractionDigits: 2,
                            })}</td>
                            <td class="text-end">₱${parseFloat(
                              footer.validstake
                            ).toLocaleString("en-US", {
                              minimumFractionDigits: 2,
                            })}</td>
                            <td class="text-end ${footerWinlossClass}">₱${parseFloat(
      footer.winloss
    ).toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
                            <td class="text-end ${footerNetpnlClass}">₱${parseFloat(
      footer.netpnl
    ).toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
                            <td class="text-end ${footerNetpnlClass}">₱${parseFloat(
      footer.subtotal
    ).toLocaleString("en-US", { minimumFractionDigits: 2 })}</td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        </div>
    </div>

    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>`;
  }

  return html;
}

/**
 * Upload file to Backblaze B2
 */
async function uploadToB2(filePath, fileContent) {
  // Check if B2 credentials are configured
  if (
    !process.env.B2_KEY_ID ||
    !process.env.B2_APPLICATION_KEY ||
    !process.env.B2_ENDPOINT ||
    !process.env.B2_BUCKET_NAME
  ) {
    await log("ℹ️  Backblaze B2 not configured, skipping upload");
    return false;
  }

  try {
    const s3Client = new S3Client({
      endpoint: `https://${process.env.B2_ENDPOINT}`,
      region: "us-west-004",
      credentials: {
        accessKeyId: process.env.B2_KEY_ID,
        secretAccessKey: process.env.B2_APPLICATION_KEY,
      },
    });

    // Extract the S3 key from the file path (output/2025-12-21/agent-winloss/2025-12-21-14-30.json)
    const s3Key = filePath.replace(/\\/g, "/"); // Normalize path separators

    const command = new PutObjectCommand({
      Bucket: process.env.B2_BUCKET_NAME,
      Key: s3Key,
      Body: fileContent,
      ContentType: filePath.endsWith(".json")
        ? "application/json"
        : "text/html",
    });

    await s3Client.send(command);
    await log(`☁️  Uploaded to B2: ${s3Key}`);
    return true;
  } catch (error) {
    await log(`⚠️  B2 upload failed: ${error.message}`);
    return false;
  }
}

/**
 * Save data to JSON and HTML files
 */
async function saveOutput(
  data,
  pageHtml,
  dateFrom,
  dateTo,
  interval = "manual"
) {
  const now = new Date();
  const year = format(now, "yyyy");
  const month = format(now, "MM");
  const day = format(now, "dd");
  const dateStr = format(now, "yyyy-MM-dd");
  const timeStr = format(now, "HH-mm");

  const baseDir = `output/${year}/${month}/${day}/agent-winloss/${interval}`;
  const jsonDir = `${baseDir}/json`;
  const htmlDir = `${baseDir}/html`;

  // Create output directories
  await mkdir(jsonDir, { recursive: true });
  await mkdir(htmlDir, { recursive: true });

  // Save JSON file
  const jsonFilename = `${jsonDir}/${dateStr}-${timeStr}.json`;
  const jsonContent = JSON.stringify(data, null, 2);
  await writeFile(jsonFilename, jsonContent);
  await log(`💾 JSON saved: ${jsonFilename}`);

  // Save actual page HTML
  const htmlFilename = `${htmlDir}/${dateStr}-${timeStr}.html`;
  await writeFile(htmlFilename, pageHtml);
  await log(`💾 HTML saved: ${htmlFilename}`);

  // Upload to Backblaze B2
  await uploadToB2(jsonFilename, jsonContent);
  await uploadToB2(htmlFilename, pageHtml);

  return { jsonFilename, htmlFilename };
}

/**
 * Main execution function
 */
async function main() {
  let browser;
  let context;
  const startTime = Date.now();

  try {
    await log("=== Starting Scraper ===");

    // Parse arguments and get configuration
    const { dateFrom, dateTo, interval } = parseArguments();
    const CONFIG = getConfig();

    await log(`Date range: ${dateFrom} to ${dateTo}`);

    // Test database connection if configured
    const db = initDatabase();
    if (db) {
      try {
        await log("🔍 Testing database connection...");
        const client = await db.connect();
        const result = await client.query("SELECT NOW()");
        client.release();
        await log(
          `✅ Database connected: ${process.env.DB_NAME}@${process.env.DB_HOST}`
        );
      } catch (dbError) {
        await log(`❌ Database connection failed: ${dbError.message}`);
        await log("❌ Cannot proceed without database connection");
        throw new Error(`Database connection failed: ${dbError.message}`);
      }
    }

    // Launch browser
    browser = await launchBrowser(CONFIG);
    context = await browser.newContext();

    const page = await context.newPage();

    // Try to load existing session cookies
    const cookiesLoaded = await loadCookies(context);

    // Check if session is still valid
    let sessionValid = false;
    if (cookiesLoaded) {
      sessionValid = await isSessionValid(page, CONFIG);
    }

    // Perform login if session is not valid
    if (!sessionValid) {
      await performLogin(page, CONFIG);
      await saveCookies(context);
    }

    // Navigate to the winloss page (it will auto-load with current date by default)
    await log("🌐 Navigating to agent winloss page...");
    const baseUrl = page.url().split("/").slice(0, 3).join("/");
    const targetUrl = baseUrl + "/agent/winloss-new";

    await page.goto(targetUrl, {
      waitUntil: "networkidle",
    });

    await log(`✅ Page loaded: ${targetUrl}`);

    // Wait for page to fully render
    await page.waitForTimeout(2000);

    // Extract CSRF token using comprehensive method
    const token = await page.evaluate(() => {
      // Method 1: Check meta tag
      const metaToken = document
        .querySelector('meta[name="csrf-token"]')
        ?.getAttribute("content");
      if (metaToken) {
        console.log("Found token in meta tag");
        return metaToken;
      }

      // Method 2: Check hidden input fields
      const inputToken = document.querySelector('input[name="_token"]')?.value;
      if (inputToken) {
        console.log("Found token in hidden input");
        return inputToken;
      }

      // Method 3: Check window variables
      if (typeof window._token !== "undefined") return window._token;
      if (typeof window.csrfToken !== "undefined") return window.csrfToken;
      if (typeof Laravel !== "undefined" && Laravel.csrfToken)
        return Laravel.csrfToken;

      // Method 4: Search HTML source for token patterns
      const html = document.documentElement.outerHTML;
      const csrfMatch = html.match(
        /csrf[-_]?token['":\s]+['"]?([a-zA-Z0-9]{20,})/i
      );
      if (csrfMatch) return csrfMatch[1];

      const tokenMatch = html.match(/_token['":\s]+['"]?([a-zA-Z0-9]{20,})/i);
      if (tokenMatch) return tokenMatch[1];

      return null;
    });

    if (!token) {
      throw new Error("Failed to extract CSRF token from page");
    }

    await log(`🎫 CSRF Token: ${token.substring(0, 20)}...`);

    // If custom date range is needed, trigger the page's date filter
    if (
      dateFrom !== format(new Date(), "yyyy-MM-dd") ||
      dateTo !== format(new Date(), "yyyy-MM-dd")
    ) {
      await log(`📅 Applying date filter: ${dateFrom} to ${dateTo}...`);
      await page.evaluate(
        ({ from, to }) => {
          // Set date inputs and trigger reload
          $('input[name="date_from"]').val(from);
          $('input[name="date_to"]').val(to);
          $("#dg").datagrid("reload");
        },
        { from: dateFrom, to: dateTo }
      );

      // Wait for the table to reload with new data
      await page.waitForLoadState("networkidle");
      await log("✅ Date filter applied");
    }

    // Wait a moment for the table to be fully rendered
    await page.waitForTimeout(1000);

    // Get the row count from the page
    const rowCount = await page.evaluate(() => {
      return document.querySelectorAll(
        ".datagrid-view2 .datagrid-body tr.datagrid-row"
      ).length;
    });
    await log(`📊 Found ${rowCount} rows in table`);

    // Capture the HTML with the populated table
    const pageHtml = await page.content();

    // Inject CSS to fix offline rendering issues
    const fixedHtml = pageHtml.replace(
      "</head>",
      `<style>
      body { overflow: auto !important; }
      .datagrid-body { margin-top: 0 !important; overflow: auto !important; }
      .datagrid-body-inner { margin-top: 0 !important; overflow: auto !important; }
      .datagrid-btable { margin-top: 0 !important; }
      .datagrid-row { display: table-row !important; visibility: visible !important; }
      .datagrid-view { overflow: auto !important; }
      .datagrid-view1 { overflow: auto !important; top: 9rem !important; }
      .datagrid-view2 { overflow: auto !important; top: 9rem !important; }
      .datagrid-footer { overflow: auto !important; }
      .panel-body { overflow: auto !important; }
    </style>
  </head>`
    );
    await log("✅ Page HTML captured");

    // Fetch data from API to save as JSON
    const data = await fetchAgentWinlossData(
      page,
      token,
      dateFrom,
      dateTo,
      CONFIG
    );

    // Save JSON and HTML output
    const files = await saveOutput(data, fixedHtml, dateFrom, dateTo, interval);
    await log(`✅ Files generated successfully!`);
    await log(`   📄 JSON: ${files.jsonFilename}`);
    await log(`   🌐 HTML: ${files.htmlFilename}`);

    // Save to database if configured
    try {
      const db = initDatabase();
      if (db) {
        const dbResult = await saveAgentWinloss(data, dateFrom, dateTo);
        await log(
          `💾 Database: ${dbResult.saved} records saved${
            dbResult.summary ? " (+ summary)" : ""
          }`
        );
      }
    } catch (dbError) {
      await log(`⚠️  Database save failed: ${dbError.message}`);
      // Continue execution even if database save fails
    }

    const elapsedTime = ((Date.now() - startTime) / 1000).toFixed(2);
    await log(`⏱️  Total execution time: ${elapsedTime} seconds`);
    await log("=== Scraper completed successfully ===");
  } catch (error) {
    const elapsedTime = ((Date.now() - startTime) / 1000).toFixed(2);
    await log(`⏱️  Total execution time: ${elapsedTime} seconds`);
    await log(`❌ Error: ${error.message}`);
    console.error(error);
    process.exit(1);
  } finally {
    if (context) await context.close();
    if (browser) await browser.close();
    await closeDatabase();
  }
}

// Run the scraper
main();
