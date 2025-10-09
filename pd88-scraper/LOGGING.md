# Logging System Documentation

## Overview

The scraper includes a comprehensive logging system designed for production monitoring. All logs include timestamps and duration tracking for each operation.

## Features

- ✅ **Timestamped Logs**: Every log entry includes ISO 8601 timestamp
- ✅ **Duration Tracking**: Automatic timing for all major operations
- ✅ **File Logging**: All logs saved to daily log files in `logs/` directory
- ✅ **Console Output**: Real-time console output with color-coded messages
- ✅ **Auto Cleanup**: Old log files automatically removed after 30 days
- ✅ **Error Tracking**: Full error messages and stack traces logged

## Log File Location

Log files are stored in the `logs/` directory at the root of the project:

```
logs/
  └── scraper-2025-10-09.log
  └── scraper-2025-10-08.log
  └── scraper-2025-10-07.log
  ...
```

Each day gets its own log file with format: `scraper-YYYY-MM-DD.log`

## Log Format

Each log entry follows this format:

```
[2025-10-09 14:23:45.123] [LEVEL] Message
```

**Levels:**

- `INFO` - General information
- `SUCCESS` - Successful operations
- `WARN` - Warnings
- `ERROR` - Errors with stack traces

## Duration Tracking

All major operations are timed and logged:

### Scheduler Level

- **Complete Batch**: Total time for all 3 scrapers
- **Individual Scrapers**: Time for each scraper (Summary, Member, Betlist)

### Scraper Level (per scraper)

- **Browser Launch**: Time to start browser
- **Login**: Authentication time
- **Page Navigation**: Time to load target page
- **API Data Fetching**: Time to fetch data from endpoints
- **PDF Screenshot**: Time to generate PDF
- **B2 Upload**: Time to upload files (if enabled)
- **Total Scraper Time**: Complete execution time

### Example Log Output

```
[2025-10-09 14:23:45.123] [INFO] ⏱️  Starting: Summary Report Scraper
[2025-10-09 14:23:47.456] [INFO] ⏱️  Starting: Browser Launch
[2025-10-09 14:23:49.789] [INFO] ⏱️  Completed: Browser Launch (Duration: 2.3s)
[2025-10-09 14:23:50.012] [INFO] ⏱️  Starting: Login
[2025-10-09 14:23:52.345] [INFO] ⏱️  Completed: Login (Duration: 2.3s)
[2025-10-09 14:24:15.678] [INFO] ⏱️  Completed: Summary Report Scraper (Duration: 30.6s)
```

## Log Management

### Automatic Cleanup

The system automatically removes log files older than 30 days on scheduler startup:

```javascript
// In scheduler.js
cleanupOldLogs(30); // Keep last 30 days
```

### Manual Cleanup

To manually clean up old logs, you can adjust the retention period:

```javascript
const { cleanupOldLogs } = require("./src/utils/logger");

// Keep last 7 days
cleanupOldLogs(7);

// Keep last 90 days
cleanupOldLogs(90);
```

## Monitoring in Production

### View Today's Logs

```powershell
# PowerShell
Get-Content logs/scraper-2025-10-09.log -Wait
```

```bash
# Bash/Linux
tail -f logs/scraper-2025-10-09.log
```

### Search for Errors

```powershell
# PowerShell
Select-String -Path "logs/*.log" -Pattern "ERROR"
```

```bash
# Bash/Linux
grep "ERROR" logs/*.log
```

### Check Scraper Success Rate

```powershell
# PowerShell
Select-String -Path "logs/scraper-2025-10-09.log" -Pattern "SUCCESS|ERROR"
```

```bash
# Bash/Linux
grep -E "SUCCESS|ERROR" logs/scraper-2025-10-09.log
```

### Find Slow Operations

```powershell
# PowerShell - Find operations taking more than 1 minute
Select-String -Path "logs/*.log" -Pattern "Duration: [0-9]+m"
```

```bash
# Bash/Linux
grep -E "Duration: [0-9]+m" logs/*.log
```

## Log Rotation

The system uses **daily log rotation** automatically:

- Each day gets a new log file
- Old logs are kept for 30 days
- No manual intervention needed

## Integration with Monitoring Tools

### Example: Parse logs for monitoring dashboard

```javascript
const fs = require("fs");
const path = require("path");

function parseLogFile(logFilePath) {
  const content = fs.readFileSync(logFilePath, "utf8");
  const lines = content.split("\n");

  const stats = {
    total: 0,
    success: 0,
    errors: 0,
    warnings: 0,
    durations: [],
  };

  lines.forEach((line) => {
    if (line.includes("[SUCCESS]")) stats.success++;
    if (line.includes("[ERROR]")) stats.errors++;
    if (line.includes("[WARN]")) stats.warnings++;

    // Extract durations
    const durationMatch = line.match(/Duration: ([\d.]+[smh])/);
    if (durationMatch) {
      stats.durations.push(durationMatch[1]);
    }
  });

  return stats;
}
```

## Troubleshooting

### Log files not being created

1. Check if the `logs/` directory exists (created automatically)
2. Verify write permissions on the project directory
3. Check console for errors: `Failed to write to log file`

### Log files growing too large

Adjust the cleanup retention period in `scheduler.js`:

```javascript
// Keep logs for only 7 days instead of 30
cleanupOldLogs(7);
```

### Missing duration information

Ensure all scrapers are using the timer functions:

```javascript
const { createTimer } = require("../utils/logger");

const timer = createTimer("Operation Name");
timer.start();
// ... do work ...
timer.end(); // Automatically logs duration
```

## Best Practices

1. **Monitor log file sizes**: Check periodically if logs are growing too large
2. **Regular backups**: Back up important log files before cleanup
3. **Alert on errors**: Set up monitoring to alert on ERROR entries
4. **Track duration trends**: Monitor operation durations to detect performance issues
5. **Archive old logs**: Before cleanup, archive logs to long-term storage if needed

## API Reference

See `src/utils/logger.js` for all available logging functions:

- `logInfo(message)` - Log informational message
- `logSuccess(message)` - Log success message
- `logWarn(message)` - Log warning
- `logError(message, error)` - Log error with stack trace
- `logSeparator(title)` - Log visual separator
- `createTimer(name)` - Create duration timer
- `formatDuration(ms)` - Format milliseconds to human-readable
- `cleanupOldLogs(days)` - Remove logs older than specified days
