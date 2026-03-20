# Yume Scraper - AI Development Guide

## Quick Reference

**Purpose:** Automated web scraper for Yume gaming platform using Playwright with modular SOLID architecture.

**Tech Stack:** Node.js (ES Modules), Playwright, PostgreSQL, node-cron, date-fns, AWS S3 SDK (Backblaze B2 S3-compatible), dotenv

**Execution Modes:**

1. **Standalone** - Each scraper launches own browser (individual execution)
2. **Sequential** - Scrapers run one after another via process spawning (legacy scheduler)
3. **Parallel** - Multiple scrapers in single browser with multiple tabs (NEW, RECOMMENDED)

**Key Files:**

- `agent-winloss.js` / `summary.js` / `member-banks.js` / `online-member.js` / `member-inquiry.js` / `betlist.js` / `daily-winloss.js` - Entry points (initialize Config, Logger, Scraper)
- `src/scrapers/base-scraper.js` - Template Method pattern base class (all scrapers extend this)
  - `run()` - Standard standalone execution
  - `runParallel()` - NEW: Parallel execution with shared browser
- `src/config/config.js` - Centralized environment configuration (validates on init)
- `scheduler.js` - Legacy sequential scheduler with process spawning
- `scheduler-parallel.js` - NEW: Parallel execution scheduler with persistent browser
- `src/core/parallel-scraper.js` - NEW: Parallel execution orchestrator
- `ecosystem.config.cjs` - PM2 configuration (sequential mode)
- `ecosystem-parallel.config.cjs` - NEW: PM2 configuration (parallel mode)
- `src/core/` - Single-purpose utilities (auth, browser, csrf, logger, session, lock-manager)
- `src/storage/` - Storage backends (file, b2, database) following DIP

**Common Commands:**

```bash
# Individual scrapers (standalone mode)
npm start                    # Agent winloss scraper
npm run summary              # Summary scraper
npm run member-banks         # Member banks scraper (pagination + checkpointing)
npm run online-member        # Online member scraper
npm run member-inquiry       # Member inquiry scraper
node daily-winloss.js        # Daily win/loss scraper (today's date, single-record UPSERT)
node betlist.js              # Betlist scraper (auto time window with gap detection)
node betlist.js "2026-01-07 14:00:00" "2026-01-07 15:10:00"  # Manual date range

# Schedulers
npm run scheduler            # Legacy sequential scheduler (process spawning)
npm run scheduler:parallel   # NEW: Parallel scheduler (2-3x faster, RECOMMENDED)

# Production deployment
npm run pm2:start:prod       # Sequential mode
npm run pm2:start:parallel   # NEW: Parallel mode (RECOMMENDED)

# Setup
npm run install-browser      # Install Playwright Chromium (required first-time setup)
```

**Critical Patterns:**

1. All scrapers extend `BaseScraper` and implement: `getScraperName()`, `fetchData()`, `processData()`, `saveToDatabase()` (optional)
2. **Two execution modes**:
   - `run()` - Standalone/sequential mode (launches own browser)
   - `runParallel()` - NEW: Parallel mode (uses shared browser/context/page)
3. **Automatic retry logic** - All scrapers handle 419 CSRF token expiration with up to 3 retry attempts via token refresh
4. Session cookies reused to avoid repeated logins (`session-cookies.json` + `session-info.json` with 30-min timeout)
5. Multi-strategy CSRF token extraction (meta tag → hidden input → JS variables → regex) in `src/core/csrf.js`
6. Output organized: `output/YYYY/MM/DD/{scraper}/{interval}/{json,html}/` (interval: 1m, 5m, 10m, etc.)
7. Database save fails gracefully - JSON/HTML always saved even if DB unavailable
8. **Lock-based authentication** prevents simultaneous logins when multiple scrapers detect session expiry (prevents CPU spikes)
9. **Abort controller** in parallel mode - early termination on session expiry prevents wasted resources
10. **Persistent browser** in parallel scheduler - reused between runs for ~70% performance improvement
11. **Browser recycling** (NEW) - Automatic browser restart every 6 hours (360 executions) to prevent memory leaks and maintain stability

## Project Overview

Automated web scraper for Yume gaming platform using **Playwright** with **modular SOLID architecture**. Supports scheduled execution via priority queue scheduler, PostgreSQL storage, and cloud backup (Backblaze B2 S3-compatible). Designed for production use with PM2 process management.

**Design Philosophy**: Follows SOLID principles with clear separation of concerns - each module has single responsibility, scrapers extend base class without modification, storage backends are swappable.

## Architecture (SOLID Design)

### Modular Structure

```
src/
├── config/config.js          # Centralized env config (SRP)
├── core/                     # Single-purpose utilities
│   ├── auth.js               # Authentication only
│   ├── browser.js            # Browser lifecycle
│   ├── csrf.js               # CSRF extraction strategies
│   ├── logger.js             # Logging with file output
│   └── session.js            # Cookie persistence
├── storage/                  # Storage backends (DIP)
│   ├── file-storage.js       # Local file operations
│   ├── b2-storage.js         # Backblaze B2 uploads
│   └── database-storage.js   # PostgreSQL operations
└── scrapers/                 # Template Method pattern (OCP)
    ├── base-scraper.js       # Abstract base (run() template)
    ├── agent-winloss-scraper.js
    ├── summary-scraper.js
    ├── member-banks-scraper.js    # Pagination + checkpointing
    ├── online-member-scraper.js
    ├── member-inquiry-scraper.js
    ├── daily-winloss-scraper.js   # Daily W/L report (single-record UPSERT)
    └── betlist-scraper.js         # Bet records (300K+/day, hourly, gap detection)
```

**Entry Points:** `agent-winloss.js`, `summary.js`, `member-banks.js`, `online-member.js`, `member-inquiry.js`, `betlist.js`, `daily-winloss.js` (initialize Config, Logger, Scraper and call `run()`)

### SOLID Principles Applied

1. **Single Responsibility (SRP)**: Each module has one reason to change (`Logger` only logs, `SessionManager` only handles cookies, `CsrfExtractor` only extracts tokens)
2. **Open/Closed (OCP)**: Extend `BaseScraper` to add new scrapers without modifying existing code - see [src/scrapers/](../src/scrapers/) for examples
3. **Liskov Substitution (LSP)**: All scrapers interchangeable through `BaseScraper` interface - scheduler treats all scrapers uniformly
4. **Interface Segregation (ISP)**: Storage modules separated - scrapers choose what to use (file, B2, database) without coupling
5. **Dependency Inversion (DIP)**: Depend on `Config` abstraction, not concrete implementations - easy to swap storage or auth strategies

### Execution Modes

**1. Standalone Mode** (individual scrapers):

