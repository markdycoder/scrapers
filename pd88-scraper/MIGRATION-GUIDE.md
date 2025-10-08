# Quick Migration Guide

If you were using the old `paldo-scraper.js`, here's how to migrate to the new modular structure.

## 🚨 Good News: No Breaking Changes!

The original `paldo-scraper.js` still works! You can continue using:

```bash
node paldo-scraper.js
```

However, we recommend migrating to the new structure for better scalability.

## 📋 Quick Start with New Structure

### Old Way

```bash
node paldo-scraper.js
```

### New Way

```bash
# Using npm scripts (recommended)
npm run scrape:summary

# Or using Node.js directly
node src/index.js summary
```

## 🔄 What Changed?

### 1. File Organization

- **Before**: Everything in `paldo-scraper.js`
- **After**: Organized in `src/` folder with modules

### 2. Configuration

- **Before**: `CONFIG` object in `paldo-scraper.js`
- **After**: Centralized in `src/config/index.js`
- **Action**: No action needed - reads from same `.env` file

### 3. Running Scrapers

- **Before**: `node paldo-scraper.js`
- **After**: `npm run scrape:summary` or `node src/index.js summary`
- **Legacy**: `npm run legacy:scrape` still works!

### 4. Importing in Code

- **Before**:
  ```javascript
  const { performLogin } = require("./paldo-scraper");
  ```
- **After**:
  ```javascript
  const { performLogin } = require("./src/utils/browser");
  const { scrapeSummaryReport } = require("./src/index");
  ```

## 🎯 Step-by-Step Migration

### For Regular Users (Just Running Scraper)

**No migration needed!** Just start using the new commands:

```bash
# New recommended way
npm run scrape:summary

# Old way still works
npm run legacy:scrape
```

### For Developers (Using in Code)

1. **Update imports**:

   ```javascript
   // Old
   const scraper = require("./paldo-scraper");

   // New
   const { scrapeSummaryReport } = require("./src/index");
   ```

2. **Update function calls** (if needed):

   ```javascript
   // Old
   await scraper.main();

   // New
   const result = await scrapeSummaryReport();
   console.log("Success:", result.success);
   ```

### For Test Writers

Update test imports:

```javascript
// Old
const { performLogin } = require("../paldo-scraper");

// New
const { performLogin } = require("../src/utils/browser");
```

### For Scheduler/Cron Users

**Before** (custom script):

```javascript
const scraper = require("./paldo-scraper");
setInterval(() => scraper.main(), 86400000);
```

**After** (use provided scheduler):

```bash
npm install node-cron
node scheduler.js
```

Or import in your own scheduler:

```javascript
const { scrapeSummaryReport } = require("./src/index");
cron.schedule("0 2 * * *", () => scrapeSummaryReport());
```

## 🆕 New Features Available

After migrating, you can:

1. **Run specific scrapers**:

   ```bash
   npm run scrape:summary
   npm run scrape:other
   ```

2. **Run all scrapers at once**:

   ```bash
   npm run scrape:all
   ```

3. **Use the built-in scheduler**:

   ```bash
   node scheduler.js
   ```

4. **Add new scrapers easily**:

   - Copy `src/scrapers/other-scraper.js`
   - Customize for your needs
   - Run with `node src/index.js your-scraper`

5. **Import in your code**:
   ```javascript
   const { scrapeSummaryReport, runAllScrapers } = require("./src/index");
   ```

## ⚡ Benefits of Migrating

- ✅ **Scalability**: Add new scrapers without touching existing code
- ✅ **Maintainability**: Clear separation of concerns
- ✅ **Reusability**: Shared utilities across scrapers
- ✅ **Scheduler-Ready**: Built for cron jobs
- ✅ **Better Testing**: Test individual modules
- ✅ **Documentation**: Comprehensive guides included

## 📝 Environment Variables

**No changes needed!** The same `.env` file works with both:

```env
APP_USERNAME=datascraper
APP_PASSWORD=superdata
API_KEY=your_api_key_here
LOGIN_URL=https://pd888.nigaxo.com/login
REPORTS_URL=https://pd888.nigaxo.com/report/summary-new
API_BASE_URL=https://pd888.vobaka.com/api/report
```

**Note**: Make sure to use `APP_USERNAME` and `APP_PASSWORD` (not `USERNAME` and `PASSWORD`) to avoid Windows conflicts.

## 🛠️ Troubleshooting

### "Cannot find module './src/index'"

**Solution**: Make sure you're in the project root directory:

```bash
cd c:\Chardie\paldo888-scraper
node src/index.js summary
```

### "Module not found: config/index"

**Solution**: The `src/` folder structure must exist. Verify:

```bash
ls src/config
ls src/utils
ls src/scrapers
```

### "dotenv not found"

**Solution**: Install dependencies:

```bash
npm install
```

### Legacy scraper works but new one doesn't

**Solution**: Check your node version (need v14+):

```bash
node --version
```

If old version, update Node.js.

## 📚 Documentation

New documentation files:

- `MODULAR-ARCHITECTURE.md` - Explains the new structure
- `CRON-SETUP.md` - How to set up scheduling
- `REFACTORING-SUMMARY.md` - Detailed summary of changes

## 💬 Need Help?

If you encounter issues during migration:

1. Try the legacy scraper first to verify environment:

   ```bash
   npm run legacy:scrape
   ```

2. Check all modules load correctly:

   ```bash
   node -e "require('./src/config/index.js'); console.log('✅ Config OK')"
   node -e "require('./src/utils/browser.js'); console.log('✅ Browser OK')"
   node -e "require('./src/utils/file.js'); console.log('✅ File OK')"
   node -e "require('./src/scrapers/summary-scraper.js'); console.log('✅ Scraper OK')"
   ```

3. Check the documentation files for detailed guides

## 🎉 Summary

**For most users**: Just start using `npm run scrape:summary` instead of `node paldo-scraper.js`

**For developers**: Update your imports to use the new modular structure

**For everyone**: The legacy scraper still works if needed!

The migration is designed to be **smooth and non-breaking**. You can migrate at your own pace while continuing to use the old scraper.
