# 401 Error Fix - Session Expiration Handling

## Problem

The scraper was frequently encountering 401 (Unauthorized) errors in production:

```
[2026-01-07 11:27:05] ❌ Failed to fetch data: API request failed with status 401
Error: API request failed with status 401
    at DailyWinlossScraper.fetchData
```

### Root Cause

The **daily-winloss-scraper** only handled **419 errors** (CSRF token expired) but didn't handle **401 errors** (session/authentication expired).

When the session expires:

- Token extraction still succeeds (extracts token from cached page)
- But API requests fail with 401 because the session cookies are invalid
- Scraper crashes without attempting to re-authenticate

## Solution

Added explicit 401 error handling to [src/scrapers/daily-winloss-scraper.js](src/scrapers/daily-winloss-scraper.js):

### Key Differences Between 401 and 419

| Error   | Meaning                 | Fix Required                                 |
| ------- | ----------------------- | -------------------------------------------- |
| **401** | Session expired/invalid | Re-authenticate (full login) + refresh token |
| **419** | CSRF token expired only | Just refresh token (session still valid)     |

### Implementation

```javascript
// Handle 401 - Authentication failed (session expired)
if (response.status === 401) {
  await this.logger.warn(
    "⚠️  Authentication failed (401), session expired - re-authenticating..."
  );

  // Invalidate cached token
  this.csrfExtractor.invalidateToken(this.getCsrfPath());

  // Re-authenticate (refreshes session cookies)
  await this.coordinatedLogin();

  // Extract fresh token
  const newToken = await this.csrfExtractor.extractToken(
    this.page,
    this.getCsrfPath()
  );

  // Retry request with new session and token
  // ... retry logic ...
}
// Handle 419 - Token expired (session still valid)
else if (response.status === 419) {
  // Only refresh token, no re-authentication needed
}
```

### Error Recovery Flow

```
API Request → 401 Error
    ↓
Invalidate cached token
    ↓
Re-authenticate (coordinatedLogin)
    ↓
Extract fresh token
    ↓
Retry API request
    ↓
Success or throw error
```

## Other Scrapers

Other scrapers were already handling 401 errors properly through their catch blocks:

- ✅ **online-member-scraper** - Has catch block with re-authentication
- ✅ **agent-winloss-scraper** - Has catch block with re-authentication
- ✅ **member-inquiry-scraper** - Has catch block with re-authentication
- ✅ **member-banks-scraper** - Has catch block with re-authentication
- ✅ **summary-scraper** - Has comprehensive retry logic with re-authentication
- ✅ **daily-winloss-scraper** - Now fixed with explicit 401 handling

## Benefits

1. **Automatic Recovery** - Scrapers automatically recover from session expiration
2. **No Manual Intervention** - Production runs continue without admin intervention
3. **Coordinated Login** - Uses lock manager to prevent multiple simultaneous logins
4. **Session Reuse** - If another scraper just authenticated, cookies are reused

## Testing

To test the fix in production, monitor logs for:

- ✅ Successful 401 recovery: `⚠️ Authentication failed (401), session expired - re-authenticating...`
- ✅ Followed by: `✓ Used session from concurrent authentication` (if another scraper authenticated)
- ✅ Or successful re-login and data fetch

## Date Fixed

January 7, 2026
