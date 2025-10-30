# Copilot Instructions for PD888 Scraper

## Project Overview

This is a **production web scraping system** for PD888 betting platform that runs scheduled data collection across 4 main scrapers (Summary, Member, Betlist, Credit Statement). Uses Playwright for browser automation and stores results in both files (JSON/PDF) and PostgreSQL database. Includes Backblaze B2 cloud backup, comprehensive logging, and runs on 5-minute intervals via node-cron.

**Parallel Execution**: Since v2.0, all scrapers can run simultaneously in multiple tabs within a single browser session for 2-3x faster performance (~60s vs ~120-180s).

## Architecture

### Modular Scraper System

```
src/index.js → orchestrator that runs scrapers by name
src/scrapers/   → {summary,member,betlist,credit-statement,other}-scraper.js
src/utils/      → shared utilities (browser, file, logger, db, html-parser)
src/config/     → centralized CONFIG object and database pool
```

**Pattern**: Each scraper exports an async function (e.g., `scrapeSummaryReport(options)`) that returns `{ success, error?, outputPath?, runId? }`. All scrapers follow identical workflow:

1. Test DB connection (gracefully degrades if DB unavailable)
2. Launch browser and login via `performLogin(page)` OR use shared session (parallel mode)
3. Navigate to target page and fetch API data
4. Save to timestamped folders: `{scraper}-YYYY-MM-DD/{scraper}-TIMESTAMP/`
5. Insert data to database tables via `db-operations.js`
6. Upload to Backblaze B2 if enabled
7. Return success result

**Execution Modes**:

- **Standalone**: Each scraper launches its own browser, logs in independently (backward compatible)
- **Parallel**: All scrapers share one browser with multiple tabs, single login (~2-3x faster)

### Database Schema

8 tables with single-run tracking pattern:

- **scrape_runs** (parent): tracks each scrape execution with `run_id`, `scrape_type`, `scrape_date`, `scrape_5m_number`, `status`
  - Allowed `scrape_type` values: 'summary', 'member', 'betlist', 'credit-statement'
- Child tables: `summary_transaction`, `summary_bonus`, `summary_winlose`, `members`, `betlist`, `credit_statements` - all reference `scrape_run_id` with CASCADE delete

**Critical**: `scrape_5m_number` exists ONLY in `scrape_runs` (normalized design after migration 008). Each scrape run calculates its 5-minute interval number (0-287 per day, where 0=00:00-00:04, 287=23:55-23:59) via `get5MinuteInterval()` in `src/utils/file.js`.

### Configuration Management

All settings centralized in `src/config/index.js`:

- `CONFIG` object: credentials, URLs, browser/PDF settings, timeouts, B2 config
- Endpoint arrays: `SUMMARY_ENDPOINTS`, `MEMBER_ENDPOINT`, `BETLIST_ENDPOINT`, `CREDIT_STATEMENT_ENDPOINT`
- Environment variables loaded via dotenv (see `.env.example`)

**Important**: Use `APP_USERNAME`/`APP_PASSWORD` (NOT `USERNAME`/`PASSWORD`) to avoid Windows system variable conflicts.

### Database Connection

Connection pooling via `src/config/database.js`:

- Supports SSL connections for cloud databases (Linode/Akamai, AWS RDS): Set `DB_SSL=true` in `.env`
- Connection timeout: 60 seconds (configurable via `DB_CONNECT_TIMEOUT`)
- Pool size: Max 10 clients (configurable via `DB_POOL_MAX`)
- Always use `getClient()` for transactions and release in `finally` block
- Use `testConnection()` before scraping to gracefully degrade if DB unavailable

## Key Workflows

### Adding a New Scraper

1. Copy `src/scrapers/other-scraper.js` as template
2. Customize endpoint URL and API request body
3. Add export to `src/index.js` and switch case in `runScraper()`
4. Create database table with FK to `scrape_runs.run_id`
5. Add bulk insert function to `src/utils/db-operations.js`
6. Add npm script to `package.json`

### Running Scrapers

