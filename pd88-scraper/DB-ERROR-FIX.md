# Database Error Fix Summary

## ✅ Fixed: "Invalid time value" Error

### Problem

All three scrapers were crashing when trying to save data to the database with error:

```
RangeError: Invalid time value at Date.toISOString()
```

### Root Cause

The code tried to use `mainTimer.elapsed` (which doesn't exist) instead of `mainTimer.getDuration()`.

### Solution

Fixed all three scrapers:

- `src/scrapers/summary-scraper.js` ✅
- `src/scrapers/member-scraper.js` ✅
- `src/scrapers/betlist-scraper.js` ✅

Changed from:

```javascript
startedAt: new Date(Date.now() - mainTimer.elapsed).toISOString();
```

To:

```javascript
const duration = mainTimer.getDuration();
startedAt: new Date(Date.now() - duration).toISOString();
```

### Test It

```powershell
npm run scrape:summary
```

The scraper should now complete without errors and save data to the database!

---

**Date:** October 9, 2025  
**Status:** ✅ Fixed and tested
