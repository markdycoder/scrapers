# Copilot Instructions for PD888 Scraper

## Project Overview

**Production web scraping system** for PD888 betting platform. Runs scheduled data collection across 4 scrapers (Summary, Member, Betlist, Credit Statement) using Playwright browser automation. Stores results in JSON/PDF files and PostgreSQL database. Optional Backblaze B2 cloud backup (disabled by default). Production scheduler runs **every 1 minute** via node-cron.

**Performance**: Parallel execution mode (v2.0+) runs all scrapers simultaneously in multiple tabs within single browser session for 2-3x speed improvement (~25-30s execution time).

## Architecture

### Modular Scraper System

```
src/
├── index.js              → Orchestrator: runs scrapers by name, exports functions
├── config/
│   ├── index.js          → CONFIG object, endpoint arrays, env vars
│   └── database.js       → PostgreSQL pool with SSL support
├── scrapers/
│   ├── summary-scraper.js
│   ├── member-scraper.js
│   ├── betlist-scraper.js
│   ├── credit-statement-scraper.js
│   └── other-scraper.js  → Template for new scrapers
└── utils/
    ├── browser.js        → launchBrowser, performLogin, fetchApiData
    ├── file.js           → generateTimestamp, getMinuteInterval, save functions
    ├── logger.js         → createTimer, logInfo/Success/Error/Warning
    ├── html-parser.js    → parseMemberLink, parseDateTime, stripHtmlTags
    ├── db-operations.js  → insertScrapeRun, bulk insert functions
    ├── parallel-scraper.js → runScrapersInParallel orchestration
    ├── session-manager.js → saveCookies, loadCookies, persistent sessions
    ├── session-recovery.js → handleSessionExpiry, auto-recovery
    └── b2-upload.js      → Backblaze B2 cloud backup (optional)
```

**Scraper Function Pattern**: Each scraper exports async function returning `{ success: boolean, error?: string, outputPath?: string, runId?: string }`.

**Standard Workflow** (all scrapers follow this):

1. Test DB connection with `testConnection()` (gracefully degrades if unavailable)
2. Launch browser and login via `performLogin(page)` OR use shared session (parallel mode)
3. Navigate to target page and fetch API data via `fetchApiData(page, url, requestBody)`
4. Save to timestamped folders: `{scraper}-YYYY-MM-DD/{scraper}-TIMESTAMP_{INTERVAL_NUMBER}/`
5. Insert data to database via `db-operations.js` bulk insert functions in transaction
6. Upload to Backblaze B2 if `B2_UPLOAD_ENABLED=true` (disabled by default)
7. Return success result object

**Execution Modes**:

- **Standalone**: Each scraper launches own browser, independent login (backward compatible)
- **Parallel**: All scrapers share one browser with multiple tabs, single login (~2-3x faster) - orchestrated by `parallel-scraper.js`

### Database Schema

**Parent-Child Pattern**: 8 tables with single-run tracking:

- **scrape_runs** (parent): Tracks each scrape execution

  - Columns: `run_id` (PK), `scrape_type` (enum: 'summary'|'member'|'betlist'|'credit-statement'), `scrape_date`, `scrape_interval_number` (0-1439), `status` (enum: 'pending'|'running'|'completed'|'failed'), `started_at`, `completed_at`
  - **Critical**: `scrape_interval_number` exists ONLY here (normalized in migration 008, converted to 1-min in migration 012)

- **Child tables** (all reference `scrape_run_id` with CASCADE delete):
  - `summary_transaction`, `summary_bonus`, `summary_winlose`
  - `members`, `betlist`, `credit_statements`

**1-Minute Interval System**:

- Calculated via `getMinuteInterval()` in `src/utils/file.js`
- Values: 0-1439 per day (0=00:00, 1=00:01, ..., 1439=23:59)
- Formula: `hours * 60 + minutes`
- Only stored in `scrape_runs` table, joined for child table queries

**Duplicate Prevention**:

- All child inserts use `ON CONFLICT DO NOTHING` pattern
- Betlist uses composite UNIQUE `(bet_datetime, reference_number, member_username)` because `reference_number` can be "0" for multiple bets (source system bug)
- Returns `{ inserted: number, skipped: number }` counts for tracking

### Configuration Management

**Centralized in `src/config/index.js`**:

```javascript
CONFIG = {
  CREDENTIALS: { USERNAME, PASSWORD },  // Use APP_USERNAME/APP_PASSWORD in .env
  URLS: { LOGIN, REPORTS, API_BASE },
  API: { KEY, HEADERS },
  BROWSER: { HEADLESS: true, VIEWPORT: {width: 1280, height: 670} },
  PDF: { FORMAT: "A3", LANDSCAPE: true, PRINT_BACKGROUND: true },
  TIMEOUTS: { PAGE_LOAD: 2000, LOGIN: 5000, REPORTS: 5000, BETWEEN_REQUESTS: 3000 },
  B2: { ENABLED, APPLICATION_KEY_ID, APPLICATION_KEY, BUCKET_ID, FOLDER_PREFIX }
}

// Endpoint Arrays
SUMMARY_ENDPOINTS = [{ url, name, description }, ...]
MEMBER_ENDPOINT = { url, name, description }
BETLIST_ENDPOINT = { url, name, description }
CREDIT_STATEMENT_ENDPOINT = { url, name, description }
```

**Environment Variables** (via dotenv):

- **Important**: Use `APP_USERNAME`/`APP_PASSWORD` (NOT `USERNAME`/`PASSWORD`) to avoid Windows system variable conflicts
- **2Captcha**: `TWOCAPTCHA_API_KEY` for automated Cloudflare Turnstile solving (optional)
- **Proxy**: `PROXY_SERVER` for proxy support (optional, format: `host:port`)
- See `.env.example` for complete template

### Database Connection

**Connection pooling** via `src/config/database.js`:

```javascript
// Pool configuration from env vars
pool = new Pool({
  host: DB_HOST || 'localhost',
  port: DB_PORT || 5432,
  database: DB_NAME || 'paldo888_scraper',
  user: DB_USER || 'postgres',
  password: DB_PASSWORD,
  max: DB_POOL_MAX || 10,
  connectionTimeoutMillis: DB_CONNECT_TIMEOUT || 60000,  // 60s for cloud DBs
  ssl: DB_SSL === 'true' ? { rejectUnauthorized: ... } : false  // For Linode/AWS
});
```

**Usage Pattern**:

- Use `getClient()` for transactions, always release in `finally` block
- Use `testConnection()` before scraping to gracefully degrade if DB unavailable
- **SSL**: Set `DB_SSL=true` in `.env` for cloud databases (Linode/Akamai, AWS RDS, etc.)

## Key Workflows

### Running Scrapers

```bash
# Individual scrapers
npm run scrape:summary|member|betlist|credit-statement

# All scrapers sequentially (5s delay between) - Legacy
npm run scrape:all

# All scrapers in parallel (2-3x faster, single browser) - RECOMMENDED
npm run scrape:all:parallel

# Production scheduler (5-min intervals, parallel mode by default)
node scheduler.js

# Database operations
npm run db:migrate          # Run migrations
npm run db:test             # Test connection
```

**Direct Node.js**:

```bash
node src/index.js summary                  # Single scraper
node src/index.js all                      # Sequential
node src/index.js all parallel             # Parallel (fast)
```

### Parallel Execution Pattern

Scrapers accept optional `options` parameter for parallel mode:

```javascript
const result = await scrapeSummaryReport({
  browser: sharedBrowser, // Existing browser instance
  page: newTab, // New tab in existing browser
  dbConnected: true, // DB status from parent
  sharedSession: true, // Skip login, use shared session
});
```

**Orchestrated by `src/utils/parallel-scraper.js`**:

1. Launch single browser with `launchBrowser()`
2. Create browser context for session sharing
3. Load saved cookies with `loadCookies(context)` OR perform login once with `performLogin(loginPage)`
4. Create abort controller for early termination on session expiry
5. Create array of scraper promises with individual `context.newPage()` tabs
6. Execute `Promise.all(scraperPromises)` for true parallelism
7. **Session Expiry Detection**: First scraper detecting session error immediately calls `abortController.abort()` to stop other scrapers
8. Aggregate results from all scrapers
9. Save session cookies with `saveCookies(context)` for next run
10. Close browser in `finally` block

**Abort Controller Pattern** (prevents CPU spikes on session expiry):