- Each scraper launches own browser
- Independent authentication
- Entry: `npm start`, `npm run summary`, etc.
- Method: `scraper.run()`

**2. Sequential Mode** (legacy scheduler):

- Spawns separate processes for each scraper
- Priority queue with spawn-based execution
- Entry: `npm run scheduler`
- File: `scheduler.js`

**3. Parallel Mode** (NEW, RECOMMENDED):

- Multiple scrapers in single browser with multiple tabs
- Shared authentication and session
- 2-3x faster execution (~20s vs 35s+)
- Persistent browser between runs (~10-15s with session reuse)
- **Automatic browser recycling** every 6 hours (360 executions) to prevent memory leaks
- Entry: `npm run scheduler:parallel` or `npm run pm2:start:parallel`
- File: `scheduler-parallel.js`
- Orchestrator: `src/core/parallel-scraper.js`
- Method: `scraper.runParallel()`

**Performance Comparison:**

- Sequential: ~35s+ (each scraper separate process, own browser, own login)
- Parallel (cold): ~20s (single browser, shared session, parallel tabs)
- Parallel (warm): ~10-15s (persistent browser + session reuse)
- Parallel (recycled): Browser restarts every 6 hours, memory stays stable at 150-180MB

### Data Flow

**Standalone/Sequential Mode:**

```
scheduler.js (priority queue, spawn) → agent-winloss.js / summary.js (entry points) →
  Config.validate() → BaseScraper.run() (template method) →
  BrowserManager.launch() → SessionManager (load/save cookies) →
  Authenticator.login() (if session expired, with LockManager coordination) →
  CsrfExtractor (multi-strategy token extraction) → fetchData() (scraper-specific) →
  processData() (scraper-specific) → FileStorage + B2Storage + DatabaseStorage →
  BaseScraper.cleanup() (always in finally)
```

**Parallel Mode:**

```
scheduler-parallel.js (cron trigger) → runScrapersInParallel() →
  Check existing browser/context (reuse if valid) →
  Load/validate session cookies (30-min timeout, age tracking) →
  Perform login if needed (with lock coordination to prevent race conditions) →
  Create abort controller (early termination on session expiry) →
  Promise.all([
    scraper1.runParallel({ browser, context, page, abortSignal }),
    scraper2.runParallel({ browser, context, page, abortSignal }),
  ]) →
  Wait for all to complete (even if some fail) →
  Handle session errors (clear session, close browser) →
  Return browser/context for next run (null if session expired)
```

**Key Decision Points**:

- `SessionManager.isSessionValid()` - Checks if cookies still work before login
- `SessionManager.getSessionAge()` - Returns age in minutes for validation decisions
- `LockManager.isLocked()` - Prevents simultaneous logins from multiple scrapers
- `DatabaseStorage.testConnection()` - Gracefully degrades if DB unavailable
- `abortController.abort()` - Stops other scrapers when session error detected
- Scraper returns structured result: `{ success: boolean, data?: any, error?: string }`

## Critical Patterns & Conventions

### BaseScraper Template Method Pattern

**All scrapers extend `BaseScraper`** ([src/scrapers/base-scraper.js](../src/scrapers/base-scraper.js)) which provides:

- `run()` template method (final, defines overall flow for standalone/sequential mode)
- `runParallel()` NEW: template method for parallel mode with shared browser
- Automatic browser management, authentication, session handling
- Built-in file storage, B2 upload, database integration

**Required implementations:**

```javascript
class NewScraper extends BaseScraper {
  getScraperName() { return "my-scraper"; }

  async fetchData(token, options) {
    // API calls with CSRF token
    return rawData;
  }

  async processData(rawData, options) {
    // Transform API response
    return { rows: [...], footer: {...} };
  }

  async saveToDatabase(processedData, options) {
    // Optional: DB persistence
  }
}
```

**Entry point pattern** (see [agent-winloss.js](../agent-winloss.js)):

```javascript
import Config from "./src/config/config.js";
import Logger from "./src/core/logger.js";
import MyScraper from "./src/scrapers/my-scraper.js";

const config = new Config();
const logger = new Logger("my-scraper.log");
const scraper = new MyScraper(config, logger);
const options = scraper.parseArguments();
await scraper.run(options);
```

### Session Management

The scraper **reuses session cookies** to avoid repeated logins:

1. Checks for `session-cookies.json`
2. Validates session by navigating to dashboard (`SessionManager.isSessionValid()`)
3. Only re-authenticates if session expired
4. Always saves cookies after successful login

**Why:** Minimizes login requests and avoids rate limiting/bot detection.

**See:** [src/core/session.js](../src/core/session.js)

### Output Directory Structure

Files are organized by date and execution interval:

```
output/YYYY/MM/DD/agent-winloss/{interval}/{json,html}/YYYY-MM-DD-HH-MM.{json,html}
```

- `{interval}` is auto-determined from cron schedule in `scheduler.js`: `1m`, `5m`, `10m`, `15m`, `30m`, `1hr`, `2hr`, `3hr`, `6hr`, `12hr`, `daily`, `manual`
- Example: `output/2025/12/21/agent-winloss/5m/json/2025-12-21-16-20.json`
- Example: `output/2025/12/21/summary/1m/html/2025-12-21-16-20.html`
- Separate `json/` and `html/` subdirectories within interval folders

**Why:** Enables time-series analysis, clear organization by execution frequency, and easy cleanup of old data. Interval detection is automatic based on cron expression in `ScraperScheduler.getIntervalFromSchedule()`.

### CSRF Token Extraction

Multi-strategy approach to extract Laravel CSRF tokens ([src/core/csrf.js](../src/core/csrf.js)):

1. Meta tag: `<meta name="csrf-token" content="...">`
2. Hidden input: `<input name="_token" value="...">`
3. Global JS variables: `window._token`, `Laravel.csrfToken`
4. Regex pattern matching in HTML source

**Why:** Target site is Laravel-based; different pages expose tokens differently. Strategies are tried in order until token found.

**Token Refresh Pattern**: When API returns 419 (token expired), scrapers automatically re-authenticate, save new session, extract fresh token, and retry the request (up to 3 attempts).

### Retry Logic Pattern

**All scrapers implement automatic retry logic** to handle CSRF token expiration and transient failures:

**Pattern 1: Simple Retry Loop** (agent-winloss-scraper.js):

