# Production Deployment Guide - Scheduler

## Overview

The scheduler (`scheduler.js`) runs scrapers every 5 minutes. In production, you need a process manager to keep it running continuously, even after closing the terminal or server reboots.

## � Prerequisites

Before deploying, ensure your server has:

- Node.js 14+ installed
- Git installed
- PostgreSQL client installed (for `psql` commands)
- Sufficient resources (2GB RAM, 2 vCPU recommended)

## �🚀 Complete Deployment Steps

### Step 0: Initial Server Setup

```bash
# SSH into your Ubuntu server
ssh root@your-server

# Navigate to project directory
cd /root/pd88-scraper

# Pull latest code
git pull origin main

# Install Node.js dependencies
npm install

# ⚠️ CRITICAL: Install Playwright browsers
npx playwright install chromium

# Install system dependencies for Playwright (if needed)
npx playwright install-deps chromium
```

**Why this step is critical:**

- `npm install` only installs Node.js packages
- Playwright requires separate browser binary installation
- Without this, you'll get: "Executable doesn't exist at /root/.cache/ms-playwright/..."

### Step 1: Install PM2

```bash
# Install PM2 globally
sudo npm install -g pm2

# Verify installation
pm2 --version
```

### Step 2: Start the Scheduler

**Option A: Simple start**

```bash
cd /root/pd88-scraper
pm2 start scheduler.js --name paldo888-scheduler
```

**Option B: Using ecosystem file (recommended)**

```bash
cd /root/pd88-scraper
pm2 start ecosystem.config.js
```

### Step 3: Verify It's Running

```bash
# Check status
pm2 status

# Expected output:
# ┌─────┬──────────────────────┬─────────┬─────────┬─────────┬──────────┐
# │ id  │ name                 │ mode    │ ↺       │ status  │ cpu      │
# ├─────┼──────────────────────┼─────────┼─────────┼─────────┼──────────┤
# │ 0   │ paldo888-scheduler   │ fork    │ 0       │ online  │ 0%       │
# └─────┴──────────────────────┴─────────┴─────────┴─────────┴──────────┘

# View logs in real-time
pm2 logs paldo888-scheduler

# View last 50 lines of logs
pm2 logs paldo888-scheduler --lines 50
```

### Step 4: Auto-Start on Server Reboot

```bash
# Save current PM2 configuration
pm2 save

# Generate startup script
pm2 startup

# PM2 will output a command like:
# sudo env PATH=$PATH:/usr/bin /usr/lib/node_modules/pm2/bin/pm2 startup systemd -u root --hp /root

# Copy and execute that command (example):
sudo env PATH=$PATH:/usr/bin /usr/lib/node_modules/pm2/bin/pm2 startup systemd -u root --hp /root

# Verify it's enabled
systemctl status pm2-root
```

### Step 5: Test Auto-Restart

```bash
# Simulate a crash
pm2 stop paldo888-scheduler

# PM2 will automatically restart it
pm2 status
# Status should be "online" again

# Reboot test (optional)
sudo reboot

# After reboot, SSH back in and check:
pm2 status
# Should show the scheduler running
```

## 📊 PM2 Management Commands

### Viewing Status and Logs

```bash
# List all processes
pm2 list

# Detailed info about scheduler
pm2 show paldo888-scheduler

# View logs (live tail)
pm2 logs paldo888-scheduler

# View logs (last 100 lines)
pm2 logs paldo888-scheduler --lines 100

# View only error logs
pm2 logs paldo888-scheduler --err

# View only output logs
pm2 logs paldo888-scheduler --out

# Monitor CPU and memory usage
pm2 monit
```

### Starting/Stopping

```bash
# Start scheduler
pm2 start ecosystem.config.js
# or
pm2 start paldo888-scheduler

# Stop scheduler
pm2 stop paldo888-scheduler

# Restart scheduler
pm2 restart paldo888-scheduler

# Reload (0-downtime restart)
pm2 reload paldo888-scheduler

# Delete from PM2
pm2 delete paldo888-scheduler
```

### After Code Updates

```bash
# Pull latest changes
cd /root/pd88-scraper
git pull origin main

# Install dependencies if needed
npm install

# Restart with new code
pm2 restart paldo888-scheduler

# Or reload (smoother, 0-downtime)
pm2 reload paldo888-scheduler

# View logs to verify
pm2 logs paldo888-scheduler --lines 20
```

### Managing Logs

```bash
# View all logs
pm2 logs

# Clear all logs
pm2 flush

# Rotate logs (if getting too large)
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
```

## 🔧 Alternative Deployment Options

### Option 2: systemd Service (Linux Native)

Create a systemd service file:

```bash
sudo nano /etc/systemd/system/paldo888-scheduler.service
```

Add this content:

