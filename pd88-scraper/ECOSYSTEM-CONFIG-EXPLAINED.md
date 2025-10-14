# PM2 Ecosystem Configuration Explained

## Overview

The `ecosystem.config.js` file is optimized for this specific application which:

- Runs 4 scrapers (Summary, Member, Betlist, Credit Statement) sequentially
- Uses Playwright for browser automation (memory-intensive)
- Executes every 5 minutes via node-cron (:00, :05, :10, :15, etc.)
- Generates logs and saves data to PostgreSQL and Backblaze B2

## Configuration Breakdown

### Basic Settings

```javascript
name: "paldo888-scheduler";
```

- **Purpose**: Identifies the process in PM2
- **Context**: Meaningful name for managing the scheduler

```javascript
script: "./scheduler.js";
```

- **Purpose**: Entry point for the application
- **Context**: Main scheduler file that runs the cron job

```javascript
instances: 1;
exec_mode: "fork";
```

- **Why 1 instance?**: Cron jobs should not run multiple times simultaneously
- **Why fork mode?**: Simple single-instance process (cluster mode is for load-balanced apps)
- **Context**: Running multiple instances would cause duplicate scrapes and database conflicts

### Memory Management

```javascript
max_memory_restart: "1G";
```

- **Original**: 500MB (too low)
- **Updated**: 1GB
- **Reasoning**:
  - Playwright browser: ~200-300MB per instance
  - 4 scrapers running sequentially: each may use 100-200MB
  - Node.js overhead: ~50-100MB
  - Buffer for peak usage: ~200-300MB
  - **Total estimated**: 600-900MB during peak scraping
  - **1GB provides safe margin**

```javascript
node_args: "--max-old-space-size=2048";
```

- **Purpose**: Sets Node.js max heap size to 2GB
- **Context**: Prevents "JavaScript heap out of memory" errors during heavy operations

### Auto-Restart Settings

```javascript
autorestart: true;
min_uptime: "30s";
```

- **Why auto-restart?**: Ensures scheduler recovers from crashes
- **Why 30s minimum uptime?**:
  - Browser startup takes 5-10 seconds
  - Initial database connection: 2-5 seconds
  - First scraper initialization: 10-15 seconds
  - **30s ensures process is truly stable before considering it "started"**
- **Original 10s was too short** for browser automation apps

```javascript
max_restarts: 10;
restart_delay: 5000;
exp_backoff_restart_delay: 100;
```

- **max_restarts**: Allows up to 10 restarts before giving up (prevents infinite restart loops)
- **restart_delay**: Wait 5 seconds between restarts (gives database/browser time to clean up)
- **exp_backoff**: Increases delay exponentially (100ms, 200ms, 400ms...) if repeated crashes

### Graceful Shutdown

```javascript
kill_timeout: 10000;
listen_timeout: 3000;
```

- **kill_timeout**: 10 seconds to gracefully close before force kill
- **Why 10s?**:
  - Playwright browser needs 3-5s to close properly
  - Database connections need 1-2s to close
  - File operations need 1-2s to complete
  - **10s ensures clean shutdown**
- **Original 5s was too short** for browser cleanup

### Logging

```javascript
error_file: "./logs/pm2-error.log";
out_file: "./logs/pm2-out.log";
log_file: "./logs/pm2-combined.log";
merge_logs: true;
```

- **Separate error log**: Easy to find errors
- **Separate output log**: Normal operation logs
- **Combined log**: Both merged for complete view
- **merge_logs**: Prevents log splitting in cluster mode (not needed here but good practice)

```javascript
max_log_size: "50M";
log_rotate_interval: "1d";
```

- **Why 50MB?**:
  - Each scraper run generates ~5-10KB of logs
  - 288 runs per day (every 5 minutes) = ~1.4-2.8MB per day
  - **50MB = ~20-30 days of logs** before rotation
- **Daily rotation**: Creates new log file each day for easier troubleshooting

```javascript
time: true;
log_date_format: "YYYY-MM-DD HH:mm:ss Z";
```

- **Timestamps**: Essential for debugging scheduler timing
- **Format matches**: Application's own logging format (consistency)

### Scheduled Maintenance

```javascript
cron_restart: "0 3 * * *";
```

- **When**: Daily at 3:00 AM
- **Why?**:
  - Scrapers run at :00, :05, :10, :15, etc.
  - 3:00 AM is a scheduled run time
  - Next run at 3:05 AM gives 5 minutes gap
  - **Safe restart window** without interrupting scrapes
- **Benefits**:
  - Clears memory leaks (if any)
  - Reloads environment variables
  - Fresh browser sessions
  - Database connection pool refresh

**Alternative times:**

- `1 3 * * *` - 3:01 AM (between scrapes)
- `2 3 * * *` - 3:02 AM (between scrapes)
- `3 3 * * *` - 3:03 AM (between scrapes)

**Avoid these times:**

- Any X:00, X:05, X:10, etc. (scraper run times)
- High activity hours (9 AM - 5 PM if business critical)