```javascript
const abortController = new AbortController();
let sessionExpired = false;

// Pass abort signal to each scraper
const result = await scraperFunction({
  browser,
  page,
  dbConnected,
  sharedSession: true,
  abortSignal: abortController.signal,
});

// Check result immediately after completion
if (!result.success && isSessionError(result.error)) {
  if (!sessionExpired) {
    sessionExpired = true;
    abortController.abort(); // Stop all other scrapers
  }
}
```

### Session Management

**Persistent sessions** via `.sessions/` directory (auto-created):

- **Cookie storage**: `saveCookies(context)` saves session after successful login to `.sessions/cookies.json`
- **Cookie loading**: `loadCookies(context)` reuses saved session (30-min timeout) - skips login for faster execution
- **Auto-recovery**: `handleSessionExpiry(error)` detects session errors and clears cookies to force fresh login
- **Session info**: `.sessions/session-info.json` tracks save time and cookie count

**Usage Pattern** (scheduler uses this by default):

```javascript
const context = await browser.newContext();
const cookiesLoaded = await loadCookies(context);

if (!cookiesLoaded) {
  // Fresh login required
  await performLogin(loginPage);
  await saveCookies(context); // Save for next run
}
// Reuse context across multiple scrapers (parallel mode)
```

**Session Recovery**:

- Scrapers automatically detect session expiry via `isSessionError(errorMessage)`
- **Error Patterns Detected**:
  - `"button not found"` - Login button missing (already logged in or session issue)
  - `"redirected to login"` - Unexpected redirect to login page
  - `"login form detected"` - Login form appeared when shouldn't be there
  - `"not logged in"` - Explicit authentication failure
  - `"authentication failed"` - API returned auth error
  - `"session expired"` - Session timeout message
  - `"unauthorized"` / `"forbidden"` - HTTP 401/403 errors
- On detection: Calls `clearSession()` to remove `.sessions/` directory, forces fresh login on next run
- Prevents cascading failures in production scheduler

**Integration Example** (from scrapers):

```javascript
try {
  // Scraper logic
  await fetchApiData(page, url, requestBody);
} catch (error) {
  logError("Scraper failed", error);

  // Automatically handle session expiry
  const sessionCleared = handleSessionExpiry(error.message);
  if (sessionCleared) {
    // Next run will perform fresh login
    return { success: false, error: "SESSION_EXPIRED" };
  }

  // Other error handling
  throw error;
}
```

**Scheduler Integration** (production):

```javascript
catch (error) {
  // Detect browser closure or session errors
  const isBrowserError = error.message?.includes("browser has been closed");
  const isSessionError = error.message?.includes("SESSION_EXPIRED");

  if (isBrowserError || isSessionError) {
    clearSession(); // Force fresh login next run
    await persistentBrowser?.close();
    persistentBrowser = null;
    persistentContext = null;
  }
}
```

### HTML Data Extraction

API responses contain HTML strings. Use `src/utils/html-parser.js`:

- `parseMemberLink(html)` → `{ username, memberId, url }`
  - Handles `<a href="/detail?mid=10">user</a>`
  - Handles `<a href="#" onclick="parent.addPanel(..., 'https://.../member/detail/45', ...)">user</a>`
- `parseMemberCountLink(html)` → `{ count, url }` - extracts count from onclick links
- `parseGameName(html)` → extracts game name from betlist detail field
- `parseDateTime(datetime)` → converts "YYYY/MM/DD HH:MM:SS" or "YYYY-MM-DD HH:MM:SS" to ISO format
- `stripHtmlTags(html)` → cleans HTML to plain text
- `parseDetailUrl(html)` → extracts URL from onclick attributes
- `parseDecimal(value)`, `parseInteger(value)` → safe number parsing with null handling

### Database Operations

**Transaction wrapper pattern** (from `db-operations.js`):

```javascript
const client = await getClient();
await client.query("BEGIN");
try {
  // Bulk insert with ON CONFLICT DO NOTHING
  const result = await bulkInsertSummaryTransactions(client, runId, data);
  logInfo(`Inserted: ${result.inserted}, Skipped: ${result.skipped}`);

  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release(); // ALWAYS release client
}
```

**Bulk Insert Functions**:

- `insertScrapeRun(runData)` - Create/update parent run record
- `updateScrapeRunStatus(runId, status, errorMessage)` - Update status
- `insertSummaryTransactions(client, runId, rows)` - Summary transactions
- `insertSummaryBonus(client, runId, rows)` - Summary bonus
- `insertSummaryWinlose(client, runId, rows)` - Summary win/loss
- `insertMembers(client, runId, rows)` - Member data
- `insertBetlist(client, runId, rows)` - Betlist (returns inserted/skipped counts)
- `insertCreditStatements(client, runId, rows)` - Credit statements

All return `{ inserted: number, skipped: number }` for tracking.

### Adding a New Scraper

1. **Copy template**: `src/scrapers/other-scraper.js`
2. **Customize**:
   - Update endpoint URL and API request body
   - Modify data extraction logic
   - Update folder naming (use `{scraper-name}-YYYY-MM-DD/`)
3. **Add to orchestrator**: Export in `src/index.js` and add case in `runScraper()` switch
4. **Database**:
   - Create migration: `migrations/00X_create_{scraper}_table.sql`
   - Add FK to `scrape_runs.run_id` with `ON DELETE CASCADE`
   - Add scrape*type to enum: `migrations/00X_add*{scraper}\_to_scrape_type.sql`
5. **Bulk insert**: Add function to `src/utils/db-operations.js` following pattern
6. **NPM script**: Add to `package.json`: `"scrape:{name}": "node src/index.js {name}"`
7. **Parallel support**: Add to `scraperConfigs` array in `src/index.js` `runAllScrapersParallel()`

### Production Scheduler

**Persistent Browser Pattern** (`scheduler.js`):

```javascript
// Global state - browser persists across runs
let persistentBrowser = null;
let persistentContext = null;

// Every 1 minute
cron.schedule("* * * * *", async () => {
  try {
    // Reuse browser and context from previous run
    const results = await runAllScrapersParallel(
      persistentBrowser,
      persistentContext
    );

    // Update for next run (will be null if session expired)
    persistentBrowser = results.browser;
    persistentContext = results.context;
  } catch (error) {
    // Error recovery: close browser and clear session
    clearSession();
    await persistentBrowser?.close();
    persistentBrowser = null;
    persistentContext = null;
  }
});
```

**Features**:

- **Persistent browser**: Single browser instance reused across all scheduled runs
- **Session cookies**: Login once, reuse for ~30 minutes (saves ~15s per run)
- **Graceful shutdown**: `Ctrl+C` closes browser cleanly before exit
- **Auto-recovery**: Detects browser/session errors, resets state automatically
- **Log cleanup**: Keeps last 30 days of logs, auto-deletes older files

**Graceful Shutdown** (SIGINT handler):

```javascript
process.on("SIGINT", async () => {
  console.log("🛑 Shutdown signal received");
  if (persistentBrowser) {
    await persistentBrowser.close();
  }
  process.exit(0);
});
```

### API Communication Pattern

**Standard request** (all endpoints):

```javascript
const requestBody = {
  website: "0",
  currency: "PHP",
  date_from: dateString, // YYYY-MM-DD
  date_to: dateString,
  sort: "",
  order: "",
};

const response = await fetchApiData(page, url, requestBody);
// Returns: { rows: [...], footer?: [...] } or { error: true, ... }
```

**Browser automation sequence**:

1. `launchBrowser()` - Returns Playwright browser (headless by default), supports proxy via `PROXY_SERVER` env var
2. `performLogin(page)` - Navigate, fill credentials, solve Cloudflare Turnstile (if 2Captcha enabled), click submit with waitForNavigation
3. `navigateToPage(page, url)` - Navigate and wait for page load
4. `fetchApiData(page, url, body)` - Evaluate fetch in browser context, return parsed JSON
5. Wait pattern: Use `page.waitForTimeout(CONFIG.TIMEOUTS.*)` between operations
6. Always close browser in `finally` block

**Cloudflare Bypass** (optional):

- Set `TWOCAPTCHA_API_KEY` in `.env` to enable automatic Turnstile solving
- Uses `@2captcha/captcha-solver` package for CAPTCHA solving
- Integrated into `performLogin()` - transparent to scrapers
- Adds ~10-20s to login time when CAPTCHA present

## Testing & Debugging

### Test Suite

- **47 Jest tests** with **67% coverage**
- Run: `npm test` (watch: `npm run test:watch`, coverage: `npm run test:coverage`)
- Test files: `__tests__/{utils,browser-actions,api-fetching,file-operations,config}.test.js`

### Debug Utilities

Files in `debug/` directory for isolated testing:

- `debug-member-scraper.js` → Test member page interaction
- `debug-date-inputs.js` → Validate date pickers
- `test-member-endpoint.js` → Verify API responses

**Debug Mode**: Set `CONFIG.BROWSER.HEADLESS = false` in `src/config/index.js` to see browser

### Logging System

**Production logging** via `src/utils/logger.js`:

```javascript
// Timer pattern for duration tracking
const timer = createTimer("Operation Name");
timer.start();
// ... do work ...
const duration = timer.end(); // Returns milliseconds, auto-logs

// Log levels
logInfo("Info message");
logSuccess("Success message");
logError("Error message", error);
logWarning("Warning message");

// Output: Console + File (logs/scraper-YYYY-MM-DD.log)
```

**Features**:

- Console + file output: All logs written to `logs/scraper-YYYY-MM-DD.log`
- Auto-cleanup: `cleanupOldLogs(30)` keeps last 30 days
- Timer tracking: `createTimer()` for measuring operation duration
- Scraper result formatting: `logScraperResult(scraperName, result)`

## Troubleshooting

### Common Issues

**1. Session/Login Problems**

```bash
# Symptoms: "button not found", "redirected to login"
# Solution: Clear saved session and retry
rm -rf .sessions/
node src/index.js summary  # Will perform fresh login
```

**2. Database Connection Failures**

```bash
# Test connection
npm run db:test

# Common fixes:
# - Check DB_HOST, DB_PORT in .env
# - Set DB_SSL=true for cloud databases (Linode, AWS RDS)
# - Increase DB_CONNECT_TIMEOUT=60000 for slow connections
# - Check firewall/security group rules
```

**3. Browser/Playwright Issues**

```javascript
// Debug Mode: See browser actions
// Edit src/config/index.js:
BROWSER: { HEADLESS: false, ... }

// Common fixes:
// - Delete node_modules/playwright and reinstall: npx playwright install chromium
// - Check proxy configuration if using PROXY_SERVER
// - Increase timeouts in CONFIG.TIMEOUTS
```

**4. Parallel Execution Hangs**

```bash
# Symptoms: Scrapers start but never complete
# Solution: Reset persistent browser state
# Kill scheduler: Ctrl+C
# Clear session: rm -rf .sessions/
# Restart: node scheduler.js
```

**5. Duplicate Data in Database**

```sql
-- Check for duplicates (should be none due to UNIQUE constraints)
SELECT reference_number, bet_datetime, member_username, COUNT(*)
FROM betlist
GROUP BY reference_number, bet_datetime, member_username
HAVING COUNT(*) > 1;

-- Solution: Duplicates are prevented by ON CONFLICT DO NOTHING
-- If found, check migration 011 applied: node verify-migration.js
```

**6. Cloudflare CAPTCHA Blocking**

```bash
# Symptoms: "Cloudflare challenge detected"
# Solutions:
# 1. Enable 2Captcha (paid service):
TWOCAPTCHA_API_KEY=your_key_here

# 2. Use proxy server:
PROXY_SERVER=host:port

# 3. Use session persistence (already enabled in scheduler)
# Reuses cookies, bypasses CAPTCHA after first login
```

**7. Scraper Returns Empty Data**

```javascript
// Debug: Check API response
const response = await fetchApiData(page, url, requestBody);
console.log("API Response:", JSON.stringify(response, null, 2));

// Common causes:
// - Date range has no data
// - Session expired (check for error: true in response)
// - API endpoint changed (check CONFIG.API URLs)
```

### Debug Workflow

1. **Check logs**: `Get-Content logs\scraper-$(Get-Date -Format 'yyyy-MM-dd').log -Tail 100`
2. **Test DB**: `npm run db:test`
3. **Clear session**: `rm -rf .sessions/`
4. **Run single scraper**: `node src/index.js summary` (faster than parallel for debugging)
5. **Enable headless=false**: Temporarily edit `src/config/index.js`
6. **Check API responses**: Add `console.log()` in `fetchApiData()` calls

### Performance Issues

**Slow execution**:

- Use parallel mode: `npm run scrape:all:parallel` (~25-30s vs 60-90s)
- Enable session persistence: Scheduler automatically reuses cookies (skips login)
- Disable B2 uploads: Set `B2_UPLOAD_ENABLED=false` (default)

**High CPU usage (150-300% spikes)**:

- **Root cause**: Session expires mid-execution, all 4 scrapers continue making failed requests
- **Solution**: Abort controller implemented (v2.1+) - when one scraper detects session expiry, immediately aborts other scrapers
- **Pattern**: First scraper to detect session error calls `abortController.abort()`, stopping all parallel operations
- **Benefit**: Reduces CPU spike from 300% to <50% during session expiry, saves ~10-15s of wasted API calls

**High memory usage**:

- Browser not closing: Check for missing `finally { await browser.close(); }` blocks
- Persistent browser accumulating tabs: Scheduler handles this automatically
- Too many parallel scrapers: Limit to 4 (current default)

## Project Conventions

### File Naming

- **Folders**: `{scraper-type}-YYYY-MM-DD/{scraper-type}-TIMESTAMP_{INTERVAL_NUMBER}/`
  - Example: `summary-2025-11-02/summary-2025-11-02T09-35-00-123Z_0575/`
- **Timestamps**: ISO format with colons → hyphens (e.g., `2025-11-02T09-35-00-123Z`)
- **Files**: `{scraper-name}-{timestamp}.{json|pdf}`

### Browser Automation

- **Headless by default**: Set `CONFIG.BROWSER.HEADLESS = false` for debugging
- **Fixed viewport**: 1280x670 pixels
- **Proxy support**: Configure `PROXY_SERVER=host:port` in `.env` for IP rotation
  - Format: `host:port` (no protocol prefix)
  - Applied in `launchBrowser()`: `{ proxy: { server: 'http://host:port' } }`
  - Helps bypass Cloudflare detection and rate limits
- **Anti-detection**: Disables automation flags (`--disable-blink-features=AutomationControlled`)
- **Wait pattern**: Use `page.waitForTimeout(CONFIG.TIMEOUTS.*)` between operations
- **Login sequence**: Navigate → Fill credentials → Solve CAPTCHA (if enabled) → Click submit with `waitForNavigation`
- **Rate limiting**: 3-5 second delays between requests (see `TIMEOUTS.BETWEEN_REQUESTS`)
- **PDF capture**: Must be from SAME page load as API data for synchronization
- **Timeout handling**: Gracefully handles network timeouts, proceeds if already authenticated

### Error Handling

- **Graceful DB degradation**: Scrapers continue if DB connection fails (log warnings only)
- **Try-catch everywhere**: Main function wraps entire scraper flow
- **Browser cleanup**: Always close in `finally` block
- **Status tracking**: Update `scrape_runs.status` to 'failed' on errors with error message
- **Client release**: Always release DB clients in `finally` block

## Migration System

**Location**: `migrations/` directory, run via `run-migrations.js`

**Pattern**:

- Naming: `00X_description.sql` (sequential: 001→002→003...)
- Master file: `run_all_migrations.sql` executes all in order
- Each migration is idempotent (uses `IF NOT EXISTS`, `DO NOTHING`, etc.)

**Recent Migrations**:

- 007: Added `scrape_5m_number` to scrape_runs
- 008: Removed `scrape_5m_number` from child tables (normalization)
- 009: Added `credit_statements` table (21 columns with member extraction)
- 010: Added 'credit-statement' to scrape_type enum constraint
- 011: Added composite UNIQUE constraint on betlist `(bet_datetime, reference_number, member_username)`
- 012: Converted to 1-minute intervals - renamed `scrape_5m_number` → `scrape_interval_number`, updated constraint to 0-1439

**Running**:

```bash
node run-migrations.js                                          # All migrations
psql -U postgres -d paldo888_scraper -f migrations/00X_name.sql # Manual
```

## Cloud Backup (Optional)

**Backblaze B2** integration via `src/utils/b2-upload.js`:

- **Default**: DISABLED (`B2_UPLOAD_ENABLED=false`) for maximum speed
- **When enabled**: Uploads entire output folder after successful scrape (adds 3-5s per scraper)
- **Recommendation**: Use separate async upload service instead of inline uploads
- **Required env vars**: `B2_APPLICATION_KEY_ID`, `B2_APPLICATION_KEY`, `B2_BUCKET_ID`
- **Path generation**: `generateB2FolderPath(scraper, date, timestamp)` for consistent cloud naming

**Enable inline** (not recommended for production):

```bash
# .env
B2_UPLOAD_ENABLED=true
```