```ini
[Unit]
Description=PD888 Scraper Scheduler
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/root/pd88-scraper
ExecStart=/usr/bin/node /root/pd88-scraper/scheduler.js
Restart=always
RestartSec=10
StandardOutput=append:/root/pd88-scraper/logs/scheduler-systemd.log
StandardError=append:/root/pd88-scraper/logs/scheduler-systemd-error.log

# Environment variables from .env file
EnvironmentFile=/root/pd88-scraper/.env

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
# Reload systemd
sudo systemctl daemon-reload

# Enable on boot
sudo systemctl enable paldo888-scheduler

# Start service
sudo systemctl start paldo888-scheduler

# Check status
sudo systemctl status paldo888-scheduler

# View logs
sudo journalctl -u paldo888-scheduler -f

# Stop service
sudo systemctl stop paldo888-scheduler

# Restart service
sudo systemctl restart paldo888-scheduler
```

### Option 3: Screen Session (Simple but Not Recommended)

```bash
# Install screen
sudo apt-get install screen

# Start a named screen session
screen -S paldo888

# Inside screen, start scheduler
cd /root/pd88-scraper
node scheduler.js

# Detach from screen: Press Ctrl+A, then D

# Reattach to screen
screen -r paldo888

# Kill screen session
screen -X -S paldo888 quit
```

**Disadvantages:**

- No auto-restart on crash
- No auto-start on reboot
- Harder to manage

### Option 4: nohup (Simple but Basic)

```bash
cd /root/pd88-scraper

# Start with nohup
nohup node scheduler.js > logs/scheduler-nohup.log 2>&1 &

# Get process ID
echo $!

# Check if running
ps aux | grep scheduler.js

# Kill process
kill <PID>
```

**Disadvantages:**

- No auto-restart
- No monitoring
- Manual process management

## ✅ Recommended Setup Checklist

- [ ] Install PM2: `sudo npm install -g pm2`
- [ ] Start scheduler: `pm2 start ecosystem.config.js`
- [ ] Verify running: `pm2 status`
- [ ] Save configuration: `pm2 save`
- [ ] Setup auto-start: `pm2 startup` (run the command it outputs)
- [ ] Test restart: `pm2 restart paldo888-scheduler`
- [ ] Check logs: `pm2 logs paldo888-scheduler`
- [ ] Verify scraper runs: Check database for new records every 5 minutes

## 📈 Monitoring in Production

### Check Scheduler is Working

```bash
# View recent logs
pm2 logs paldo888-scheduler --lines 50

# Check database for recent scrapes
psql -h <DB_HOST> -p <DB_PORT> -U <DB_USER> -d <DB_NAME> -c "
SELECT run_id, scrape_type, status, started_at
FROM scrape_runs
ORDER BY started_at DESC
LIMIT 10;
"

# Check if scrapers are running every 5 minutes
# Look for timestamps at :00, :05, :10, :15, etc.
```

### Set Up Alerts (Optional)

```bash
# Install PM2 monitoring
pm2 install pm2-server-monit

# View monitoring dashboard
pm2 web
# Opens on http://localhost:9615
```

## 🚨 Troubleshooting

### Error: "Executable doesn't exist at /root/.cache/ms-playwright/..."

**Error Message:**

```
browserType.launch: Executable doesn't exist at /root/.cache/ms-playwright/chromium_headless_shell-1193/chrome-linux/headless_shell
```

**Cause:** Playwright browsers not installed

**Solution:**

```bash
cd /root/pd88-scraper

# Install Playwright browsers
npx playwright install chromium

# If you get dependency errors, install system dependencies
npx playwright install-deps chromium

# Verify installation
ls -la /root/.cache/ms-playwright/

# Restart scheduler
pm2 restart paldo888-scheduler
```

**Note:** This is the most common deployment error. Always run `npx playwright install chromium` after `npm install`.

### Scheduler Not Running

```bash
# Check PM2 status
pm2 status

# If not listed, start it
pm2 start ecosystem.config.js

# Check logs for errors
pm2 logs paldo888-scheduler --err
```

### Scheduler Crashes Repeatedly

```bash
# View error logs
pm2 logs paldo888-scheduler --err

# Check if database connection works
cd /root/pd88-scraper
npm run db:test

# Check if .env file exists
cat .env | head -5

# Restart with verbose logging
pm2 restart paldo888-scheduler --update-env
```

### Not Auto-Starting on Reboot

```bash
# Check if startup script is configured
pm2 startup

# Regenerate startup script
pm2 unstartup
pm2 startup

# Save current processes
pm2 save

# Check systemd service status
systemctl status pm2-root
```

## 📚 Additional Resources

- [PM2 Official Documentation](https://pm2.keymetrics.io/)
- [PM2 Quick Start](https://pm2.keymetrics.io/docs/usage/quick-start/)
- [PM2 Cluster Mode](https://pm2.keymetrics.io/docs/usage/cluster-mode/)
- [PM2 Log Management](https://pm2.keymetrics.io/docs/usage/log-management/)

## 🎯 Quick Reference

```bash
# Start
pm2 start ecosystem.config.js

# Status
pm2 status

# Logs
pm2 logs paldo888-scheduler

# Restart
pm2 restart paldo888-scheduler

# Stop
pm2 stop paldo888-scheduler

# Save config
pm2 save

# Auto-start on boot
pm2 startup
```