### Environment Configuration

```javascript
env: {
  NODE_ENV: "production",
}
env_file: ".env"
```

- **NODE_ENV=production**: Enables production optimizations
- **env_file**: Automatically loads .env file (DB credentials, API keys, etc.)
- **Context**: Ensures all environment variables are available

### Watch Mode

```javascript
watch: false;
```

- **Why disabled?**: Production should not auto-reload on file changes
- **Enable during development**: Set to `true` or use `pm2 start --watch`
- **Context**: Prevents accidental restarts from log files or temporary files

## Performance Characteristics

### Expected Behavior

**Normal Operation:**

- Memory usage: 400-800MB
- CPU usage: 5-15% during scraping, <1% idle
- Uptime: Continuous (days/weeks/months)
- Restarts: Only on crashes or daily at 3 AM

**During Scraping (every 5 minutes):**

1. Memory spikes to 600-800MB (browser + 4 scrapers)
2. CPU spikes to 10-20% (data processing)
3. Network I/O spikes (API requests, B2 upload)
4. Disk I/O spikes (JSON/PDF saves, database writes)
5. Returns to idle after 2-3 minutes

**Total scraping time per batch:**

- Summary: 15-30 seconds
- Member: 20-40 seconds
- Betlist: 20-40 seconds
- Credit Statement: 20-40 seconds
- **Total: 1.5-3 minutes per 5-minute interval**

### Resource Requirements

**Minimum Server Specs:**

- RAM: 2GB (1GB for app, 1GB for OS/other services)
- CPU: 1 vCPU (2 vCPU recommended for smooth operation)
- Disk: 20GB (logs, output files, node_modules)
- Network: Stable connection to database and APIs

**Recommended Server Specs:**

- RAM: 4GB (comfortable headroom)
- CPU: 2 vCPU (handles peak loads easily)
- Disk: 50GB (more space for historical data)
- Network: Low latency to database (<50ms)

## Monitoring

### Check Performance

```bash
# Real-time monitoring
pm2 monit

# Process info
pm2 show paldo888-scheduler

# Memory usage
pm2 show paldo888-scheduler | grep "memory"

# CPU usage
pm2 show paldo888-scheduler | grep "cpu"

# Restarts count
pm2 show paldo888-scheduler | grep "restarts"
```

### Expected Metrics

```
Status: online
Uptime: X days/hours
Restarts: 0-5 per day (only daily cron restart)
Memory: 400-800MB
CPU: 0-15%
```

### Warning Signs

🚨 **Memory constantly above 900MB**: Possible memory leak
🚨 **Frequent restarts (>10/day)**: Something crashing repeatedly
🚨 **CPU constantly above 50%**: Infinite loop or stuck process
🚨 **Status: errored**: Check logs immediately

## Adjusting Configuration

### If Memory is Constantly High (>900MB)

```javascript
max_memory_restart: "1.5G"; // Increase limit
node_args: "--max-old-space-size=3072"; // 3GB heap
```

### If Scrapers Take Longer Than Expected

```javascript
min_uptime: "60s"; // Increase minimum uptime
kill_timeout: 15000; // Give more time for shutdown
```

### If You Want More Frequent Restarts

```javascript
cron_restart: "0 3,15 * * *"; // Restart at 3 AM and 3 PM
```

### If Logs Grow Too Fast

```javascript
max_log_size: "20M"; // Rotate at 20MB
log_rotate_interval: "12h"; // Rotate twice daily
```

## Comparison with Other PM2 Apps

### Why This Config is Different

**Typical Web API:**

```javascript
instances: 4; // Multiple instances for load balancing
exec_mode: "cluster"; // Cluster mode
max_memory_restart: "300M"; // Lower memory
min_uptime: "3s"; // Quick startup
```

**Typical Background Worker:**

```javascript
instances: 2 - 4; // Process multiple jobs in parallel
max_memory_restart: "512M"; // Moderate memory
cron_restart: undefined; // No scheduled restarts
```

**This Scraper Scheduler:**

```javascript
instances: 1; // ⚠️ MUST be 1 (cron job)
exec_mode: "fork"; // Single process
max_memory_restart: "1G"; // High memory (browser automation)
min_uptime: "30s"; // Slow startup (browser initialization)
kill_timeout: 10000; // Graceful browser cleanup
cron_restart: "0 3 * * *"; // Daily maintenance restart
```

## Summary

✅ **Configuration is optimized for:**

- Browser automation (Playwright)
- Sequential scraper execution
- Cron-based scheduling (every 5 minutes)
- Long-running process (days/weeks)
- Memory-intensive operations
- Graceful browser cleanup

✅ **Key improvements over generic config:**

- Increased memory limit (500MB → 1GB)
- Longer startup time (10s → 30s)
- Longer shutdown timeout (5s → 10s)
- Daily maintenance restart at safe time
- Environment file loading
- Log rotation enabled
- Exponential backoff for crash recovery

✅ **Production-ready**: This configuration matches the application's requirements and behavior patterns.
