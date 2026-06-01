require("dotenv").config();

/**
 * Centralized configuration for all scrapers
 */
const CONFIG = {
  // Login credentials
  CREDENTIALS: {
    USERNAME: process.env.APP_USERNAME,
    PASSWORD: process.env.APP_PASSWORD,
  },

  // URLs
  URLS: {
    LOGIN: process.env.LOGIN_URL,
    REPORTS: process.env.REPORTS_URL,
    API_BASE: process.env.API_BASE_URL,
  },

  // API Configuration
  API: {
    KEY: process.env.API_KEY,
    HEADERS: {
      Accept: "application/json, text/javascript, */*; q=0.01",
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      Origin: "https://pd888.nigaxo.com",
      Referer: "https://pd888.nigaxo.com/",
    },
  },

  // Browser Configuration
  BROWSER: {
    HEADLESS: true,
    VIEWPORT: { width: 1280, height: 670 },
    PROXY: process.env.PROXY_SERVER
      ? {
          server: process.env.PROXY_SERVER,
          username: process.env.PROXY_USERNAME || undefined,
          password: process.env.PROXY_PASSWORD || undefined,
        }
      : null,
  },

  // PDF Configuration
  PDF: {
    FORMAT: "A3",
    LANDSCAPE: true,
    PRINT_BACKGROUND: true,
    PREFER_CSS_PAGE_SIZE: false,
    MARGIN: {
      top: "10px",
      right: "10px",
      bottom: "10px",
      left: "10px",
    },
  },

  // Timeouts (in milliseconds)
  TIMEOUTS: {
    PAGE_LOAD: 2000,
    LOGIN: 5000,
    LOGIN_NAVIGATION: Number(process.env.LOGIN_NAVIGATION_TIMEOUT) || 45000,
    TURNSTILE: Number(process.env.TURNSTILE_TIMEOUT) || 60000,
    REPORTS: 5000,
    BETWEEN_REQUESTS: 3000,
  },

  // Backblaze B2 Configuration
  B2: {
    ENABLED: process.env.B2_UPLOAD_ENABLED === "true",
    APPLICATION_KEY_ID: process.env.B2_APPLICATION_KEY_ID,
    APPLICATION_KEY: process.env.B2_APPLICATION_KEY,
    BUCKET_ID: process.env.B2_BUCKET_ID,
    BUCKET_NAME: process.env.B2_BUCKET_NAME,
    FOLDER_PREFIX: process.env.B2_FOLDER_PREFIX || "paldo888-scraper/",
  },
};

// API Endpoints for summary scraper
const SUMMARY_ENDPOINTS = [
  {
    url: `${CONFIG.URLS.API_BASE}/summary-transaction`,
    name: "transactionSummary",
    description: "Transaction Summary",
  },
  {
    url: `${CONFIG.URLS.API_BASE}/summary-bonus`,
    name: "bonusSummary",
    description: "Bonus Summary",
  },
  {
    url: `${CONFIG.URLS.API_BASE}/summary-winlose`,
    name: "winloseSummary",
    description: "Win/Loss Summary",
  },
];

// API Endpoint for member scraper
const MEMBER_ENDPOINT = {
  url: "https://pd888.nigaxo.com/report/member/data",
  name: "memberData",
  description: "Member Report",
};

// Member scraper URL
const MEMBER_URL = "https://pd888.nigaxo.com/report/member";

// API Endpoint for betlist scraper
const BETLIST_ENDPOINT = {
  url: "https://pd888.nigaxo.com/report/betlist/data",
  name: "betlistData",
  description: "Betlist Report",
};

// Betlist scraper URL
const BETLIST_URL = "https://pd888.nigaxo.com/report/betlist";

// API Endpoint for credit statement scraper
const CREDIT_STATEMENT_ENDPOINT = {
  url: "https://pd888.nigaxo.com/system/website/statement/data/0",
  name: "creditStatementData",
  description: "Credit Statement Report",
};

// Credit statement scraper URL
const CREDIT_STATEMENT_URL =
  "https://pd888.nigaxo.com/system/website/statement";

module.exports = {
  CONFIG,
  SUMMARY_ENDPOINTS,
  MEMBER_ENDPOINT,
  MEMBER_URL,
  BETLIST_ENDPOINT,
  BETLIST_URL,
  CREDIT_STATEMENT_ENDPOINT,
  CREDIT_STATEMENT_URL,
};
