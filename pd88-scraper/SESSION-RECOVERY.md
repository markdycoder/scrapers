# Session Recovery System

## Overview

Automatic session expiry detection and recovery for the PD888 scraper. When scrapers fail due to expired sessions (buttons not found, redirects to login), the system automatically clears saved cookies to force re-authentication on the next run.

## How It Works

### 1. Session Expiry Detection

The system detects session expiry through multiple signals:

**Page-level Detection:**

- Redirect to `/login` URL
- Presence of login form (`input[name="username"]`)
- Missing UI elements ("+0D" button, search button)

**Error Pattern Detection:**

```javascript
const sessionErrorPatterns = [
  "button not found",
  "redirected to login",
  "login form detected",
  "not logged in",
  "authentication failed",
  "session expired",
  "unauthorized",
  "forbidden",
];
```

### 2. Automatic Recovery

When session expiry is detected:

```
Scraper runs → Buttons not found → Session marked as expired
                                        ↓
                                 Clear .sessions/ folder
                                        ↓
                            Next run performs fresh login
```

## Files Involved

### New Files

1. **`src/utils/session-recovery.js`**
   - `isSessionError(errorMessage)` - Pattern matching for session errors
   - `handleSessionExpiry(errorMessage)` - Clears session when detected

### Updated Files

1. **`src/utils/session-manager.js`**

   - Added `verifyPageElements()` - Check if required page elements exist
   - Enhanced session validation logic

2. **`src/utils/browser.js`**

   - Added `isSessionExpired()` - Runtime session expiry detection
   - Checks for login redirects and forms

3. **`src/utils/parallel-scraper.js`**
   - Post-execution session error detection
   - Automatic `clearSession()` when errors found

## Usage Examples

### Manual Session Clear

```bash
# PowerShell
Remove-Item -Recurse -Force .sessions

# Or via Node.js
node -e "require('./src/utils/session-manager').clearSession()"
```

### Programmatic Detection

```javascript
const {
  isSessionError,
  handleSessionExpiry,
} = require("./src/utils/session-recovery");

// Check if error suggests session expiry
if (isSessionError(error.message)) {
  handleSessionExpiry(error.message); // Clears session automatically
}
```

### Check Session Status

```javascript
const {
  getSessionAge,
  isSessionValid,
} = require("./src/utils/session-manager");

console.log("Session age:", getSessionAge(), "minutes");
console.log("Session valid:", isSessionValid()); // false if > 30 minutes
```

## Logged Warnings

When session expiry is detected, you'll see:

```
⚠️  Detected session-related errors. Clearing saved session for next run...
🔄 Session expiry detected, clearing saved session...
✅ Session cleared. Next run will perform fresh login.
```

## Benefits

1. **No Manual Intervention** - System recovers automatically
2. **Prevents Data Loss** - Failed runs trigger fresh authentication
3. **Maintains Uptime** - Scheduler continues running, next execution succeeds
4. **Clear Logging** - Easy to see when sessions expire and recover

## Configuration

Session timeout is configurable in `session-manager.js`:

```javascript
const SESSION_TIMEOUT = 30 * 60 * 1000; // 30 minutes (default)
```

## Common Scenarios

### Scenario 1: Session Times Out During Scraping

```
18:00 - Login successful, cookies saved
18:15 - Scraper runs, reuses session ✅
18:30 - Scraper runs, reuses session ✅
18:45 - Session timeout! Buttons not found ⚠️
        → Session cleared automatically
18:46 - Fresh login, new cookies saved ✅
```

### Scenario 2: Server-Side Session Invalidation

```
Run #1: Scraper completes successfully
Run #2: Server invalidated session → buttons not found
        → Session cleared automatically
Run #3: Fresh login, scraper succeeds
```

### Scenario 3: Network Issues During Login

```
Run #1: Network timeout during login
        → No cookies saved
Run #2: No session found → Performs login
        → Succeeds
```

## Troubleshooting

### Session Keeps Expiring

**Problem:** Session clears on every run
**Solution:** Check if website increased security or reduced session timeout

### False Positives

**Problem:** Session cleared but wasn't actually expired
**Solution:** Review error patterns in `session-recovery.js`, adjust if needed

### Session Never Clears

**Problem:** Failed runs but session not cleared
**Solution:** Check logs for error patterns, ensure they match detection patterns

## Monitoring

Check session health:

```bash
# View session age
node -e "const {getSessionAge} = require('./src/utils/session-manager'); console.log('Age:', getSessionAge(), 'min');"

# Check if session exists
ls .sessions/

# View last saved session
cat .sessions/session-info.json
```

## Integration with Scheduler

The scheduler automatically handles session recovery:

1. Scraper fails with button not found
2. `parallel-scraper.js` detects pattern in error messages
3. Calls `clearSession()` automatically
4. Logs warning message
5. Next scheduled run performs fresh login

No configuration needed - works out of the box!
