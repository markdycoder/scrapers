# Parallel Execution Guide

## Overview

The PD888 scraper now supports **parallel execution** mode, allowing all scrapers to run simultaneously in multiple tabs within a single browser session. This dramatically improves performance compared to sequential execution.

## Performance Comparison

| Mode           | Browser Sessions    | Execution Time   | Wait Delays            | B2 Upload  |
| -------------- | ------------------- | ---------------- | ---------------------- | ---------- |
| **Sequential** | 4 separate sessions | ~120-180 seconds | 5 seconds between each | Inline     |
| **Parallel**   | 1 shared session    | ~45-60 seconds   | None required          | Disabled\* |

**Performance Gain**: ~2-3x faster ⚡

**Note**: \*B2 uploads are disabled by default for maximum speed. Use a separate service for async uploads.

## How It Works

### Architecture

```
Single Browser Instance
├── Login Once (shared session)
├── Tab 1: Summary Scraper
├── Tab 2: Member Scraper
├── Tab 3: Betlist Scraper
└── Tab 4: Credit Statement Scraper
```

### Key Benefits

1. **Faster Execution**: All scrapers run simultaneously
2. **Single Login**: Authenticates once, reuses session across all tabs
3. **Resource Efficient**: One browser instance instead of four
4. **No Rate Limiting Delays**: No need to wait between scrapers
5. **Better Error Isolation**: If one scraper fails, others continue
6. **No Upload Delays**: B2 uploads disabled for speed (handle separately)

## Usage

### Command Line

```bash
# Run all scrapers in parallel (recommended)
npm run scrape:all:parallel

# Or directly with Node.js
node src/index.js all parallel

# Sequential mode (legacy)
npm run scrape:all
node src/index.js all
```

### Programmatic Usage

```javascript
const { runAllScrapersParallel } = require("./src/index");

async function main() {
  const results = await runAllScrapersParallel();
  console.log("Results:", results);
}

main();
```

### Scheduler

The scheduler (`scheduler.js`) now uses **parallel execution by default** for all scheduled runs.

```bash
# Start the scheduler (runs every 5 minutes in parallel mode)
node scheduler.js
```

## Configuration

### Individual Scrapers

Each scraper now accepts an optional `options` parameter:

```javascript
const result = await scrapeSummaryReport({
  browser: existingBrowser, // Reuse browser instance
  page: existingPage, // Reuse page/tab
  dbConnected: true, // DB connection status
  sharedSession: true, // Skip login (use shared session)
});
```

### Parallel Scraper Utility

Located at `src/utils/parallel-scraper.js`, this utility manages:

- Single browser launch
- Shared login authentication
- Multiple tab creation
- Parallel promise execution
- Error handling per scraper
- Browser cleanup

## Implementation Details

### Modified Scrapers

All main scrapers have been updated to support both modes:

- `src/scrapers/summary-scraper.js`
- `src/scrapers/member-scraper.js`
- `src/scrapers/betlist-scraper.js`
- `src/scrapers/credit-statement-scraper.js`

### Backward Compatibility

**100% backward compatible** - existing code continues to work:

```javascript
// Standalone mode (still works)
const result = await scrapeSummaryReport();

// Parallel mode (new feature)
const result = await scrapeSummaryReport({
  browser: sharedBrowser,
  page: newTab,
  sharedSession: true,
});
```

## Error Handling

Each scraper runs independently:

- If one scraper fails, others continue
- Errors are logged individually
- Results object shows success/failure per scraper
- Browser closes gracefully even on errors

```javascript
{
  summary: { success: true, ... },
  member: { success: false, error: '...' },
  betlist: { success: true, ... },
  creditStatement: { success: true, ... }
}
```

## Best Practices

### When to Use Parallel Mode

✅ **Use parallel mode for**:

- Scheduled production runs
- Bulk data collection
- Time-sensitive scraping
- Efficiency-focused workflows

### When to Use Sequential Mode

⚠️ **Use sequential mode for**:

- Debugging specific scrapers
- Rate-limit sensitive situations
- Memory-constrained environments
- Testing individual components

## Monitoring

### Console Output

```
============================================================
🚀 Starting ALL scrapers in PARALLEL...
💡 Using single browser with multiple tabs
============================================================

[02:50:22] ⏱️  Starting: Parallel Batch Execution
[02:50:22] 🗄️  Testing database connection...
[02:50:23] 🚀 Launching browser...
[02:50:28] 🔐 Performing login (shared for all scrapers)...
[02:50:32] ✅ Login successful - credentials cached for all tabs
[02:50:32] 🚀 Starting 4 scrapers in parallel...
[02:50:32] 📑 Created new tab for Summary scraper
[02:50:32] 📑 Created new tab for Betlist scraper
[02:50:32] 📑 Created new tab for Member scraper
[02:50:32] 📑 Created new tab for Credit Statement scraper
[02:51:21] ✅ Summary scraper completed in 23219ms
[02:51:12] ✅ Member scraper completed in 14179ms
[02:51:12] ✅ Betlist scraper completed in 14195ms
[02:51:12] ✅ Credit Statement scraper completed in 14162ms
[02:51:21] ✅ Parallel Batch Execution completed in 59.3s

============================================================
📊 PARALLEL EXECUTION COMPLETED
============================================================
⏱️  Total duration: 59.30s

Results:
  Summary                        ✅ Success
  Member                         ✅ Success
  Betlist                        ✅ Success
  Credit Statement               ✅ Success
============================================================
```