```bash
# Individual scrapers
npm run scrape:summary|member|betlist|credit-statement

# All scrapers sequentially (5s delay between) - Legacy mode
npm run scrape:all

# All scrapers in parallel (2-3x faster, single browser) - Recommended
npm run scrape:all:parallel

# Production scheduler (5-min intervals, runs in parallel mode by default)
node scheduler.js

# Database migrations
node run-migrations.js

# Test database connection
npm run db:test
```

### Parallel Execution Pattern

All scrapers support optional `options` parameter for parallel execution:

```javascript
const result = await scrapeSummaryReport({
  browser: sharedBrowser, // Existing browser instance
  page: newTab, // New tab in existing browser
  dbConnected: true, // DB status from parent
  sharedSession: true, // Skip login, use shared session
});
```

Orchestrated by `src/utils/parallel-scraper.js` which:

1. Launches single browser and performs login once
2. Creates array of scraper promises with individual tabs
3. Executes `Promise.all()` for true parallelism
4. Aggregates results from all scrapers
5. Closes browser after all complete

### HTML Data Extraction

API responses contain HTML that needs parsing. Use `src/utils/html-parser.js` functions:

- `parseMemberLink(html)` → extracts username, memberId, url
  - Handles standard format: `<a href="/detail?mid=10">user</a>`
  - Handles onclick format: `<a href="#" onclick="parent.addPanel(..., 'https://.../member/detail/45', ...)">user</a>`
- `parseMemberCountLink(html)` → extracts count from onclick links
- `parseGameName(html)` → extracts game from betlist detail field
- `parseDateTime(datetime)` → converts "YYYY/MM/DD HH:MM:SS" or "YYYY-MM-DD HH:MM:SS" to ISO format
- `stripHtmlTags(html)` → cleans HTML to plain text

### Database Operations

Use transaction wrapper pattern from `db-operations.js`:

```javascript
const client = await getClient();
await client.query("BEGIN");
try {
  await bulkInsertFunction(client, data);
  await client.query("COMMIT");
} catch (e) {
  await client.query("ROLLBACK");
  throw e;
} finally {
  client.release();
}
```

**Duplicate Prevention**: All child table inserts use `ON CONFLICT DO NOTHING` pattern. Betlist uses composite unique constraint `(bet_datetime, reference_number, member_username)` - returns `{ inserted: X, skipped: Y }` to track duplicates.

## Testing & Debugging

### Test Suite

- 47 Jest tests with 67% coverage
- Run: `npm test` (watch: `npm run test:watch`)
- Test files: `__tests__/{utils,browser-actions,api-fetching,file-operations,config}.test.js`

### Debug Utilities

Files in `debug/` directory for isolated testing:

- `debug-member-scraper.js` → test member page interaction
- `debug-date-inputs.js` → validate date pickers
- `test-member-endpoint.js` → verify API responses

### Logging System

Production logging via `src/utils/logger.js`:

- **Console + File**: All logs written to `logs/scraper-YYYY-MM-DD.log`
- **Timer Pattern**: Use `createTimer('Label')` → `.start()` → `.end()` for duration tracking
- **Log Levels**: `logInfo()`, `logSuccess()`, `logError()`, `logWarning()`
- **Cleanup**: `cleanupOldLogs(30)` keeps last 30 days

## Project Conventions

### File Naming

- Folders: `{scraper-type}-YYYY-MM-DD/{scraper-type}-TIMESTAMP/`
- Timestamps: ISO format with colons replaced by hyphens (e.g., `2025-10-10T09-55-38-600Z`)
- Files: `{scraper-name}-{timestamp}.{json|pdf}`

### API Communication Pattern

All API requests use:

```javascript
await fetchApiData(page, url, {
  website: "0",
  currency: "PHP",
  date_from: dateString,
  date_to: dateString,
  sort: "",
  order: "",
});
```

Response format: `{ rows: [...], footer?: [...] }` or `{ error: true, ... }`

### Browser Automation

- Headless by default (set `CONFIG.BROWSER.HEADLESS = false` for debugging)
- Fixed viewport: 1280x670
- Wait pattern: Use `page.waitForTimeout(CONFIG.TIMEOUTS.*)` between operations
- Login sequence: Navigate → Fill credentials → Click submit with `waitForNavigation`

