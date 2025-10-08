# Member Scraper Documentation

## 📋 Overview

The Member Scraper fetches member report data from PD888's member endpoint.

## 🔗 Configuration

- **Page URL**: `https://pd888.nigaxo.com/report/member`
- **API Endpoint**: `https://pd888.nigaxo.com/report/member/data`
- **Method**: POST
- **Output Folder**: `member-YYYY-MM-DD/member-TIMESTAMP/`

## 🚀 Usage

### Run Member Scraper Only

```bash
# Using npm script (recommended)
npm run scrape:member

# Using Node.js directly
node src/index.js member

# Using Windows batch file
run-member-scraper.bat
```

### Run All Scrapers (including member)

```bash
npm run scrape:all
```

## 📊 Output

The member scraper creates:

```
member-2025-10-08/
└── member-2025-10-08T01-03-13-048Z/
    ├── member-2025-10-08T01-03-13-048Z.json
    └── member-page-2025-10-08T01-03-13-048Z.pdf
```

### JSON Structure

```json
{
  "memberData": {
    "rows": [...],
    "total": 0,
    "aggregates": {...}
  }
}
```

## ⏱️ Expected Duration

- **Login**: ~8-10 seconds
- **Navigate to member page**: ~7 seconds
- **Fetch API data**: ~2-3 seconds
- **Save JSON**: ~0.1 seconds
- **Capture PDF**: ~2-5 seconds
- **Total**: ~20-30 seconds

## 🔧 API Request Parameters

```javascript
{
  username: "",
  vendor: "",
  product: "",
  status: "0",
  date_from: "2025-10-08",  // Dynamic - today's date
  date_to: "2025-10-08",    // Dynamic - today's date
  limit: "20",
  start: "0",
  sort: "",
  order: "",
  _token: "FstlWEp5t0aW09MPH..."  // Dynamic CSRF token extracted from page
}
```

### Token Extraction

The scraper automatically extracts the CSRF token (`_token`) from the page by checking:

1. Meta tag: `<meta name="csrf-token" content="...">`
2. Input field: `<input name="_token" value="...">`
3. Window object: `window._token`

If the token is not found, the request will continue without it (may fail depending on server validation).

### Dynamic Parameters

- `date_from` and `date_to` - Automatically set to today's date
- `_token` - Automatically extracted from the page after navigation

## 📝 Notes

- Uses the same login credentials as summary scraper (APP_USERNAME, APP_PASSWORD)
- Follows the same folder/file naming convention
- Captures full-color PDF with icons (screen media emulation)
- Single API endpoint (simpler than summary scraper's 3 endpoints)

## 🔄 Integration

### In Scheduler

```javascript
const { scrapeMemberReport } = require("./src/index");

// Run member scraper at 3:00 AM daily
cron.schedule("0 3 * * *", async () => {
  const result = await scrapeMemberReport();
  console.log("Member scraper result:", result);
});
```

### Import in Code

```javascript
const { scrapeMemberReport } = require("./src/index");

async function runMemberScraper() {
  const result = await scrapeMemberReport();

  if (result.success) {
    console.log("✅ Success!");
    console.log("Folder:", result.folder);
    console.log("Files:", result.files);
  } else {
    console.error("❌ Failed:", result.error);
  }
}
```

## 🧪 Testing

Test the member scraper module:

```bash
node -e "require('./src/scrapers/member-scraper.js'); console.log('✅ OK')"
```

## 📚 Related Files

- **Scraper**: `src/scrapers/member-scraper.js`
- **Config**: `src/config/index.js` (MEMBER_ENDPOINT, MEMBER_URL)
- **Orchestrator**: `src/index.js`
- **Batch File**: `run-member-scraper.bat`
- **Package Script**: `npm run scrape:member`

## 🎯 Comparison with Summary Scraper

| Feature            | Summary Scraper                 | Member Scraper       |
| ------------------ | ------------------------------- | -------------------- |
| **Endpoints**      | 3 (transaction, bonus, winlose) | 1 (member data)      |
| **Page URL**       | `/report/summary-new`           | `/report/member`     |
| **Duration**       | ~25-35 seconds                  | ~20-30 seconds       |
| **Output Folder**  | `summary-YYYY-MM-DD/`           | `member-YYYY-MM-DD/` |
| **JSON Structure** | 3 top-level keys                | 1 top-level key      |

## ✅ Implementation Complete

The member scraper is fully integrated and ready to use! It follows the same modular pattern as the summary scraper for consistency and maintainability.
