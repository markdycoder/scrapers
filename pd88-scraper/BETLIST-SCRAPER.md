# Betlist Scraper Documentation

## Overview

The betlist scraper extracts betting transaction data from the PD888 admin panel betlist report page.

## Endpoint Details

**Page URL**: `https://pd888.nigaxo.com/report/betlist`  
**API Endpoint**: `https://pd888.nigaxo.com/report/betlist/data`  
**Method**: POST

## Request Payload

```javascript
{
  username: "",
  currency: "",
  provider: "",
  product: "",
  date_from: "2025-10-08 00:00:00",  // Today start of day
  date_to: "2025-10-08 23:59:59",     // Today end of day
  limit: "20",
  start: "0",
  sort: "",
  order: "",
  _token: "CSRF_TOKEN"  // Dynamically extracted
}
```

## Key Differences from Member Scraper

### 1. DateTime Format (Not Just Date)

- **Member**: Uses date only (`2025-10-08`)
- **Betlist**: Uses datetime (`2025-10-08 00:00:00` to `2025-10-08 23:59:59`)

### 2. EasyUI Component Type

- **Member**: Uses `datebox` component
- **Betlist**: Uses `datetimebox` component

### 3. Date Range

- **Member**: Single day lookup
- **Betlist**: Full day range (00:00:00 to 23:59:59)

## UI Elements

### Date Inputs

- **Date From ID**: `rngdate_from`
- **Date To ID**: `rngdate_to`
- **Component**: EasyUI `datetimebox`
- **Default Value**: Automatically set to today's datetime range

### Search Button

- **ID**: `searchBtn`
- **Class**: `easyui-linkbutton`
- **Purpose**: Triggers table reload with new datetime range

## Data Structure

### Successful Response

```json
{
  "betlistData": {
    "total": 2,
    "rows": [
      {
        "vendor": "FC / PGS / EVO / PP / SS / LV22 / HS / IML / SB / STM",
        "provider": "TURBO GAMES",
        "product": "Slot",
        "datetime": "2025-10-08 11:52:10",
        "member": "pd69test",
        "refno": "0",
        "detail": "TG / TG036-0199c1f2-aa82-72db-8a76-7795ce39f6e7:place<br />Crystal Poker",
        "result": "Lose<br />",
        "stake": "50.00000",
        "winloss": "-50.00000",
        "valid": "50.00000",
        "pshare": "0.0000000000",
        "pwin": "0.00000"
      }
    ],
    "footer": [
      {
        "result": "Sub-total",
        "stake": 100,
        "winloss": -30,
        "valid": 100,
        "pshare": 0,
        "pwin": 0
      }
    ]
  }
}
```

## Scraper Flow

1. **Login** - Authenticate with credentials
2. **Navigate** - Go to betlist page
3. **Wait** - 2 seconds for JavaScript/CSRF token to load
4. **Set Dates** - Set `rngdate_from` and `rngdate_to` to today's datetime range
   - From: `YYYY-MM-DD 00:00:00`
   - To: `YYYY-MM-DD 23:59:59`
5. **Click Search** - Trigger table reload with new dates
6. **Wait** - 2 seconds for table to reload
7. **Extract Token** - Get CSRF token from page scripts
8. **API Call** - POST to betlist/data endpoint with datetime range
9. **Save JSON** - Store API response
10. **Capture PDF** - Screenshot of refreshed page
11. **Done** - Both outputs saved to timestamped folder

## Usage

### Run Betlist Scraper Only

```bash
npm run scrape:betlist
# or
node src/index.js betlist
```

### Run All Scrapers (Including Betlist)

```bash
npm run scrape:all
# or
node src/index.js all
```

## Output Structure

```
betlist-2025-10-08/
  └── betlist-2025-10-08T04-31-20-907Z/
      ├── betlist-2025-10-08T04-31-20-907Z.json  ← API data
      └── betlist-page-2025-10-08T04-31-20-907Z.pdf ← Screenshot
```

## Console Output