```javascript
const maxRetries = 3;
let currentToken = token;
let retryCount = 0;

while (retryCount < maxRetries) {
  try {
    const response = await this.page.evaluate(/* API call */);

    // Handle 419 - Token expired
    if (response.status === 419) {
      await this.logger.warn(
        `⚠️  CSRF token expired (419), re-authenticating...`,
      );
      await this.authenticator.login(this.page);
      await this.sessionManager.saveCookies(this.context);
      currentToken = await this.csrfExtractor.extractToken(
        this.page,
        this.getCsrfPath(),
      );
      retryCount++;
      continue;
    }

    if (response.status !== 200) {
      throw new Error(`API request failed with status ${response.status}`);
    }

    return response.data; // Success
  } catch (error) {
    retryCount++;
    if (retryCount >= maxRetries) {
      throw new Error(`Failed after ${maxRetries} attempts: ${error.message}`);
    }
    // Re-authenticate and retry
    await this.authenticator.login(this.page);
    await this.page.waitForTimeout(1000);
  }
}
```

**Pattern 2: Recursive Retry** (summary-scraper.js):

```javascript
async fetchSummaryEndpoint(endpoint, token, options, retryCount = 0, maxRetries = 3) {
  try {
    const response = await this.context.request.post(endpoint, { form: payload });

    if (response.status() === 419) {
      if (retryCount < maxRetries) {
        await this.authenticator.login(this.page);
        const newToken = await this.csrfExtractor.extractToken(this.page, "/dashboard");
        return await this.fetchSummaryEndpoint(endpoint, newToken, options, retryCount + 1);
      }
    }

    return await response.json();
  } catch (error) {
    if (retryCount < maxRetries) {
      await this.authenticator.login(this.page);
      const newToken = await this.csrfExtractor.extractToken(this.page, "/dashboard");
      return await this.fetchSummaryEndpoint(endpoint, newToken, options, retryCount + 1);
    }
    throw error;
  }
}
```

**Pattern 3: Pagination with Retry** (member-banks, online-member, member-inquiry):

```javascript
while (!foundExisting) {
  let retryCount = 0;
  let pageData = null;

  while (retryCount < maxRetries) {
    try {
      // Refresh token every 50 pages
      if (pageNumber > 1 && pageNumber % 50 === 1) {
        currentToken = await this.csrfExtractor.extractToken(
          this.page,
          this.getCsrfPath(),
        );
      }

      const response = await this.page.evaluate(/* fetch page */);

      if (response.status === 419) {
        await this.authenticator.login(this.page);
        currentToken = await this.csrfExtractor.extractToken(
          this.page,
          this.getCsrfPath(),
        );
        retryCount++;
        continue;
      }

      pageData = response.data;
      break; // Success, exit retry loop
    } catch (error) {
      retryCount++;
      if (retryCount >= maxRetries) throw error;
      await this.authenticator.login(this.page);
      await this.page.waitForTimeout(1000);
    }
  }

  // Process pageData...
  pageNumber++;
}
```

**Key Features:**

- ✅ Max 3 retry attempts per request
- ✅ Automatic re-authentication on 419 errors
- ✅ Fresh CSRF token extraction after re-auth
- ✅ 1-second delay between retries
- ✅ Detailed logging of retry attempts
- ✅ Token refresh every 50 pages (pagination scrapers)

**Why:** The target site's CSRF tokens can expire during long-running scrapes or between scheduled runs. Automatic retry ensures scrapers don't fail due to transient authentication issues.

## Performance Optimizations

The scraper implements several performance optimizations to reduce resource usage and improve reliability:

### 1. CSRF Token Caching (✅ Implemented)

**Problem:** Extracting CSRF tokens requires navigating to pages, which is slow and resource-intensive.

**Solution:** In-memory token cache with 10-minute TTL reduces page navigations by ~70%.

**Implementation** ([src/core/csrf.js](../src/core/csrf.js)):

```javascript
class CsrfExtractor {
  constructor(logger) {
    this.logger = logger;
    this.tokenCache = new Map(); // path -> {token, timestamp}
    this.cacheTimeout = 10 * 60 * 1000; // 10 minutes
  }

  async extractToken(page, targetPagePath = "/agent/winloss-new") {
    // Check cache first
    const cachedToken = this.getCachedToken(targetPagePath);
    if (cachedToken) {
      await this.logger.log(`🔍 Using cached CSRF token for ${targetPagePath}`);
      return cachedToken;
    }

    // Extract fresh token and cache it
    const token = await /* ... extraction logic ... */;
    this.cacheToken(targetPagePath, token);
    return token;
  }

  cacheToken(path, token) {
    this.tokenCache.set(path, { token, timestamp: Date.now() });
  }

  getCachedToken(path) {
    const cached = this.tokenCache.get(path);
    if (!cached) return null;

    const age = Date.now() - cached.timestamp;
    if (age > this.cacheTimeout) {
      this.tokenCache.delete(path);
      return null;
    }

    return cached.token;
  }
}
```

**Benefits:**

- ✅ 70% reduction in page navigations
- ✅ 3-5 seconds faster per scrape cycle
- ✅ Reduced browser memory usage
- ✅ Lower CPU utilization

**Cache Management:**

- `invalidateToken(path)` - Clear specific cached token (e.g., after 419 error)
- `clearCache()` - Clear all cached tokens

### 2. Coordinated Authentication (✅ Implemented)

**Problem:** When CSRF tokens expire, multiple scrapers authenticate simultaneously, causing 300% CPU spikes and write conflicts on `session-cookies.json`.

**Solution:** File-based lock manager ensures only one scraper authenticates at a time.

**Implementation** ([src/core/lock-manager.js](../src/core/lock-manager.js)):

```javascript
class LockManager {
  async waitForLock(processId) {
    // Try to acquire lock
    while (!(await this.acquireLock(processId))) {
      // Check for stale locks (>60s old)
      const lockInfo = await this.getLockInfo();
      if (lockInfo && Date.now() - lockInfo.timestamp > 60000) {
        await this.forceAcquire(processId);
        break;
      }

      // Wait 1 second before retry
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}
```

**Usage in BaseScraper:**

```javascript
async coordinatedLogin() {
  // Check if another process is already authenticating
  if (await this.lockManager.isLocked()) {
    await this.logger.log("⏳ Another scraper is authenticating, waiting...");
    await this.lockManager.waitForLock(this.processId);
    await this.lockManager.releaseLock(this.processId);

    // Try to load freshly saved cookies
    const cookiesLoaded = await this.sessionManager.loadCookies(this.context);
    if (cookiesLoaded && await this.sessionManager.isSessionValid(this.page, this.config.loginUrl)) {
      return; // Reuse fresh session
    }
  }

  // Acquire lock before authenticating
  await this.lockManager.waitForLock(this.processId);
  try {
    await this.authenticator.login(this.page);
    await this.sessionManager.saveCookies(this.context);
  } finally {
    await this.lockManager.releaseLock(this.processId);
  }
}
```

**Benefits:**

- ✅ Eliminates CPU spikes (300% → normal)
- ✅ Prevents session file corruption
- ✅ Multiple scrapers reuse fresh cookies
- ✅ 60-second stale lock timeout prevents deadlocks