### Log Files

All parallel execution is logged to `logs/scraper-YYYY-MM-DD.log` with timestamps and duration metrics.

## Troubleshooting

### Issue: Scrapers timeout in parallel

**Solution**: Increase `CONFIG.TIMEOUTS.REPORTS` in `src/config/index.js`

### Issue: Memory errors

**Solution**: Reduce number of parallel scrapers or increase system memory

### Issue: Login fails

**Solution**: Check credentials in `.env` file and verify network connectivity

### Issue: One scraper affects others

**Solution**: Each tab is isolated - check individual scraper logs for specific errors

## Backblaze B2 Upload Strategy

### Current Approach (Optimized for Speed)

B2 uploads are **disabled by default** (`B2_UPLOAD_ENABLED=false`) to maximize scraping speed.

**Why?**

- Uploading during scraping adds 3-5 seconds per scraper
- Network latency can cause bottlenecks
- Parallel execution prioritizes data collection speed

### Recommended Workflow

Create a **separate upload service** that runs independently:

1. **Scraper** (fast): Collects data → Saves to local files → Updates database
2. **Upload Service** (async): Monitors output folders → Uploads to B2 → Marks as uploaded

**Benefits**:

- Scraping completes in ~45-60 seconds (vs ~60-80 with uploads)
- Upload failures don't affect scraping
- Can retry uploads independently
- Better resource utilization

### Implementing Separate Upload Service

Example structure for async upload service:

```javascript
// upload-service.js (to be implemented)
const { uploadFolderToB2 } = require("./src/utils/b2-upload");

// Watch for new scraper output folders
// Upload to B2 when detected
// Update database b2_uploaded status
```

Run separately:

```bash
node upload-service.js  # Runs independently from scraper
```

### Re-enabling Inline Uploads

If you need inline uploads, set in `.env`:

```bash
B2_UPLOAD_ENABLED=true
```

**Note**: This will add 3-5 seconds per scraper to execution time.

## Future Enhancements

Potential improvements:

- [ ] Configurable parallel batch size
- [ ] Dynamic tab allocation based on system resources
- [ ] Retry mechanism for failed scrapers
- [ ] Real-time progress tracking
- [ ] Parallel execution of endpoints within scrapers

## Migration Guide

### From Sequential to Parallel

No code changes required! Just use the new command:

```bash
# Old way (still works)
npm run scrape:all

# New way (faster)
npm run scrape:all:parallel
```

### Scheduler Update

The scheduler automatically uses parallel mode. No configuration needed.

## Technical Architecture

### Flow Diagram

```
┌─────────────────────────────────────────────────┐
│  runScrapersInParallel()                        │
│  ┌───────────────────────────────────────────┐  │
│  │ 1. Test DB Connection (once)              │  │
│  │ 2. Launch Browser (once)                  │  │
│  │ 3. Perform Login (once, shared)           │  │
│  │ 4. Create Promise array                   │  │
│  │    ├─ Summary tab + scraper               │  │
│  │    ├─ Member tab + scraper                │  │
│  │    ├─ Betlist tab + scraper               │  │
│  │    └─ Credit Statement tab + scraper      │  │
│  │ 5. Promise.all() - wait for completion    │  │
│  │ 6. Aggregate results                      │  │
│  │ 7. Close browser                          │  │
│  └───────────────────────────────────────────┘  │
└─────────────────────────────────────────────────┘
```

### Code Structure

```
src/
├── utils/
│   └── parallel-scraper.js        # Parallel execution manager
├── scrapers/
│   ├── summary-scraper.js         # Updated for parallel support
│   ├── member-scraper.js          # Updated for parallel support
│   ├── betlist-scraper.js         # Updated for parallel support
│   └── credit-statement-scraper.js # Updated for parallel support
└── index.js                        # Added runAllScrapersParallel()
```

## Support

For issues or questions:

- Check logs in `logs/scraper-YYYY-MM-DD.log`
- Review individual scraper output
- Enable debug mode: Set `CONFIG.BROWSER.HEADLESS = false`

---

**Last Updated**: October 30, 2025
**Version**: 2.0.0 (Parallel Execution Release)
