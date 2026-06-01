# PM2 Deployment Guide

This guide explains how to deploy the Yume Agent Winloss Scraper using PM2 process manager for production environments.

## Why PM2?

PM2 is a production-grade process manager for Node.js that provides:

- ✅ Automatic crash recovery with configurable restart strategies
- ✅ Built-in log management with rotation
- ✅ Zero-downtime restarts
- ✅ Process monitoring (CPU, memory, uptime)
- ✅ Startup script generation for auto-start on boot
- ✅ Cluster mode support for load balancing (if needed)

## Installation

### 1. Install PM2 Globally

```bash
npm install -g pm2
```

### 2. Verify Installation

```bash
pm2 --version
```

## Deployment

### Start the Scheduler

```bash
npm run pm2:start
```

This starts the scheduler in background using the configuration in `ecosystem.config.cjs`.

### Verify It's Running

```bash
npm run pm2:status
# Or
pm2 list
```

You should see:

```
┌─────┬──────────────────────────┬─────────────┬─────────┬─────────┬──────────┐
│ id  │ name                     │ mode        │ ↺       │ status  │ cpu      │
├─────┼──────────────────────────┼─────────────┼─────────┼─────────┼──────────┤
│ 0   │ yume-scraper-scheduler   │ fork        │ 0       │ online  │ 0%       │
└─────┴──────────────────────────┴─────────────┴─────────┴─────────┴──────────┘
```

## Monitoring

### View Live Logs

```bash
npm run pm2:logs
# Or with filtering
pm2 logs yume-scraper-scheduler --lines 100
```

Press `Ctrl+C` to exit log view.

### Monitor CPU & Memory

```bash
npm run pm2:monit
```

This opens a real-time monitoring interface showing:

- CPU usage
- Memory consumption
- Log output
- Process metadata

### Check Process Details

```bash
pm2 show yume-scraper-scheduler
```

## Common Operations

### Restart the Scheduler

```bash
npm run pm2:restart
# Or with zero-downtime
pm2 reload yume-scraper-scheduler
```

### Stop the Scheduler

```bash
npm run pm2:stop
```

### Start After Stop

```bash
pm2 start yume-scraper-scheduler
```

### Remove from PM2

```bash
npm run pm2:delete
```

## Auto-Start on System Boot

### Enable Startup Script

```bash
# Save current process list
pm2 save

# Generate startup script
pm2 startup
```

PM2 will output a command to run with sudo/admin privileges. Example:

```bash
# Linux/Mac
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u yourusername --hp /home/yourusername

# Windows (Run PowerShell as Administrator)
pm2-startup install
```

Run the provided command, then:

```bash
pm2 save
```

### Verify Startup Configuration

```bash
pm2 list
```

After server reboot, PM2 should automatically restore all saved processes.

### Disable Auto-Start

```bash
pm2 unstartup
```

## Log Management

Logs are stored in `logs/` directory:

- `logs/pm2-out.log` - Standard output
- `logs/pm2-error.log` - Error output

### View Logs

```bash
# Live tail
npm run pm2:logs

# Last 100 lines
pm2 logs yume-scraper-scheduler --lines 100

# Only errors
pm2 logs yume-scraper-scheduler --err

# Flush old logs
pm2 flush
```

### Log Rotation (Optional)

Install PM2 log rotation module:

```bash
pm2 install pm2-logrotate

# Configure rotation
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
pm2 set pm2-logrotate:compress true
```

## Custom Scheduling

To change the scraper interval, edit `ecosystem.config.cjs`:

```javascript
{
  name: "yume-scraper-scheduler",
  script: "scheduler.js",
  args: "--schedule='*/10 * * * *'",  // Every 10 minutes
}
```

Then restart:

```bash
pm2 reload ecosystem.config.cjs
pm2 save
```

## Troubleshooting

### Scheduler Not Starting

```bash
# Check PM2 logs
pm2 logs yume-scraper-scheduler --err

# Check if port/file is in use
pm2 list
```

### High Memory Usage

```bash
# Check memory consumption
pm2 monit

# Restart to clear memory
pm2 restart yume-scraper-scheduler
```

### Process Keeps Crashing

```bash
# View crash logs
pm2 logs yume-scraper-scheduler --err --lines 200

# Check scraper.log for details
cat scraper.log
```

Common issues:

- Missing `.env` file or invalid credentials
- Playwright browser not installed: `npm run install-browser`
- Network/proxy issues

### Reset PM2

```bash
# Stop all processes
pm2 stop all

# Delete all processes
pm2 delete all

# Clear logs
pm2 flush

# Clear saved process list
pm2 save --force
```

## Advanced Configuration

### Cluster Mode (Multiple Scrapers)

If you need to run multiple scraper instances:

```javascript
// ecosystem.config.cjs
{
  name: "yume-scraper-scheduler",
  script: "scheduler.js",
  instances: 2,  // Run 2 instances
  exec_mode: "cluster",
}
```

**Warning:** This may cause duplicate scrapes. Only use if you need parallel processing with different schedules.

### Memory Management

Add memory limits to prevent runaway processes:

```javascript
{
  name: "yume-scraper-scheduler",
  script: "scheduler.js",
  max_memory_restart: "500M",  // Restart if memory exceeds 500MB
}
```

### Environment-Specific Config

```javascript
{
  name: "yume-scraper-scheduler",
  script: "scheduler.js",
  env_production: {
    NODE_ENV: "production",
    LOG_LEVEL: "info",
  },
  env_development: {
    NODE_ENV: "development",
    LOG_LEVEL: "debug",
  },
}
```

Start with specific environment:

```bash
pm2 start ecosystem.config.cjs --env production
```

## Comparison: PM2 vs Windows Task Scheduler

| Feature          | PM2                            | Windows Task Scheduler    |
| ---------------- | ------------------------------ | ------------------------- |
| Crash recovery   | Immediate, exponential backoff | 1-minute delay, 3 retries |
| Log management   | Built-in rotation              | Manual via scraper.log    |
| Monitoring       | Real-time dashboard            | Event Viewer only         |
| Cross-platform   | ✅ Yes (Linux, Mac, Windows)   | ❌ Windows only           |
| Resource usage   | Low (~20MB RAM)                | Very low (~5MB RAM)       |
| Setup complexity | Simple (`npm run pm2:start`)   | Requires admin PowerShell |
| Cluster mode     | ✅ Yes                         | ❌ No                     |

**Recommendation:** Use PM2 for production, especially on Linux servers. Use Task Scheduler only on Windows when PM2 is not available.