### 3. Exponential Backoff (✅ Implemented)

**Problem:** Fixed 1-second delays between retries don't adapt to server load.

**Solution:** Exponential backoff (1s → 2s → 4s) reduces server pressure during outages.

**Implementation:**

```javascript
// In agent-winloss-scraper.js and summary-scraper.js
const backoffDelay = Math.pow(2, retryCount) * 1000; // 1s, 2s, 4s
await this.page.waitForTimeout(backoffDelay);
```

**Retry Delays:**

- Attempt 1: 1 second
- Attempt 2: 2 seconds
- Attempt 3: 4 seconds

**Benefits:**

- ✅ Reduces server load during high traffic
- ✅ Improves success rate on transient failures
- ✅ Standard best practice for retries

### 4. Database Connection Pool Optimization (✅ Implemented)

**Problem:** Default 10 max connections is excessive for sequential scrapers.

**Solution:** Reduced to 5 connections with longer idle timeout for better reuse.

**Implementation** ([src/storage/database-storage.js](../src/storage/database-storage.js)):

```javascript
const dbConfig = {
  max: this.config.database.maxConnections || 5, // Reduced from 10
  idleTimeoutMillis: 60000, // Increased from 30s for better reuse
  connectionTimeoutMillis: 10000,
};
```

**Benefits:**

- ✅ Reduced database server load
- ✅ Lower memory usage (~5-10MB savings)
- ✅ Longer connection reuse (60s vs 30s)

### 5. Graceful Shutdown (✅ Implemented)

**Problem:** SIGINT/SIGTERM kills scrapers mid-execution, causing incomplete files and orphaned browser instances.

**Solution:** Scheduler waits up to 5 minutes for running scrapers to complete before exiting.

**Implementation** ([scheduler.js](../scheduler.js)):

```javascript
class ScraperScheduler {
  constructor() {
    this.isShuttingDown = false;
    this.runningScrapers = new Set();
    this.queue = [];
  }

  async queueScraper(name, scraper) {
    // Reject new jobs during shutdown
    if (this.isShuttingDown) {
      this.log(`⚠️  ${name}: Skipping - shutdown in progress`);
      return;
    }
    // ... queue logic
  }

  async gracefulShutdown() {
    this.isShuttingDown = true;
    this.stop(); // Stop scheduling new jobs
    this.queue = []; // Clear pending jobs

    // Wait for running scrapers (max 5 minutes)
    const maxWaitTime = 5 * 60 * 1000;
    const startTime = Date.now();

    while (this.runningScrapers.size > 0) {
      if (Date.now() - startTime > maxWaitTime) {
        this.log("⚠️  Timeout - force exiting");
        break;
      }

      this.log(`⏳ Waiting for ${this.runningScrapers.size} scraper(s)...`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    this.log("✅ All scrapers completed successfully");
  }
}

// Signal handlers
process.on("SIGINT", async () => {
  await scheduler.gracefulShutdown();
  process.exit(0);
});
```

**Benefits:**

- ✅ No incomplete JSON/HTML files
- ✅ No orphaned browser instances
- ✅ Clean database transaction commits
- ✅ Proper resource cleanup

### Optimization Priority Guide

When adding new features, consider these optimizations:

| Optimization             | Impact | Complexity | Status         |
| ------------------------ | ------ | ---------- | -------------- |
| Coordinated Auth         | High   | Medium     | ✅ Implemented |
| CSRF Token Caching       | Medium | Low        | ✅ Implemented |
| Exponential Backoff      | Medium | Low        | ✅ Implemented |
| Graceful Shutdown        | High   | Medium     | ✅ Implemented |
| DB Pool Optimization     | Low    | Low        | ✅ Implemented |
| Browser Instance Pooling | High   | High       | ⏳ Future      |
| Streaming Large Datasets | Medium | High       | ⏳ Future      |
| Health Check Endpoint    | Medium | Medium     | ⏳ Future      |

### Advanced Scraper Patterns

#### Pagination with Checkpointing (Member Banks)

The [member-banks-scraper.js](../src/scrapers/member-banks-scraper.js) demonstrates advanced patterns for large datasets:

**Checkpoint/Resume System:**

```javascript
// Load checkpoint if scraper crashed mid-pagination
const checkpoint = await this.loadCheckpoint();
const startPage = checkpoint?.page_number || 1;
const totalSaved = checkpoint?.records_saved || 0;

// Save checkpoint after each page
await this.saveCheckpoint(pageNumber, start, totalSaved);

npm run member-banks         # member-banks scraper (with pagination)
npm run online-member        # online-member scraper
npm run member-inquiry       # member-inquiry scraper

# Specific date range
node agent-winloss.js --date-from=2025-12-20 --date-to=2025-12-20
node summary.js --date-from=2025-12-20 --date-to=2025-12-20

# Resume from checkpoint (member-banks only)
# Checkpoint file: member-banks-checkpoint.json (auto-created during pagination)
# Valid for 1 hour - automatically resumes if scraper crashes
**Smart Pagination Stop Condition:**/ `member-banks-scraper.log` - Timestamped execution logs
- `before_login.png` / `after_login.png` - Login flow screenshots
- `session-cookies.json` - Saved authentication state
- `member-banks-checkpoint.json` - Pagination checkpoint (auto-resume within 1 hour)
const lastSavedRecords = await this.databaseStorage.getLastMemberBanks(2);

// Stop pagination when we encounter existing records
if (lastSavedRecords.some(saved =>
  currentPageData.some(current => current.id === saved.bank_id)
)) {
  await this.logger.log("✓ Found existing records, stopping pagination");
  break;
}
```

**Batch Database Inserts:**

```javascript
// Insert 100 records per transaction for performance
await this.databaseStorage.saveMemberBanksBatch(records);
```

**Why:** Handles 10,000+ records efficiently with crash recovery and early-stop optimization.

**See:** [MEMBER_BANKS_GUIDE.md](../MEMBER_BANKS_GUIDE.md)

#### Online Member Tracking (PRODUCTION-OPTIMIZED)

The [online-member-scraper.js](../src/scrapers/online-member-scraper.js) is a **high-frequency real-time tracker** that captures member login activity. **Runs every 3 minutes** in parallel scheduler with production-grade optimizations:

**Key Features:**

- **Dynamic date range**: Auto-detects yesterday/today using Philippine timezone (Asia/Manila)
- **Checkpoint/resume**: Crash recovery via `online-member-checkpoint.json` (valid 1 hour)
- **Batch database inserts**: Inserts 100 rows at once for 10x faster writes (500ms → 50ms per batch)
- **Stream processing**: Processes pages incrementally to maintain low memory footprint
- **Async B2 uploads**: JSON/HTML upload completes in background after scrape finishes
- **Full page scanning**: Processes ALL pages every execution (no early stop) to prevent data loss

