# API Documentation

Complete reference for functions, configuration, and data structures in PD888 Web Scraper.

## Table of Contents

- [Configuration](#configuration)
- [Functions](#functions)
- [Data Structures](#data-structures)
- [Environment Variables](#environment-variables)
- [Constants](#constants)

## Configuration

### CONFIG Object

Global configuration object that controls scraper behavior.

```javascript
const CONFIG = {
  // URLs - Can be overridden via environment variables
  LOGIN_URL: process.env.LOGIN_URL || "https://pd888.nigaxo.com/login",
  REPORTS_URL:
    process.env.REPORTS_URL || "https://pd888.nigaxo.com/report/summary-new",
  API_BASE_URL:
    process.env.API_BASE_URL || "https://pd888.vobaka.com/api/report",

  // API Authentication
  API_KEY: process.env.API_KEY, // Required from .env

  // Browser Settings
  VIEWPORT: {
    width: 1280, // Browser width in pixels
    height: 670, // Browser height in pixels
  },

  // PDF Settings
  PDF_FORMAT: "A3", // PDF page size: "A3", "A4", "Letter", etc.

  // Timeout Configuration (in milliseconds)
  TIMEOUTS: {
    PAGE_LOAD: 2000, // Wait after page navigation
    LOGIN: 5000, // Wait after login submission
    REPORTS: 5000, // Wait for reports page to load
    BETWEEN_REQUESTS: 1000, // Delay between API requests
  },
};
```

### ENDPOINTS Array

Defines the API endpoints to scrape.

```javascript
const ENDPOINTS = [
  {
    url: `${CONFIG.API_BASE_URL}/summary-transaction`,
    name: "transactionSummary",
    description: "Transaction Summary",
  },
  {
    url: `${CONFIG.API_BASE_URL}/summary-bonus`,
    name: "bonusSummary",
    description: "Bonus Summary",
  },
  {
    url: `${CONFIG.API_BASE_URL}/summary-winlose`,
    name: "winloseSummary",
    description: "Win/Loss Summary",
  },
];
```

## Functions

### Utility Functions

#### `generateTimestamp()`

Generates an ISO timestamp string for file naming.

**Returns:** `string`

- ISO timestamp with colons and dots replaced by dashes
- Example: `"2025-10-07T09-04-39-116Z"`

**Usage:**

```javascript
const timestamp = generateTimestamp();
// "2025-10-07T09-04-39-116Z"
```

---

#### `getTodayDate()`

Gets the current date in YYYY-MM-DD format.

**Returns:** `string`

- Date in ISO format (YYYY-MM-DD)
- Example: `"2025-10-07"`

**Usage:**

```javascript
const today = getTodayDate();
// "2025-10-07"
```

---

#### `printSeparator()`

Prints a visual separator line to console.

**Returns:** `void`

**Output:**

```
==================================================
```

**Usage:**

```javascript
printSeparator();
console.log("Section Title");
```

---

#### `createFolderStructure(today, runTimestamp)`

Creates nested output directories for storing results.

**Parameters:**

- `today` (string): Date in YYYY-MM-DD format
- `runTimestamp` (string): ISO timestamp string

**Returns:** `Object`

```javascript
{
  dateFolderName: string,   // "summary-YYYY-MM-DD"
  runFolderName: string,    // "summary-TIMESTAMP"
  runFolderPath: string     // Full path to run folder
}
```

**Side Effects:**

- Creates directories if they don't exist
- Logs folder creation to console

**Usage:**

```javascript
const { dateFolderName, runFolderName, runFolderPath } = createFolderStructure(
  "2025-10-07",
  "2025-10-07T09-04-39-116Z"
);
// Creates: summary-2025-10-07/summary-2025-10-07T09-04-39-116Z/
```

---

### Browser Actions

#### `performLogin(page)`

Authenticates user with PD888 login page.

**Parameters:**

- `page` (PlaywrightPage): Playwright page object

**Returns:** `Promise<void>`

**Side Effects:**

- Navigates to login page
- Fills username and password from environment variables
- Submits login form
- Waits for login to complete

**Throws:**

- Error if username/password not in environment
- Error if login fails

**Usage:**

```javascript
await performLogin(page);
```

---

#### `navigateToReportsPage(page)`

Navigates to reports page and prepares for data capture.

**Parameters:**

- `page` (PlaywrightPage): Playwright page object

**Returns:** `Promise<void>`

**Side Effects:**

- Sets viewport size
- Navigates to reports URL
- Waits for page to load
- Logs progress to console

**Usage:**

```javascript
await navigateToReportsPage(page);
```

---

### API Data Fetching

#### `fetchEndpointData(page, endpoint, dateString)`

Fetches data from a single API endpoint.

**Parameters:**

- `page` (PlaywrightPage): Playwright page object
- `endpoint` (Object): Endpoint configuration
  ```javascript
  {
    url: string,
    name: string,
    description: string
  }
  ```
- `dateString` (string): Date in YYYY-MM-DD format

**Returns:** `Promise<Object>`

```javascript
{
  // On success: API response data
  rows: Array,
  footer: Array,  // Optional

  // On error:
  error: true,
  message: string,
  status: number,  // Optional
  statusText: string  // Optional
}
```

**Usage:**

```javascript
const data = await fetchEndpointData(page, endpoint, "2025-10-07");
```

---

#### `fetchAllEndpoints(page, dateString)`

Fetches data from all configured API endpoints.

**Parameters:**

- `page` (PlaywrightPage): Playwright page object
- `dateString` (string): Date in YYYY-MM-DD format

**Returns:** `Promise<Object>`

```javascript
{
  transactionSummary: Object,
  bonusSummary: Object,
  winloseSummary: Object
}
```

**Side Effects:**

- Logs progress for each endpoint
- Waits between requests to avoid rate limiting

**Usage:**

```javascript
const allSummaries = await fetchAllEndpoints(page, "2025-10-07");
```

---

### File Operations

#### `saveJsonData(allSummaries, runFolderPath, runTimestamp)`

Saves combined API data to JSON file.

**Parameters:**

- `allSummaries` (Object): Combined endpoint data
- `runFolderPath` (string): Path to output folder
- `runTimestamp` (string): ISO timestamp string

**Returns:** `string`

- Filename of created JSON file
- Example: `"summary-2025-10-07T09-04-39-116Z.json"`

**Side Effects:**

- Writes JSON file to disk
- Logs success message with summary keys

**File Format:**

```json
{
  "transactionSummary": { ... },
  "bonusSummary": { ... },
  "winloseSummary": { ... }
}
```

**Usage:**

```javascript
const jsonFilename = saveJsonData(allSummaries, runFolderPath, runTimestamp);
```

---

#### `capturePdfScreenshot(page, runFolderPath, runTimestamp)`

Captures page screenshot as PDF file.

**Parameters:**

- `page` (PlaywrightPage): Playwright page object
- `runFolderPath` (string): Path to output folder
- `runTimestamp` (string): ISO timestamp string

**Returns:** `Promise<string>`

- Filename of created PDF file
- Example: `"summary-page-2025-10-07T09-04-39-116Z.pdf"`

**Side Effects:**

- Generates PDF from current page
- Saves PDF to disk
- Logs success message

**PDF Options:**

```javascript
{
  format: "A3",
  landscape: true,
  printBackground: true,
  margin: {
    top: "10px",
    right: "10px",
    bottom: "10px",
    left: "10px"
  }
}
```

**Usage:**

```javascript
const pdfFilename = await capturePdfScreenshot(
  page,
  runFolderPath,
  runTimestamp
);
```

---

### Output & Reporting

#### `printSuccessSummary(dateFolderName, runFolderName, jsonFilename, pdfFilename)`

Prints completion summary to console.

**Parameters:**

- `dateFolderName` (string): Date folder name
- `runFolderName` (string): Run folder name
- `jsonFilename` (string): JSON file name
- `pdfFilename` (string): PDF file name

**Returns:** `void`

**Output Example:**

```
==================================================
🎉 All tasks completed successfully!
📂 Output folder: summary-2025-10-07/summary-2025-10-07T09-04-39-116Z/
   📄 summary-2025-10-07T09-04-39-116Z.json (API data)
   📑 summary-page-2025-10-07T09-04-39-116Z.pdf (Screenshot)

✨ Data matched: Screenshot and API captured from same page load
```

**Usage:**

```javascript
printSuccessSummary(dateFolderName, runFolderName, jsonFilename, pdfFilename);
```

---

### Main Execution

#### `main()`

Main orchestration function that executes the entire scraping workflow.

**Returns:** `Promise<void>`

**Workflow:**

1. Launch browser
2. Perform login
3. Setup folder structure
4. Navigate to reports page
5. Fetch all endpoint data
6. Save JSON data
7. Capture PDF screenshot
8. Print success summary
9. Close browser

**Error Handling:**

- Catches and logs all errors
- Prints error message and stack trace
- Ensures browser cleanup in finally block

**Usage:**

```javascript
main();
```

---

## Data Structures

### Transaction Summary

```javascript
{
  rows: [
    {
      type: string, // "Deposit", "Withdrawal", etc.
      member: number, // Number of members
      count: number, // Transaction count
      amount: number, // Total amount
      fee: number, // Total fees
    },
  ];
}
```

### Bonus Summary

```javascript
{
  rows: Array,           // Bonus records
  footer: [
    {
      code: string,      // "Total"
      apply: number,     // Applied bonuses
      approved: number,  // Approved count
      continue: number,  // Continuing bonuses
      amount: number     // Total amount
    }
  ]
}
```

### Win/Loss Summary

```javascript
{
  rows: Array,           // Win/loss records
  footer: [
    {
      product: string,   // "Total"
      member: number,    // Member count
      wager: number,     // Total wagers
      stake: number,     // Total stakes
      valid: number,     // Valid bets
      winloss: number,   // Win/loss amount
      margin: number     // Profit margin
    }
  ]
}
```

---

## Environment Variables

### Required

| Variable   | Type   | Description            |
| ---------- | ------ | ---------------------- |
| `USERNAME` | string | Login username         |
| `PASSWORD` | string | Login password         |
| `API_KEY`  | string | API authentication key |

### Optional

| Variable       | Type   | Default                                       | Description      |
| -------------- | ------ | --------------------------------------------- | ---------------- |
| `LOGIN_URL`    | string | `https://pd888.nigaxo.com/login`              | Login page URL   |
| `REPORTS_URL`  | string | `https://pd888.nigaxo.com/report/summary-new` | Reports page URL |
| `API_BASE_URL` | string | `https://pd888.vobaka.com/api/report`         | API base URL     |

---

## Constants

### Viewport Sizes

```javascript
{
  width: 1280,   // Standard HD width
  height: 670    // Optimized for content
}
```

### PDF Formats

Supported PDF formats (A3 is default):

- `"A3"` - 297mm × 420mm
- `"A4"` - 210mm × 297mm
- `"A5"` - 148mm × 210mm
- `"Letter"` - 8.5in × 11in
- `"Legal"` - 8.5in × 14in
- `"Tabloid"` - 11in × 17in

### Timeout Values

All timeout values in milliseconds:

```javascript
{
  PAGE_LOAD: 2000,         // 2 seconds
  LOGIN: 5000,             // 5 seconds
  REPORTS: 5000,           // 5 seconds
  BETWEEN_REQUESTS: 1000   // 1 second
}
```

---

## Error Codes

### Common Errors

| Error       | Description              | Solution                          |
| ----------- | ------------------------ | --------------------------------- |
| `ENOENT`    | File/directory not found | Check paths and permissions       |
| `EACCES`    | Permission denied        | Run with appropriate permissions  |
| `ETIMEDOUT` | Operation timed out      | Increase timeout values           |
| `401`       | Unauthorized API request | Check API_KEY                     |
| `403`       | Forbidden                | Verify credentials and API access |
| `500`       | Server error             | Retry later or contact support    |

---

## Examples

### Custom Timeout Configuration

```javascript
const CONFIG = {
  // ... other config
  TIMEOUTS: {
    PAGE_LOAD: 5000, // Slower network
    LOGIN: 10000, // Slower login
    REPORTS: 8000, // More complex page
    BETWEEN_REQUESTS: 2000, // Rate limiting
  },
};
```

### Custom Endpoint

```javascript
const ENDPOINTS = [
  // ... existing endpoints
  {
    url: `${CONFIG.API_BASE_URL}/summary-custom`,
    name: "customSummary",
    description: "Custom Summary",
  },
];
```

### Error Handling Example

```javascript
try {
  await performLogin(page);
} catch (error) {
  if (error.message.includes("timeout")) {
    console.error("Login timed out. Try increasing TIMEOUTS.LOGIN");
  } else if (error.message.includes("credentials")) {
    console.error("Invalid credentials. Check .env file");
  } else {
    console.error("Login failed:", error.message);
  }
  throw error;
}
```

---

For more information, see the [main README](README.md).
