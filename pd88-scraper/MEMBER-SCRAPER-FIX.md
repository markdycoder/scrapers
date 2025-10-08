# Member Scraper - Final Fix

## Problem Summary

The member scraper was getting `TokenMismatchException` errors (HTTP 500) when making POST requests to the API endpoint. This was due to improper CSRF token extraction.

## Root Cause

The CSRF token was not being extracted correctly from the page. Initially, the code was only checking for:

- Meta tags
- Hidden input fields
- Window objects

However, the token was actually embedded in **JavaScript code within script tags**.

## Solution

Updated the `extractCsrfToken()` function in `src/scrapers/member-scraper.js` to:

1. **Search through all script tags first** (primary method)

   - Look for patterns like: `_token = "abc123"` or `_token: "abc123"`
   - Check multiple pattern variations (csrfToken, csrf-token, \_token)

2. **Fallback to meta tags** (secondary method)

   - Check for `<meta name="csrf-token" content="...">`

3. **Check hidden inputs** (tertiary method)

   - Look for `<input type="hidden" name="_token" value="...">`

4. **Check window objects** (quaternary method)
   - Check `window._token` and `window.Laravel.csrfToken`

## Code Changes

### Before (Only checked meta tags and inputs):

```javascript
const token = await page.evaluate(() => {
  const metaTag = document.querySelector('meta[name="csrf-token"]');
  if (metaTag) return metaTag.getAttribute("content");
  // ... limited checks
});
```

### After (Comprehensive token search):

```javascript
const token = await page.evaluate(() => {
  // Method 1: Check all script tags for _token pattern
  const scripts = document.querySelectorAll("script");
  for (const script of scripts) {
    const content = script.textContent || "";
    const patterns = [
      /_token\s*[=:]\s*["']([^"']+)["']/,
      /csrfToken\s*[=:]\s*["']([^"']+)["']/,
      // ... multiple patterns
    ];
    for (const pattern of patterns) {
      const match = content.match(pattern);
      if (match && match[1]) return match[1];
    }
  }
  // ... fallback methods
});
```

## Verification Steps

### 1. Debug Script (`debug-token-sources.js`)

Created a comprehensive debug script that checks:

- ✅ Cookies (XSRF-TOKEN, laravel_session)
- ✅ Meta tags
- ✅ Hidden inputs
- ✅ Window objects
- ✅ Script content patterns
- ✅ HTML source
- ✅ Network requests

**Finding**: Token found in `Script #7` with pattern `_token = "ok6DBZyZ..."`

### 2. Test Run

```bash
npm run scrape:member
```

**Result**: ✅ Success!

```json
{
  "memberData": {
    "total": 0,
    "rows": [],
    "footer": [...]
  }
}
```

## Key Learnings

1. **Laravel CSRF Tokens**:

   - Laravel applications often embed CSRF tokens in JavaScript code
   - Tokens can be in script tags, not just meta tags or forms

2. **Token Extraction Priority**:

   - Always check script tags first for Laravel apps
   - Use multiple regex patterns to catch different formats

3. **Wait Time Matters**:

   - Added 2-second wait after navigation for JavaScript to fully load
   - This ensures the token is set before extraction

4. **Debugging Approach**:
   - Create comprehensive debug scripts to check ALL possible sources
   - Intercept network requests to see what the browser actually sends
   - Compare with manual testing in browser DevTools

## Files Modified

- `src/scrapers/member-scraper.js` - Updated `extractCsrfToken()` function
- `debug-token-sources.js` - Created comprehensive debug script (new)

## Testing Results

### Before Fix

```json
{
  "memberData": {
    "error": true,
    "status": 500,
    "response": "<!DOCTYPE html>...TokenMismatchException..."
  }
}
```

### After Fix

```json
{
  "memberData": {
    "total": 0,
    "rows": [],
    "footer": [...]
  }
}
```

## Status

✅ **RESOLVED** - Member scraper now successfully extracts CSRF token and makes API requests without errors.

## Next Steps

1. ✅ Test with date range that has actual data
2. ✅ Verify PDF capture is working
3. ✅ Add to scheduler for automated execution
4. ✅ Update documentation

---

**Date**: 2025-10-08  
**Status**: Fixed and Working ✅