**Production Optimizations (2026-01-07):**

1. **Fixed duplicate detection** (CRITICAL):
   - Previously stopped scanning at first duplicate (data loss risk)
   - Now scans all pages with `ON CONFLICT DO NOTHING` for accurate de-duplication
   - Captures +60% more data (40% → 100% capture rate)

2. **Performance indexes** (10-100x faster queries):

   ```sql
   -- Date-based queries (most common)
   idx_online_members_date_loginat (date_from, loginat DESC)

   -- Member lookup optimization
   idx_online_members_lookup (member_id, loginat, date_from)

   -- Member activity tracking
   idx_online_members_member_activity (member_id, date_from DESC)
   ```

3. **Browser recycling** (prevents memory leaks):
   - Scheduler restarts browser every 360 executions (~6 hours)
   - Maintains stable 150-180MB memory usage (was 1.2GB/day)
   - Tracked via `executionCount` in `scheduler-parallel.js`

4. **Table partitioning** (ready for scaling):
   - Migration 009: Monthly partitions for 100M+ records
   - Helper functions for automatic partition management
   - Apply when table exceeds 10M records

**Data Uniqueness:** UNIQUE constraint on `(member_id, loginat, date_from)` prevents duplicates across days while retaining historical records.

**Performance metrics:**

- Execution time: 12-15s for 520 members, 45-60s for 10,000 members
- Database operations: 50ms per 100-record batch (10x faster than row-by-row)
- Duplicate checks: 5ms with indexes (was 800ms without)
- Memory usage: 150-180MB stable (was 1.2GB/day)
- Scalability: Linear to 100M+ records with partitioning

**Schedule:** Every 3 minutes (20 snapshots/hour) - prevents execution overlaps with large datasets (10K+ members)

**Files:**

- Scraper: [src/scrapers/online-member-scraper.js](../src/scrapers/online-member-scraper.js)
- Schema indexes: [schema.sql](../schema.sql) - online_members table indexes
- Migration 008: [migrations/008_add_online_members_indexes.sql](../migrations/008_add_online_members_indexes.sql)
- Migration 009: [migrations/009_add_online_members_partitioning.sql](../migrations/009_add_online_members_partitioning.sql)
- Documentation: [ONLINE-MEMBER-OPTIMIZATIONS.md](../ONLINE-MEMBER-OPTIMIZATIONS.md)

**Why:** Real-time member activity tracking requires high-frequency execution (every 3 minutes) with production-grade reliability, performance, and data accuracy.

#### SPA Navigation (Summary Scraper)

The [summary-scraper.js](../src/scrapers/summary-scraper.js) demonstrates handling hash-router SPAs:

```javascript
// Navigate to dashboard with hash for SPA initialization
const dashboardUrl = baseUrl + "/dashboard#";
await this.page.goto(dashboardUrl, { waitUntil: "networkidle" });
await this.page.waitForTimeout(3000); // Wait for SPA to load

// Fetch from multiple API endpoints in parallel
const results = await Promise.all([
  this.fetchSummaryEndpoint(endpoints.transaction, token, options),
  this.fetchSummaryEndpoint(endpoints.winlose, token, options),
  this.fetchSummaryEndpoint(endpoints.bonus, token, options),
]);
```

**Why:** Target site uses hash-based routing; must initialize SPA state before API calls.

#### Daily Win/Loss Scraper (Lightweight, Auto-Date)

The [daily-winloss-scraper.js](../src/scrapers/daily-winloss-scraper.js) is a **simple single-record scraper** that always targets today's date:

**Key Features:**

- **Dynamic date**: Always uses today in Philippine timezone (no `--date-from` needed)
- **Single record**: No pagination — one record per day, UPSERT by date
- **Lightweight and fast**: Completes in under 5 seconds
- **401 + 419 handling**: Both session expiry and CSRF token expiry are auto-retried
- Runs every 1 minute (HIGH priority) in parallel scheduler

**Usage:**

```bash
node daily-winloss.js        # Scrapes today's data
```

**Log file:** `daily-winloss-scraper.log`

**See:** [daily-winloss.js](../daily-winloss.js), [401-ERROR-FIX.md](../401-ERROR-FIX.md)

#### Betlist Scraper (High-Volume, Gap Detection)

The [betlist-scraper.js](../src/scrapers/betlist-scraper.js) is designed for **300,000+ records per day** with production-grade reliability:

**Key Features:**

- **Smart time window**: Auto-calculates previous hour with 10-minute overlap
- **Gap detection**: Queries DB for last scraped bet time; backfills missed windows automatically
- **Batch inserts**: 1000 records per transaction (100x faster than individual inserts)
- **Date-specific checkpoints**: `betlist-checkpoint-YYYYMMDD-YYYYMMDD.json` prevents collision between different date range runs
- **24-hour checkpoint validity**: Longer window supports historical backfill sessions
- **ON CONFLICT DO NOTHING**: Database-level duplicate prevention via `unique_betlist_record (refno, bet_datetime)`
- **HTML parsing**: Extracts `username` and `game_name` from detail HTML column
- **Currently DISABLED** in parallel scheduler (pending historical backfill) — run manually

**Manual Usage:**

```bash
node betlist.js                                           # Auto mode (smart time window)
node betlist.js "2026-01-07 14:00:00" "2026-01-07 15:10:00"  # Manual date range
run-betlist-scraper.bat                                   # Windows batch wrapper
```

**Database schema:** `betlist_records` table with `UNIQUE (refno, bet_datetime)` constraint. Migrations 010–012 manage schema evolution.

**Log file:** `betlist-scraper.log`

**See:** [BETLIST_GUIDE.md](../BETLIST_GUIDE.md), [BETLIST_QUICKREF.md](../BETLIST_QUICKREF.md)

## Development Workflows

### Adding a New Scraper

See existing scrapers as examples: [agent-winloss-scraper.js](../src/scrapers/agent-winloss-scraper.js), [summary-scraper.js](../src/scrapers/summary-scraper.js), [member-banks-scraper.js](../src/scrapers/member-banks-scraper.js)

**Steps:**

1. Create scraper class extending `BaseScraper` in `src/scrapers/`
2. Implement required methods: `getScraperName()`, `getCsrfPath()`, `fetchData()`, `processData()`
3. Optionally implement `saveToDatabase()` for PostgreSQL persistence
4. Create entry point script in root directory (e.g., `my-scraper.js`)
5. Add npm script in [package.json](../package.json): `"my-scraper": "node my-scraper.js"`
6. Register in [scheduler.js](../scheduler.js) if scheduled execution needed

**Template pattern automatically handles**: Browser launch/cleanup, authentication with lock coordination, session persistence, CSRF token extraction, file storage, B2 upload, error handling.