### Error Handling

- **Graceful DB degradation**: Scrapers continue if DB connection fails, only logging warnings
- **Try-catch everywhere**: Main function wraps entire scraper flow
- **Browser cleanup**: Always close in `finally` block
- **Status tracking**: Update `scrape_runs.status` to 'failed' on errors

## Migration System

Migrations in `migrations/` run sequentially via `run-migrations.js`:

- Naming: `00X_description.sql` (001→002→003...)
- Master file: `run_all_migrations.sql` executes all in order
- Recent: Migration 007 added `scrape_5m_number`, Migration 008 normalized it to parent table only
- Migration 009 added `credit_statements` table (21 columns with member extraction)
- Migration 010 added 'credit-statement' to scrape_type constraint (CRITICAL for credit statement scraper)
- Migration 011 added composite UNIQUE constraint on betlist (bet_datetime, reference_number, member_username) for duplicate prevention

## Cloud Backup (Optional)

Backblaze B2 integration via `src/utils/b2-upload.js`:

- **Default**: DISABLED (`B2_UPLOAD_ENABLED=false`) for maximum speed
- **Recommendation**: Use separate async upload service instead of inline uploads
- Enable inline: Set `B2_UPLOAD_ENABLED=true` in .env (adds 3-5s per scraper)
- Requires: `B2_APPLICATION_KEY_ID`, `B2_APPLICATION_KEY`, `B2_BUCKET_ID`
- When enabled: Uploads entire output folder after successful scrape
- Uses `generateB2FolderPath()` for consistent cloud naming

**Performance Note**: Disabled by default to prioritize scraping speed. Implement separate upload service for async cloud backup.

## Documentation

- **README.md**: Main user guide with setup instructions
- **DATABASE-SETUP.md**: PostgreSQL installation and schema details
- **CRON-SETUP.md**: Scheduling guide (node-cron, Windows Task Scheduler, systemd)
- **PARALLEL-EXECUTION.md**: Parallel scraping guide with performance comparison
- **API.md**: Endpoint reference
- **migrations/README.md**: Database migration guide
- **CREDIT-STATEMENT-SETUP-COMPLETE.md**: Credit statement scraper complete guide
- **CREDIT-STATEMENT-DATA-STRUCTURE.md**: Credit statement data structure and queries
- **CHANGELOG.md**: Version history

## Critical Notes

1. **5-Minute Interval System**: Scheduler runs at :00, :05, :10, :15, :20, :25, :30, :35, :40, :45, :50, :55. Each run gets unique `scrape_5m_number` (0-287, where 0=00:00-00:04, 287=23:55-23:59)
2. **Database Connection Pooling**: Use `pool` from `src/config/database.js`, always release clients in `finally` blocks
3. **SSL for Cloud Databases**: Set `DB_SSL=true` in `.env` for Linode/Akaai, AWS RDS, or other managed PostgreSQL instances
4. **Rate Limiting**: 3-5 second delays between scrapers to avoid detection (see `TIMEOUTS.BETWEEN_REQUESTS` in config)
5. **PDF Capture**: Must be captured from SAME page load as API data for synchronization
6. **Windows Path Handling**: Use `path.join()` for cross-platform compatibility
7. **Environment Variables**: Never commit `.env` file (use `.env.example` template)
8. **Betlist Duplicate Prevention**: Uses composite UNIQUE constraint on `(bet_datetime, reference_number, member_username)` because `reference_number` can be "0" for multiple bets due to source system bug. All inserts use `ON CONFLICT DO NOTHING` pattern and return `{ inserted, skipped }` counts.

## Common Tasks

**Check errors**: `npm run get:errors` or review `logs/scraper-YYYY-MM-DD.log`

**Test DB connection**: `npm run db:test`

**Manual migration**: `psql -U postgres -d paldo888_scraper -f migrations/00X_name.sql`

**Clear old data**: Use `cleanup-database.js` to remove old scrape runs (cascades to children)

**List DB structure**: `node list-tables.js` (shows all tables and row counts)