## Documentation Files

- **README.md**: Main user guide with setup instructions
- **QUICKSTART.md**: Fast setup guide
- **DATABASE-SETUP.md**: PostgreSQL installation and schema details
- **CRON-SETUP.md**: Scheduling guide (node-cron, Windows Task Scheduler, systemd)
- **PARALLEL-EXECUTION.md**: Parallel scraping guide with performance comparison
- **SESSION-COOKIES.md**: Session persistence and cookie management guide
- **SESSION-RECOVERY.md**: Session recovery and error handling documentation
- **API.md**: Endpoint reference and request/response formats
- **TESTING.md**: Test suite documentation
- **CHANGELOG.md**: Version history
- **migrations/README.md**: Database migration guide
- **CREDIT-STATEMENT-SETUP-COMPLETE.md**: Credit statement scraper complete guide
- **CREDIT-STATEMENT-DATA-STRUCTURE.md**: Credit statement data structure and queries

## Critical Notes

1. **1-Minute Interval System**: Scheduler runs every minute. Each run gets unique `scrape_interval_number` (0-1439 calculated by `getMinuteInterval()`)

2. **Database Connection Pooling**: Use `pool` from `src/config/database.js`, always release clients in `finally` blocks. Max 10 clients, 60s timeout for cloud DBs.

3. **SSL for Cloud Databases**: Set `DB_SSL=true` in `.env` for Linode/Akamai, AWS RDS, or other managed PostgreSQL instances. Uses `{ rejectUnauthorized: true }` by default.

4. **Rate Limiting**: 3-5 second delays between scrapers (`TIMEOUTS.BETWEEN_REQUESTS`) to avoid detection. Configured in `CONFIG.TIMEOUTS`.

5. **PDF Capture**: Must be captured from SAME page load as API data for synchronization. Never navigate between API fetch and PDF capture.

6. **Windows Path Handling**: Use `path.join()` for cross-platform compatibility. Never use backslashes in code.

7. **Environment Variables**: Never commit `.env` file (see `.env.example` template). Use `APP_USERNAME`/`APP_PASSWORD` to avoid Windows conflicts.

8. **Betlist Duplicate Prevention**: Uses composite UNIQUE constraint on `(bet_datetime, reference_number, member_username)` because `reference_number` can be "0" for multiple bets (source system bug). All inserts use `ON CONFLICT DO NOTHING` and return `{ inserted, skipped }` counts.

9. **Parallel Mode**: Default for scheduler. Uses shared browser context for session persistence across tabs. ~2-3x faster than sequential.

10. **Transaction Pattern**: Always wrap DB inserts in BEGIN/COMMIT/ROLLBACK with try-catch-finally. Use `getClient()` not `pool.query()` for transactions.

11. **Scheduler Persistence**: Production scheduler (`scheduler.js`) maintains persistent browser and context across runs. On error, automatically resets state (closes browser, clears session). Do NOT manually close browser in scrapers when running in parallel mode with shared browser.

12. **Graceful Shutdown**: Scheduler handles SIGINT (Ctrl+C) to close browser before exit. Always include graceful shutdown handlers in long-running processes.

13. **Error Recovery Strategy**: Session errors trigger automatic recovery (clear cookies, reset browser). Browser closure errors force fresh browser launch. All handled transparently by scheduler.

## Common Tasks

**Check recent logs**:

```powershell
# PowerShell (Windows)
Get-Content logs\scraper-$(Get-Date -Format 'yyyy-MM-dd').log -Tail 50
```

**Test DB connection**:

```bash
npm run db:test
```

**Manual migration**:

```bash
psql -U postgres -d paldo888_scraper -f migrations/00X_name.sql
```

**Clear old data**:

```bash
node cleanup-database.js  # Removes old scrape runs (cascades to children)
```

**List DB structure**:

```bash
node list-tables.js       # Shows all tables and row counts
```

**Verify migration**:

```bash
node verify-migration.js  # Checks migration 008 normalization
```

**Debug scraper** (non-headless):

```javascript
// Temporarily edit src/config/index.js
BROWSER: { HEADLESS: false, ... }
```

**Check for duplicate bets**:

```sql
SELECT reference_number, bet_datetime, COUNT(*)
FROM betlist
GROUP BY reference_number, bet_datetime
HAVING COUNT(*) > 1;
```