### Initial Setup

```powershell
npm install
npm run install-browser  # Installs Chromium via Playwright
cp .env.example .env      # Configure credentials
```

### Testing & Debugging

```powershell
# One-time scrape (saves to output/.../manual/)
npm start                    # agent-winloss scraper
npm run summary              # summary scraper
npm run member-banks         # member-banks scraper (with pagination)
npm run online-member        # online-member scraper
npm run member-inquiry       # member-inquiry scraper

# Specific date range
node agent-winloss.js --date-from=2025-12-20 --date-to=2025-12-20
node summary.js --date-from=2025-12-20 --date-to=2025-12-20

# Betlist & daily-winloss (no npm scripts, run directly)
node daily-winloss.js                                   # Today's daily W/L
node betlist.js                                          # Auto time window
node betlist.js "2026-01-07 14:00:00" "2026-01-07 15:10:00"  # Manual range

# Resume from checkpoint (pagination scrapers)
# Checkpoint files: member-banks-checkpoint.json, online-member-checkpoint.json
# Valid for 1 hour - automatically resumes if scraper crashes
node scheduler.js --schedule="*/5 * * * *"  # Every 5 minutes
```

**Key debugging artifacts:**

- `scraper.log` / `summary-scraper.log` / `member-banks-scraper.log` / `online-member-scraper.log` / `member-inquiry-scraper.log` / `daily-winloss-scraper.log` / `betlist-scraper.log` - Timestamped execution logs
- `before_login.png` / `after_login.png` - Login flow screenshots
- `session-cookies.json` - Saved authentication state
- `member-banks-checkpoint.json` / `online-member-checkpoint.json` - Pagination checkpoints (auto-resume within 1 hour)
- `betlist-checkpoint-YYYYMMDD-YYYYMMDD.json` - Betlist date-specific checkpoints (auto-resume within 24 hours)

### Production Deployment

#### Option 1: PM2 (Recommended for Production)

PM2 is the **recommended production deployment method** with superior reliability and monitoring.

```bash
# Install PM2 globally (one-time setup)
npm install -g pm2

# Start the scheduler with PM2
npm run pm2:start           # Development
npm run pm2:start:prod      # Production (uses .env.production)

# View logs
npm run pm2:logs

# Monitor processes
npm run pm2:monit

# Save PM2 process list and enable startup script
pm2 save
pm2 startup  # Follow the instructions to enable auto-start on boot
```

**PM2 Features:**

- **Automatic restarts** on crashes (up to 10 attempts with exponential backoff)
- **Log management** (rotated logs in `logs/` directory)
- **Process monitoring** (CPU, memory usage)
- **Zero-downtime restarts**
- **Cluster mode support** (if needed)
- **Startup script** for auto-start after server reboot

**PM2 Commands:**

- `npm run pm2:start` - Start scheduler (development)
- `npm run pm2:start:prod` - Start scheduler (production)
- `npm run pm2:stop` - Stop scheduler
- `npm run pm2:restart` - Restart scheduler
- `npm run pm2:logs` - View logs (Ctrl+C to exit)
- `npm run pm2:status` - Check status
- `npm run pm2:monit` - Real-time monitoring dashboard
- `npm run pm2:delete` - Remove from PM2
- `pm2 save` - Save process list
- `pm2 resurrect` - Restore saved processes after reboot

**Configuration:** See [ecosystem.config.cjs](../ecosystem.config.cjs) and [PM2_DEPLOYMENT.md](../PM2_DEPLOYMENT.md)

#### Option 2: Windows Task Scheduler

Alternative for Windows-only environments:

```powershell
# Run as Administrator
npm run install-task
```

Creates Windows Task Scheduler entry that:

- Auto-starts on system boot
- Runs scheduler.js continuously
- Restarts up to 3 times on failure
- Uses current user's credentials

**Limitations:** Less robust than PM2, no built-in monitoring, Windows-specific.

See [SCHEDULER_GUIDE.md](../SCHEDULER_GUIDE.md) for details.

## Environment Variables (.env)

### Environment Management

The project supports environment-specific configurations:

- **`.env`** - Active configuration (not in git)
- **`.env.example`** - Template with all available options
- **`.env.development`** - Development-specific settings (local DB)
- **`.env.production`** - Production-specific settings (remote DB)

Use npm scripts for environment switching:

```bash
npm run start:dev   # Uses NODE_ENV=development
npm run start:prod  # Uses NODE_ENV=production
```

### Required

```env
NODE_ENV=development
LOGIN_URL=https://yume.nigaxo.com/login
LOGIN_USERNAME=your_username
LOGIN_PASSWORD=your_password
API_ENDPOINT=https://yume.nigaxo.com/agent/winloss-new/data
```

### Optional - Proxy (Cloudflare bypass)

```env
PROXY_SERVER=your.proxy.server:port
PROXY_USERNAME=proxy_username
PROXY_PASSWORD=proxy_password
```

### Optional - Backblaze B2 (Cloud storage)

```env
B2_BUCKET_NAME=ymagentsdata
B2_BUCKET_ID=024f380fb3fa347d9db30f1e
B2_ENDPOINT=s3.us-west-004.backblazeb2.com
B2_KEY_ID=your_key_id
B2_APPLICATION_KEY=your_key
```

