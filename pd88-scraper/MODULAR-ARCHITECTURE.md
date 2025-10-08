# Modular Scraper Architecture

This document explains the new modular structure of the paldo888-scraper project.

## 📁 Project Structure

```
paldo888-scraper/
├── src/
│   ├── config/
│   │   └── index.js           # Centralized configuration
│   ├── utils/
│   │   ├── browser.js         # Browser automation utilities
│   │   └── file.js            # File operations utilities
│   ├── scrapers/
│   │   ├── summary-scraper.js # Summary reports scraper
│   │   └── other-scraper.js   # Template for additional scrapers
│   └── index.js               # Main orchestrator/scheduler
├── paldo-scraper.js           # Legacy single-file scraper (kept for reference)
├── .env                       # Environment variables
└── package.json               # Node.js configuration
```

## 🎯 Module Responsibilities

### `src/config/index.js`

- **Purpose**: Centralized configuration for all scrapers
- **Contains**:
  - Credentials (APP_USERNAME, APP_PASSWORD)
  - URLs (LOGIN, REPORTS, API_BASE)
  - API configuration (KEY, HEADERS)
  - Browser settings (HEADLESS, VIEWPORT)
  - PDF settings (FORMAT, MARGINS)
  - Timeouts
  - Endpoint definitions (SUMMARY_ENDPOINTS)

### `src/utils/browser.js`

- **Purpose**: Browser automation utilities
- **Functions**:
  - `launchBrowser()` - Launch Playwright browser
  - `performLogin(page)` - Handle login flow
  - `navigateToPage(page, url, timeout)` - Navigate with viewport setup
  - `fetchApiData(page, apiUrl, requestBody)` - Fetch data from API endpoints

### `src/utils/file.js`

- **Purpose**: File operations and output management
- **Functions**:
  - `generateTimestamp()` - Generate timestamp for file naming
  - `getTodayDate()` - Get today's date in YYYY-MM-DD format
  - `printSeparator()` - Console output formatting
  - `createFolderStructure(scraperName, today, runTimestamp)` - Create output folders
  - `saveJsonData(data, runFolderPath, filename)` - Save JSON files
  - `capturePdfScreenshot(page, runFolderPath, filename)` - Capture PDF screenshots
  - `printSuccessSummary(...)` - Print completion summary

### `src/scrapers/summary-scraper.js`

- **Purpose**: Scraper for summary reports (transaction, bonus, winlose)
- **Functions**:
  - `scrapeSummaryReport()` - Main scraper function
  - `fetchAllSummaries(page, dateString)` - Fetch data from all summary endpoints
- **Output**: JSON data + PDF screenshot in `summary-YYYY-MM-DD/` folder

### `src/scrapers/other-scraper.js`

- **Purpose**: Template for additional scrapers
- **Status**: Template with TODO comments
- **Customization**: Update `OTHER_SCRAPER_CONFIG` and implement `fetchOtherData()`
- **Output**: JSON data + PDF screenshot in `other-YYYY-MM-DD/` folder

### `src/index.js`

- **Purpose**: Main orchestrator and CLI entry point
- **Functions**:
  - `runScraper(scraperName)` - Run a specific scraper
  - `runAllScrapers()` - Run all scrapers sequentially
  - `main()` - CLI entry point
- **Usage**: Can be imported for cron jobs or run directly via CLI

## 🚀 Usage

### Run via npm scripts

```bash
# Run summary scraper only
npm run scrape:summary

# Run other scraper only
npm run scrape:other

# Run all scrapers
npm run scrape:all

# Run legacy single-file scraper
npm run legacy:scrape
```

### Run via Node.js directly

```bash
# Run summary scraper
node src/index.js summary

# Run other scraper
node src/index.js other

# Run all scrapers
node src/index.js all
```

### Import in other modules (for cron jobs)

```javascript
const {
  scrapeSummaryReport,
  scrapeOtherData,
  runAllScrapers,
} = require("./src/index");

// Run summary scraper
async function runSummaryJob() {
  const result = await scrapeSummaryReport();
  console.log("Summary scraper result:", result);
}

// Run all scrapers
async function runAllScrapersJob() {
  const results = await runAllScrapers();
  console.log("All scrapers results:", results);
}
```

