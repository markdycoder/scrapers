# Cron Job & Scheduler Setup Guide

This guide shows you how to schedule the scrapers to run automatically at specific times.

## 📋 Table of Contents

- [Option 1: Node-cron (Cross-platform)](#option-1-node-cron-cross-platform)
- [Option 2: Windows Task Scheduler](#option-2-windows-task-scheduler)
- [Option 3: Linux/macOS Cron](#option-3-linuxmacos-cron)
- [Testing Your Setup](#testing-your-setup)
- [Monitoring and Logging](#monitoring-and-logging)

---

## Option 1: Node-cron (Cross-platform)

**Best for**: Running scrapers as a persistent Node.js process

### Installation

```bash
npm install node-cron
```

### Usage

We've provided a ready-to-use `scheduler.js` file with pre-configured schedules:

```bash
# Start the scheduler (keeps running)
node scheduler.js
```

Default schedules:

- **Summary Scraper**: Every day at 2:00 AM
- **Other Scraper**: Every day at 3:00 AM
- **All Scrapers**: Every Sunday at 1:00 AM

### Customizing Schedules

Edit `scheduler.js` and modify the cron patterns:

```javascript
// Daily at 2:00 AM
cron.schedule("0 2 * * *", async () => {
  await scrapeSummaryReport();
});

// Every 6 hours
cron.schedule("0 */6 * * *", async () => {
  await scrapeSummaryReport();
});

// Every weekday at 9:00 AM
cron.schedule("0 9 * * 1-5", async () => {
  await scrapeSummaryReport();
});
```

### Cron Pattern Format

```
┌────────────── minute (0-59)
│ ┌──────────── hour (0-23)
│ │ ┌────────── day of month (1-31)
│ │ │ ┌──────── month (1-12)
│ │ │ │ ┌────── day of week (0-7, 0 or 7 = Sunday)
│ │ │ │ │
* * * * *
```

**Common patterns**:

- `0 2 * * *` - Every day at 2:00 AM
- `30 14 * * 1` - Every Monday at 2:30 PM
- `0 0 1 * *` - First day of every month at midnight
- `0 */6 * * *` - Every 6 hours
- `0 9-17 * * 1-5` - Every hour from 9 AM to 5 PM, Monday to Friday
- `*/15 * * * *` - Every 15 minutes

### Running as a Background Service

**Windows** (using PM2):

```bash
npm install -g pm2
pm2 start scheduler.js --name paldo-scheduler
pm2 save
pm2 startup
```

**Linux/macOS** (using systemd):

```bash
# Create service file: /etc/systemd/system/paldo-scheduler.service
[Unit]
Description=Paldo Scraper Scheduler
After=network.target

[Service]
Type=simple
User=youruser
WorkingDirectory=/path/to/paldo888-scraper
ExecStart=/usr/bin/node /path/to/paldo888-scraper/scheduler.js
Restart=always

[Install]
WantedBy=multi-user.target

# Enable and start
sudo systemctl enable paldo-scheduler
sudo systemctl start paldo-scheduler
```

---

## Option 2: Windows Task Scheduler

**Best for**: Windows users who prefer GUI-based scheduling

### Method 1: Using Batch Files

We've provided ready-to-use batch files:

- `run-summary-scraper.bat` - Run summary scraper
- `run-all-scrapers.bat` - Run all scrapers

### Steps:

1. **Open Task Scheduler**

   - Press `Win + R`, type `taskschd.msc`, press Enter

2. **Create a New Task**

   - Click "Create Basic Task..."
   - Name: "Paldo Summary Scraper"
   - Description: "Daily scraper for summary reports"

3. **Set Trigger**

   - Choose "Daily"
   - Set start time (e.g., 2:00 AM)
   - Click Next

4. **Set Action**

   - Choose "Start a program"
   - Program/script: `C:\Chardie\paldo888-scraper\run-summary-scraper.bat`
   - Click Next

5. **Finish**
   - Check "Open the Properties dialog"
   - In Properties → Settings tab:
     - ✅ Run whether user is logged on or not
     - ✅ Run with highest privileges
   - Click OK

### Method 2: Direct Node Command

In the Action step, instead of using a batch file:

- Program/script: `C:\Program Files\nodejs\node.exe`
- Arguments: `src/index.js summary`
- Start in: `C:\Chardie\paldo888-scraper`

---

## Option 3: Linux/macOS Cron

**Best for**: Linux/macOS users comfortable with terminal

### Edit Crontab

```bash
crontab -e
```

### Add Cron Jobs

```bash
# Run summary scraper every day at 2:00 AM
0 2 * * * cd /path/to/paldo888-scraper && node src/index.js summary >> logs/summary.log 2>&1

# Run other scraper every day at 3:00 AM
0 3 * * * cd /path/to/paldo888-scraper && node src/index.js other >> logs/other.log 2>&1

# Run all scrapers every Sunday at 1:00 AM
0 1 * * 0 cd /path/to/paldo888-scraper && node src/index.js all >> logs/all.log 2>&1
```

### Important Notes:

1. **Use absolute paths** for Node.js and script location
2. **Set environment variables** if needed:
   ```bash
   0 2 * * * cd /path/to/paldo888-scraper && /usr/bin/node src/index.js summary
   ```
3. **Redirect output** to log files for debugging

### View Cron Logs

```bash
# View cron logs
tail -f /var/log/syslog | grep CRON

# Or check your custom log files
tail -f /path/to/paldo888-scraper/logs/summary.log
```

---

## Testing Your Setup

### Test Individual Scraper

```bash
# Test summary scraper
node src/index.js summary

# Test other scraper
node src/index.js other

# Test all scrapers
node src/index.js all
```

### Test Scheduler (node-cron)

Temporarily change schedule to run every minute for testing:

```javascript
// In scheduler.js, change:
cron.schedule('0 2 * * *', async () => { ... });

// To:
cron.schedule('* * * * *', async () => { ... });
```

Run scheduler:

```bash
node scheduler.js
```

Wait 1 minute and verify scraper runs. **Don't forget to change it back!**

### Test Windows Task Scheduler

1. Right-click your task
2. Click "Run"
3. Check the "Last Run Result" column (0x0 = success)

---

## Monitoring and Logging

### Create Logs Directory

```bash
mkdir logs
```

### Option 1: Redirect Output to Log Files

**In npm scripts** (package.json):

```json
"scripts": {
  "scrape:summary:log": "node src/index.js summary >> logs/summary.log 2>&1"
}
```

**In batch files**:

```batch
node src/index.js summary >> logs\summary.log 2>&1
```

**In crontab**:

```bash
0 2 * * * cd /path/to/paldo888-scraper && node src/index.js summary >> logs/summary.log 2>&1
```

### Option 2: Add Logging to Scrapers

Install a logging library:

```bash
npm install winston
```

Create `src/utils/logger.js`:

```javascript
const winston = require("winston");

const logger = winston.createLogger({
  level: "info",
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: "logs/error.log", level: "error" }),
    new winston.transports.File({ filename: "logs/combined.log" }),
  ],
});

module.exports = logger;
```

Use in scrapers:

```javascript
const logger = require("../utils/logger");

logger.info("Scraper started");
logger.error("Scraper failed", { error: error.message });
```

### Option 3: Email Notifications

Install nodemailer:

```bash
npm install nodemailer
```

Add to scheduler.js:

```javascript
const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: "your-email@gmail.com",
    pass: "your-app-password",
  },
});

// After scraper runs
if (result.success) {
  await transporter.sendMail({
    from: "your-email@gmail.com",
    to: "admin@example.com",
    subject: "Scraper Success",
    text: `Summary scraper completed successfully!\nFolder: ${result.folder}`,
  });
}
```

---

## Recommended Setup

For most users, we recommend:

1. **Development/Testing**: Use `node src/index.js [scraper]` manually
2. **Production (Windows)**: Use Windows Task Scheduler with batch files
3. **Production (Linux/macOS)**: Use crontab with log redirection
4. **Advanced**: Use node-cron with PM2 for process management

---

## Troubleshooting

### Issue: Scraper doesn't run at scheduled time

**Solution**:

- Check system time is correct
- Verify cron/task is enabled
- Check logs for errors
- Test scraper manually first

### Issue: "Module not found" error

**Solution**:

- Use absolute paths in cron/task
- Set working directory correctly
- Verify node_modules is installed

### Issue: Login fails in scheduled run

**Solution**:

- Check .env file is in correct location
- Verify APP_USERNAME and APP_PASSWORD are set
- Test with `node src/index.js summary` manually first

### Issue: Permission denied

**Solution**:

- Run with appropriate user privileges
- Check file permissions: `chmod +x scheduler.js`
- Use "Run with highest privileges" in Windows Task Scheduler

---

## Best Practices

1. **Always test manually first** before scheduling
2. **Use logging** to track scraper runs
3. **Monitor disk space** - scrapers create many files
4. **Set up alerts** for failed runs
5. **Archive old data** periodically
6. **Use version control** for scheduler configuration
7. **Document your schedules** in comments
8. **Have a backup schedule** (e.g., weekly full run)

---

## Example Production Setup

```javascript
// scheduler.js - Production configuration
const cron = require("node-cron");
const { scrapeSummaryReport } = require("./src/index");
const fs = require("fs");
const path = require("path");

// Create logs directory if it doesn't exist
const logsDir = path.join(__dirname, "logs");
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir);
}

// Log to file
function log(message) {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] ${message}\n`;
  fs.appendFileSync(path.join(logsDir, "scheduler.log"), logMessage);
  console.log(message);
}

log("Scheduler started");

// Run summary scraper every day at 2:00 AM
cron.schedule("0 2 * * *", async () => {
  log("Starting summary scraper...");

  try {
    const result = await scrapeSummaryReport();

    if (result.success) {
      log(`✅ Summary scraper completed: ${result.folder}`);
    } else {
      log(`❌ Summary scraper failed: ${result.error}`);
      // Send alert email here
    }
  } catch (error) {
    log(`❌ Unexpected error: ${error.message}`);
    // Send alert email here
  }
});

// Health check every hour
cron.schedule("0 * * * *", () => {
  log("Health check: Scheduler is running");
});
```

---

For more information, see:

- [node-cron documentation](https://github.com/node-cron/node-cron)
- [Windows Task Scheduler guide](https://docs.microsoft.com/en-us/windows/win32/taskschd/task-scheduler-start-page)
- [Crontab guide](https://crontab.guru/)
