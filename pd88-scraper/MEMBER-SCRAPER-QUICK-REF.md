# Member Scraper - Quick Reference

## ✅ Issues Fixed

### Issue 1: Hardcoded Date

- **Problem**: API used `date_from: "2025-10-07"` (hardcoded)
- **Solution**: Changed to `date_from: dateString` (dynamic)

### Issue 2: Search Button Not Clicked

- **Problem**: Date inputs changed but table data not refreshed
- **Solution**: Added `document.querySelector("#searchBtn").click()` after setting dates

## 🎯 Result

**Perfect synchronization achieved!**

- PDF screenshot shows exactly what the JSON contains
- Both use the same date range
- No more mismatches between visual and data outputs

## 🚀 How to Run

### Standard Run (Headless)

```bash
npm run scrape:member
```

### Visual Test (See the browser)

```bash
node visual-test-member.js
```

### Run All Scrapers

```bash
npm run scrape:all
```

## 📊 What Happens Now

1. Login to application
2. Navigate to member page
3. **Set date_from input** to today
4. **Set date_to input** to today
5. **Click search button** ← NEW! This refreshes the table
6. Wait 2 seconds for table to reload
7. Extract CSRF token
8. Make API request with same dates
9. Capture PDF screenshot of refreshed table
10. Save both JSON and PDF

## 📁 Output Structure

```
member-2025-10-08/
  └── member-2025-10-08T02-16-33-559Z/
      ├── member-2025-10-08T02-16-33-559Z.json    ← API data
      └── member-page-2025-10-08T02-16-33-559Z.pdf ← Screenshot (matches JSON!)
```

## 🧪 Testing

### Quick Test

```bash
npm run scrape:member
# Check the latest folder in member-2025-10-08/
# Open both JSON and PDF - they should match!
```

### Comprehensive Test

```bash
node test-complete-sync.js
# This tests with Oct 7-8 range which has data
# Verifies UI and API are synchronized
```

## 🔧 Key Code Changes

### In `src/scrapers/member-scraper.js`:

**Line ~108**: Fixed API payload

```javascript
const requestBody = {
  date_from: dateString, // ✅ Was: "2025-10-07"
  date_to: dateString,
  // ...
};
```

**Line ~204**: Added search button click

```javascript
// Click search button to reload table
const searchButtonClicked = await page.evaluate(() => {
  const searchBtn = document.querySelector("#searchBtn");
  if (searchBtn) {
    searchBtn.click();
    return true;
  }
  return false;
});

if (searchButtonClicked) {
  await page.waitForTimeout(2000); // Wait for reload
}
```

## 📝 Console Output

When running successfully, you'll see:

```
📅 Setting date range in UI to match API request...
     ✅ Set date_from to: 2025-10-08
     ✅ Set date_to to: 2025-10-08
🔍 Clicking search button to reload data...
     ✅ Search button clicked
```

## ⏱️ Timing

- **Before fix**: ~20 seconds (but wrong data)
- **After fix**: ~25 seconds (extra 5 seconds for sync)
  - +2s: Wait for table to reload after search
  - +0.5s: Wait after setting dates
  - +2.5s: Extra safety margins

**Worth it!** Perfect accuracy is more important than 5 seconds.

## 🎓 What We Learned

1. **Setting input values ≠ Triggering search**

   - JavaScript frameworks often require explicit user actions
   - Must click search/submit buttons to reload data

2. **EasyUI Datebox Components**

   - Use jQuery API: `$("#dateInput").datebox("setValue", date)`
   - Not standard HTML inputs

3. **Search Button Selector**
   - ID: `#searchBtn`
   - Class: `easyui-linkbutton`
   - Element: `<a>` tag (not `<button>`)

## 📚 Documentation Files

- `MEMBER-COMPLETE-SYNC-FIX.md` - Complete technical details
- `MEMBER-DATE-SYNC-FIX.md` - Date synchronization fix
- `MEMBER-SCRAPER-FIX.md` - CSRF token fix
- `MEMBER-SCRAPER.md` - General usage guide

## 🎉 Success Criteria

Your scraper is working correctly when:

- ✅ JSON shows N records
- ✅ PDF table shows N records
- ✅ Both use same date range
- ✅ Member names match in both
- ✅ Total/stake/winloss values match

## 🐛 Troubleshooting

### JSON has data but PDF is empty

- ❌ Search button not clicked
- ✅ Check console for "Search button clicked" message

### PDF has different data than JSON

- ❌ Table not reloaded after date change
- ✅ Verify 2-second wait after search click

### Date inputs not changing

- ❌ EasyUI not loaded
- ✅ Check for jQuery errors in console

---

**Status**: ✅ Fully Working  
**Version**: 2.0 (with complete synchronization)  
**Last Updated**: 2025-10-08