## 📅 Cron Job Setup

### Using node-cron

```bash
npm install node-cron
```

Create `scheduler.js`:

```javascript
const cron = require("node-cron");
const { scrapeSummaryReport, scrapeOtherData } = require("./src/index");

// Run summary scraper every day at 2:00 AM
cron.schedule("0 2 * * *", async () => {
  console.log("Running scheduled summary scraper...");
  const result = await scrapeSummaryReport();
  console.log("Result:", result);
});

// Run other scraper every day at 3:00 AM
cron.schedule("0 3 * * *", async () => {
  console.log("Running scheduled other scraper...");
  const result = await scrapeOtherData();
  console.log("Result:", result);
});

console.log("Scheduler started. Scrapers will run at scheduled times.");
```

### Using Windows Task Scheduler

1. Create a batch file `run-summary-scraper.bat`:

```batch
@echo off
cd /d C:\Chardie\paldo888-scraper
node src/index.js summary
```

2. Open Windows Task Scheduler
3. Create a new task:
   - **Action**: Start a program
   - **Program**: `C:\Chardie\paldo888-scraper\run-summary-scraper.bat`
   - **Schedule**: Set your desired schedule (daily, weekly, etc.)

## 🔧 Adding a New Scraper

1. **Create new scraper file**: `src/scrapers/new-scraper.js`
2. **Use template**: Copy `other-scraper.js` as starting point
3. **Customize configuration**: Update URLs and endpoints
4. **Implement data fetching**: Fill in the `fetchNewData()` function
5. **Export main function**: Export `scrapeNewData()` function
6. **Update orchestrator**: Import in `src/index.js`
7. **Add to switch statement**: Add case for new scraper
8. **Update package.json**: Add npm script for new scraper
9. **Test**: Run `node src/index.js new-scraper`

## ✅ Benefits of Modular Structure

1. **Scalability**: Easy to add new scrapers without touching existing code
2. **Maintainability**: Clear separation of concerns (config, utils, scrapers)
3. **Reusability**: Shared utilities and configuration across all scrapers
4. **Testability**: Each module can be tested independently
5. **Cron-friendly**: Clean exports for scheduling and automation
6. **Flexibility**: Run scrapers individually or all together
7. **Code organization**: Logical folder structure for large projects

## 🔄 Migration from Legacy

The original `paldo-scraper.js` is kept for reference and backward compatibility. The new modular structure provides the same functionality with better organization:

- **Config**: `CONFIG` object → `src/config/index.js`
- **Browser**: `performLogin`, `launchBrowser` → `src/utils/browser.js`
- **Files**: `saveJsonData`, `capturePdfScreenshot` → `src/utils/file.js`
- **Scraper**: Main logic → `src/scrapers/summary-scraper.js`
- **Orchestrator**: New CLI and cron support → `src/index.js`

## 📊 Output Structure

Each scraper creates its own dated folder structure:

```
paldo888-scraper/
├── summary-2025-01-15/
│   └── summary-2025-01-15T10-30-00-000Z/
│       ├── summary-2025-01-15T10-30-00-000Z.json
│       └── summary-page-2025-01-15T10-30-00-000Z.pdf
├── other-2025-01-15/
│   └── other-2025-01-15T10-35-00-000Z/
│       ├── other-2025-01-15T10-35-00-000Z.json
│       └── other-page-2025-01-15T10-35-00-000Z.pdf
```

## 🧪 Testing

The existing test suite in `__tests__/` may need updates to reflect the new module structure. Update imports to use the new module paths:

```javascript
// Old
const { performLogin } = require("../paldo-scraper");

// New
const { performLogin } = require("../src/utils/browser");
```

## 📝 Environment Variables

All scrapers share the same `.env` file with these variables:

```env
APP_USERNAME=datascraper
APP_PASSWORD=superdata
API_KEY=your_api_key_here
LOGIN_URL=https://pd888.nigaxo.com/login
REPORTS_URL=https://pd888.nigaxo.com/reports/summary
API_BASE_URL=https://pd888.nigaxo.com/api
```

**Important**: Use `APP_USERNAME` and `APP_PASSWORD` (not `USERNAME` and `PASSWORD`) to avoid conflicts with Windows system environment variables.