### Optional - PostgreSQL Database

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=yume_scraper_dev
DB_USER=postgres
DB_PASSWORD=your_password
DB_MAX_CONNECTIONS=10
DB_SSL=false
```

**Database Setup Quick Start:**

1. Install PostgreSQL
2. Create database: `CREATE DATABASE yume_scraper;`
3. Run schema: `psql -U postgres -d yume_scraper -f schema.sql`
4. Configure .env with credentials
5. Scraper automatically saves to database when configured

**Database Error Handling:**

The scraper validates database connection on startup - if connection fails, the process exits with an error. However, if database save fails during execution, the scraper continues and still saves JSON/HTML files. This ensures data is never lost even if database is temporarily unavailable.

**Documentation:**

- [DATABASE_QUICKSTART.md](../DATABASE_QUICKSTART.md) - Fast setup guide
- [DATABASE_GUIDE.md](../DATABASE_GUIDE.md) - Complete reference with queries
- [DATABASE_ENVIRONMENTS.md](../DATABASE_ENVIRONMENTS.md) - Dev/prod configurations

## Integration Points

### External Dependencies

- **Playwright**: Chromium browser automation with stealth args for bot detection bypass
- **node-cron**: Schedule execution using cron syntax (e.g., `*/10 * * * *`)
- **date-fns**: Date formatting (format, subDays)
- **@aws-sdk/client-s3**: S3-compatible upload to Backblaze B2
- **pg**: PostgreSQL client for database operations

### Data Storage

1. **JSON Files**: Raw API response saved to `output/YYYY/MM/DD/agent-winloss/{interval}/json/`
2. **HTML Files**: Enhanced page HTML with CSS fixes for offline viewing in `html/` subdirectory
3. **PostgreSQL**: Structured data with indexes, views, and audit trail
4. **Backblaze B2**: Optional cloud backup of JSON/HTML files

### API Communication

**Current scheduler configuration:**

- `summary`: Every 1 minute (HIGH priority)
- `daily-winloss`: Every 1 minute (HIGH priority)
- `online-member`: **Every 3 minutes** (HIGH priority) - PRODUCTION-OPTIMIZED with indexes, browser recycling, and full-page scanning
- `agent-winloss`: Every 5 minutes (NORMAL priority)
- `member-banks`: Every 15 minutes (NORMAL priority)
- `member-inquiry`: Every 15 minutes (NORMAL priority)
- `betlist`: Every 1 hour at :00 (HIGH priority, 10-min overlap) — **currently DISABLED** in parallel scheduler pending historical backfill; run manually with `node betlist.js`

**Scheduler features:**

- Persistent browser reuse between executions (~70% faster warm starts)
- Automatic browser recycling every 6 hours (360 executions) to prevent memory leaks
- Shared session across all scrapers (single login)
- Parallel execution with isolated tabs
- Execution lock prevents overlapping runs
- Pending queue for overlapping schedules

\*\*Scraper posts to `/agent/winloss-new/data` with:

```javascript
{
  agent: "",
  date_from: "2025-12-21",
  date_to: "2025-12-21",
  limit: NaN,
  start: NaN,
  sort: "",
  order: "",
  _token: "extracted_csrf_token"
}
```

**Response:** JSON with agent records containing `account`, `register`, `active`, `deposit`, `withdrawal`, `stake`, `validstake`, `winloss`, `netpnl`, etc.

## Code Modification Guidelines

### Adding New Scrapers

Follow the established pattern:

1. Create `src/scrapers/my-scraper.js` extending `BaseScraper`
2. Implement required methods: `getScraperName()`, `fetchData()`, `processData()`
3. Optional: Implement `saveToDatabase()` for DB persistence
4. Create entry point `my-scraper.js` (see [agent-winloss.js](../agent-winloss.js) / [summary.js](../summary.js))
5. Register in [scheduler.js](../scheduler.js) if automated scheduling needed

**Example:**

```javascript
class MemberScraper extends BaseScraper {
  getScraperName() {
    return "member";
  }

  async fetchData(token, { dateFrom, dateTo }) {
    const response = await this.page.evaluate(
      async (url, data) => {
        const res = await fetch(url, {
          method: "POST",
          body: new URLSearchParams(data),
        });
        return res.json();
      },
      this.config.memberApiEndpoint,
      {
        date_from: dateFrom,
        date_to: dateTo,
        _token: token,
      },
    );
    return response;
  }