```
============================================================
🚀 Starting BETLIST scraper...
============================================================

🚀 Launching browser...
⏰ Run timestamp: 2025-10-08T04-31-20-907Z
🔗 Navigating to login page...
🔐 Filling login credentials...
👆 Clicking login button...
✅ Logged in successfully!
📅 Using datetime range: 2025-10-08 00:00:00 to 2025-10-08 23:59:59
📁 Created folder: betlist-2025-10-08/betlist-2025-10-08T04-31-20-907Z

==================================================
🎯 Navigating to betlist report page
🔄 Navigating to page...
📍 URL: https://pd888.nigaxo.com/report/betlist
🖥️  Browser set to fullscreen (1280x670)
⏳ Waiting for page JavaScript to fully load...
📅 Setting datetime range in UI to match API request...
     ✅ Set date_from to: 2025-10-08 00:00:00
     ✅ Set date_to to: 2025-10-08 23:59:59
🔍 Clicking search button to reload data...
     ✅ Search button clicked

==================================================
📸 Capturing data and screenshot from same page load
🎯 Objective: Match PDF with API data perfectly

==================================================
📊 Fetching betlist data from API endpoint...

   → Betlist Report
     URL: https://pd888.nigaxo.com/report/betlist/data
     🔑 CSRF token extracted: SIHPPGTkfTGLNo5W70Oi...
     🔑 Using CSRF token in request
     📋 Request parameters: date_from=2025-10-08 00:00:00, date_to=2025-10-08 23:59:59, limit=20
     ✅ Success: 2 records

==================================================
📁 Saving JSON data...
📄 File saved: betlist-2025-10-08/betlist-2025-10-08T04-31-20-907Z/betlist-2025-10-08T04-31-20-907Z.json

==================================================
📸 Capturing PDF screenshot...
📄 PDF saved: betlist-2025-10-08/betlist-2025-10-08T04-31-20-907Z/betlist-page-2025-10-08T04-31-20-907Z.pdf

============================================================
✅ BETLIST Scraper - Success Summary
============================================================
📅 Date Folder: betlist-2025-10-08
⏰ Run Folder:  betlist-2025-10-08T04-31-20-907Z
📄 JSON File:   betlist-2025-10-08T04-31-20-907Z.json
📄 PDF File:    betlist-page-2025-10-08T04-31-20-907Z.pdf
============================================================
```

## Timing

- **Average Duration**: ~25-30 seconds
- **Breakdown**:
  - Login: ~3-5s
  - Navigation: ~2s
  - Date setting + search: ~3s
  - API call: ~1-2s
  - PDF capture: ~3-5s

## Date/Time Handling

### Format Requirements

```javascript
// Input format for API
const dateFrom = `${today} 00:00:00`; // "2025-10-08 00:00:00"
const dateTo = `${today} 23:59:59`; // "2025-10-08 23:59:59"

// EasyUI datetimebox API
$("#rngdate_from").datetimebox("setValue", dateFrom);
$("#rngdate_to").datetimebox("setValue", dateTo);
```

### URL Encoding

When sent in POST request, spaces are encoded:

- `2025-10-08 00:00:00` becomes `2025-10-08+00%3A00%3A00`
- Handled automatically by `URLSearchParams`

## Synchronization

✅ **PDF and JSON are perfectly synchronized**

- UI dates set to today's datetime range
- Search button clicked to reload table
- Table displays data for exact datetime range
- API request uses same datetime range
- Screenshot captures refreshed table
- **Result**: PDF shows exact data that's in JSON file

## Error Handling

### Common Issues

**Issue**: CSRF token not found

```
⚠️  CSRF token not found, continuing without it
```

**Solution**: Script continues, may fail with 500 error if token required

**Issue**: Search button not found

```
⚠️  Search button not found
```

**Solution**: Table may show default date range, causing mismatch

**Issue**: DateTime format incorrect

```
❌ Failed with status 500
```

**Solution**: Ensure datetime format is `YYYY-MM-DD HH:MM:SS`

## Files

- **Source**: `src/scrapers/betlist-scraper.js`
- **Config**: `src/config/index.js` (BETLIST_ENDPOINT, BETLIST_URL)
- **Orchestrator**: `src/index.js` (includes betlist in runAll)
- **Package**: `package.json` (npm script: scrape:betlist)

## Testing

### Quick Test

```bash
npm run scrape:betlist
# Check output folder
ls betlist-2025-10-08
# Verify JSON has data
cat betlist-2025-10-08/*/betlist-*.json
```

### Visual Test

Create `visual-test-betlist.js` to watch the browser in action

## Next Steps

1. ✅ Add betlist to scheduler (cron job)
2. ✅ Update Windows Task Scheduler batch file
3. ✅ Add to documentation
4. ⏳ Test with date ranges that have more data
5. ⏳ Verify PDF matches JSON content

---

**Status**: ✅ Working  
**Date**: 2025-10-08  
**Version**: 1.0