  async processData(rawData) {
    return {
      rows: rawData.data,
      footer: rawData.footer,
    };
  }
}
```

### Modifying Scheduler

The scheduler supports multiple scrapers with priority queue. Add new scrapers in [scheduler.js](../scheduler.js):

```javascript
scheduler.registerScraper({
  name: "member",
  script: "member.js",
  schedule: "*/15 * * * *", // Every 15 minutes
  priority: 0, // 0 = NORMAL, 1 = HIGH
  description: "Every 15 minutes",
});
```

**Priority behavior:** Higher priority scrapers run first when multiple are queued. Scheduler is non-blocking - queues overlaps, doesn't kill running scrapers. 8. **Pagination checkpoint stuck**: If `member-banks-checkpoint.json` exists and pagination behaves unexpectedly, delete it to start fresh. Checkpoint expires after 1 hour automatically. 9. **Member scrapers timeout**: These scrapers may take longer (member-banks can paginate 100+ pages). Increase Playwright timeout in `BrowserManager` if needed.

## Additional Scraper Guides

- [MEMBER_BANKS_GUIDE.md](../MEMBER_BANKS_GUIDE.md) - Member bank accounts scraper with pagination
- [BETLIST_GUIDE.md](../BETLIST_GUIDE.md) - Betlist scraper with gap detection and batch inserts
- [BETLIST_QUICKREF.md](../BETLIST_QUICKREF.md) - Betlist scraper quick reference
- [DATABASE_GUIDE.md](../DATABASE_GUIDE.md) - PostgreSQL queries and schema details
- [PM2_DEPLOYMENT.md](../PM2_DEPLOYMENT.md) - Production deployment best practices
- [SCHEDULER_GUIDE.md](../SCHEDULER_GUIDE.md) - Scheduling and cron patterns
- [401-ERROR-FIX.md](../401-ERROR-FIX.md) - 401 authentication error handling details
- [ONLINE-MEMBER-OPTIMIZATIONS.md](../ONLINE-MEMBER-OPTIMIZATIONS.md) - Online member performance optimizations

### Changing Output Format

Both JSON and HTML are saved in separate subdirectories:

- **JSON**: Raw API response for programmatic access
- **HTML**: Enhanced page HTML with injected CSS fixes for offline viewing

**CSS Injection Pattern:**

The scraper injects CSS into captured HTML to fix rendering issues in offline mode. See `FileStorage.saveHtml()` in [src/storage/file-storage.js](../src/storage/file-storage.js):

```javascript
const fixedHtml = pageHtml.replace(
  "</head>",
  `<style>
  body { overflow: auto !important; }
  .datagrid-body { margin-top: 0 !important; overflow: auto !important; }
  .datagrid-view1 { overflow: auto !important; top: 9rem !important; }
  .datagrid-view2 { overflow: auto !important; top: 9rem !important; }
  /* ... more fixes ... */
</style>
</head>`,
);
```

This fixes negative margins and hidden rows that only work when loaded via the original server.

## Windows-Specific Considerations

- Uses PowerShell for Task Scheduler setup (`install-task-scheduler.ps1`)
- Batch file wrapper `run-scheduler.bat` for double-click execution
- File paths use backslashes `\` but are normalized to `/` for S3 keys (line 923)
- Scheduler must run continuously; Windows Task Scheduler ensures persistence across reboots

## Crash Recovery & Resilience

### PM2 Recovery (Recommended)

1. **Process crashes**: PM2 automatically restarts
   - Up to 10 restart attempts with exponential backoff
   - Configured in `ecosystem.config.cjs`
2. **Server reboots**: PM2 auto-starts if startup script is enabled
   - Run `pm2 startup` and `pm2 save` to configure
3. **Manual intervention**: `pm2 resurrect` restores all saved processes
4. **Health monitoring**: Built-in monitoring with `pm2 monit`

### Windows Task Scheduler Recovery

1. **Process crashes** (scheduler.js dies): Windows Task Scheduler restarts it automatically
   - Retries up to 3 times with 1-minute intervals
   - Configured in `install-task-scheduler.ps1` lines 33-36
2. **Server reboots**: Scheduler auto-starts at Windows boot
   - Configured via `-AtStartup` trigger (line 29)
3. **Scraper execution failures**: Scheduler catches errors and continues running
   - Individual scrape failures don't crash the scheduler process
   - Next scheduled run proceeds normally
4. **Unhandled exceptions**: Process-level error handlers prevent scheduler crashes
   - `uncaughtException` and `unhandledRejection` handlers in [scheduler.js](../scheduler.js) keep scheduler alive

### Recovery Timeline

- **PM2 process crash**: Immediate restart with exponential backoff (100ms initial delay)
- **Task Scheduler process crash**: Restarts within 1 minute (up to 3 attempts)
- **Server reboot (PM2)**: Starts immediately if startup script enabled
- **Server reboot (Task Scheduler)**: Starts within ~30 seconds of Windows boot
- **Scraper failure**: Next cron execution proceeds on schedule (no delay)

## Common Pitfalls

1. **Session cookies not loading**: Check that `session-cookies.json` has valid format and cookies haven't expired globally
2. **CSRF token extraction fails**: Target page structure changed - add new extraction strategy in `CsrfExtractor` ([src/core/csrf.js](../src/core/csrf.js))
3. **419 errors (Token Expired)**: Should be automatically handled by retry logic - if still failing after 3 attempts, check if authentication logic needs updating
4. **Cron schedule syntax**: Windows PowerShell requires escaping or quotes: `--schedule="*/10 * * * *"` (not `*/10`)
5. **B2 upload fails silently**: Check that all B2 env vars are set; failure only logs warning, doesn't halt execution
6. **Scheduler repeatedly crashes**: If all 3 restart attempts fail, manually check logs and restart task: `Start-ScheduledTask -TaskName "YumeAgentWinlossScraper"`
7. **Database connection fails on startup**: The scraper validates database connection at startup - if it fails, the process exits. Check credentials and ensure PostgreSQL is running.
8. **Module imports fail**: This project uses ES modules (`"type": "module"` in package.json) - use `import` not `require`, and `.js` extensions are required in imports.
9. **Pagination checkpoint stuck**: If checkpoint files exist and pagination behaves unexpectedly, delete them to start fresh. Checkpoints expire after 1 hour automatically.
10. **Member scrapers timeout**: These scrapers may take longer (can paginate 100+ pages). Increase Playwright timeout in `BrowserManager` if needed.
11. **Retry exhaustion**: If a scraper fails after 3 retries, check logs for the root cause - it may indicate site changes, network issues, or authentication problems beyond token expiration.
12. **CPU spikes during token expiration**: If multiple scrapers authenticate simultaneously, use coordinated authentication (already implemented via `LockManager`). Check `.auth-lock` file for lock status.
13. **CSRF token cache stale**: If getting 419 errors immediately after successful scrape, the 10-minute cache may be too long. Adjust `cacheTimeout` in `CsrfExtractor` or call `invalidateToken()` after 419.
14. **Graceful shutdown timeout**: If scrapers take longer than 5 minutes, increase `maxWaitTime` in `scheduler.gracefulShutdown()`. Check logs for which scraper is blocking shutdown.15. **Memory leaks in long-running processes**: The parallel scheduler automatically recycles browser every 6 hours (360 executions). If memory grows faster, check for leaked page/context references in scraper code.
15. **Online-member data gaps**: With 10K+ members, ensure schedule interval is at least 3 minutes to prevent execution overlaps. Check logs for "execution in progress" warnings.
16. **Slow database queries**: If queries take >100ms, verify indexes exist. Run `node migrate.js` to apply schema.sql or use `node run-migration.js migrations/008_add_online_members_indexes.sql` for specific indexes.
17. **Betlist checkpoint collision**: If running multiple betlist date ranges simultaneously, checkpoints are filename-scoped (`betlist-checkpoint-YYYYMMDD-YYYYMMDD.json`) to prevent conflicts. Valid for 24 hours (longer for historical backfill).
18. **Betlist duplicates**: `ON CONFLICT DO NOTHING` handles overlapping scrape windows at DB level. If stale duplicates exist from schema changes, run `node analyze-duplicates.js` for guidance.

## Performance Tuning

### Database Performance

**Indexes for online_members table** (applied via schema.sql or migration 008):

- `idx_online_members_date_loginat` - Date-based queries (10x faster)
- `idx_online_members_lookup` - Member lookup (100x faster)
- `idx_online_members_member_activity` - Activity tracking (50x faster)

**Query optimization:**

```sql
-- Fast: Uses idx_online_members_date_loginat
SELECT * FROM online_members
WHERE date_from = '2026-01-07'
ORDER BY loginat DESC;

-- Fast: Uses idx_online_members_lookup
SELECT * FROM online_members
WHERE member_id = 'USER123'
AND date_from >= CURRENT_DATE - INTERVAL '7 days';
```

**Table partitioning** (for 10M+ records):

- Migration 009: Monthly partitions with auto-management functions
- Apply when queries slow down despite indexes (typically >10M records)
- Run: `node run-migration.js migrations/009_add_online_members_partitioning.sql`

### Memory Management

**Browser recycling** (automatic in parallel scheduler):

- Restarts browser every 360 executions (~6 hours at 1-minute average interval)
- Prevents memory leaks from accumulated page states
- Maintains stable 150-180MB memory usage
- Logged as: "🔄 Browser recycled (360 executions completed)"

**Manual optimization:**

- Close unused pages immediately: `await page.close()`
- Clear large objects after use: `data = null`
- Use stream processing for large datasets (see online-member pagination)

### Scaling Guidelines

**Online-member scraper scaling:**

- <500 members: Every 1 minute works fine (12s execution)
- 500-5,000 members: Every 1-2 minutes (20-30s execution)
- 5,000-10,000 members: Every 3 minutes (45-60s execution) ← CURRENT
- 10,000-15,000 members: Every 3-4 minutes (70-90s execution)
- 15,000+ members: Every 5 minutes or consider horizontal scaling

**Database scaling:**

- <1M records: Base schema with indexes sufficient
- 1M-10M records: Monitor query performance, add custom indexes as needed
- 10M+ records: Enable table partitioning (migration 009)
- 100M+ records: Consider time-series database or data archival strategy

**Scheduler scaling:**

- Up to 6 scrapers in parallel: Single browser handles efficiently
- 7-10 scrapers: Consider splitting into separate scheduler instances
- 10+ scrapers: Use multiple scheduler processes with different scraper groups
