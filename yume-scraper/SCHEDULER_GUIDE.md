# Scheduler Guide - Agent Winloss Scraper

This guide explains how to run the scraper on a schedule (every 10 minutes).

## Three Ways to Run the Scheduler

### Option 1: Manual Scheduler (Recommended for Testing)

Run the scheduler manually in a terminal window:

```bash
npm run scheduler
```

This will:

- Run the scraper immediately
- Schedule it to run every 10 minutes
- Keep running until you press Ctrl+C

**Pros:** Easy to test, see logs in real-time  
**Cons:** Stops when you close the terminal

### Option 2: Windows Batch File

Double-click `run-scheduler.bat` or run:

```cmd
run-scheduler.bat
```

Same as Option 1, but uses a batch file for convenience.

### Option 3: Windows Task Scheduler (Recommended for Production)

For the scraper to run automatically even after restarts:

1. **Install the scheduled task** (run as Administrator):

   ```powershell
   npm run install-task
   ```

2. **Verify installation:**

   - Press Win+R, type `taskschd.msc`, press Enter
   - Look for "YumeAgentWinlossScraper" in Task Scheduler Library

3. **Start the task manually** (optional):
   ```powershell
   Start-ScheduledTask -TaskName "YumeAgentWinlossScraper"
   ```

**The task will:**

- Start automatically when Windows boots
- Run the scheduler.js which executes scraper every 10 minutes
- Restart up to 3 times if it crashes
- Keep running in the background

## How the Scheduler Works

```
scheduler.js (runs continuously)
    ↓
    Executes scraper.js every 10 minutes
    ↓
    scraper.js
        - Authenticates
        - Fetches agent winloss data
        - Generates JSON and HTML files
        - Saves to output/YYYY-MM-DD/
```

## Cron Schedule

The scheduler uses this cron pattern:

```
*/10 * * * *
```

Meaning:

- `*/10` - Every 10 minutes
- `*` - Every hour
- `*` - Every day
- `*` - Every month
- `*` - Every day of week

## Output Files

Files are saved to `output/YYYY-MM-DD/`:

```
output/
├── 2025-12-20/
│   ├── agent-winloss-2025-12-20-1430.json
│   ├── agent-winloss-2025-12-20-1430.html
│   ├── agent-winloss-2025-12-20-1440.json
│   ├── agent-winloss-2025-12-20-1440.html
│   └── ...
```

## Logs

View logs in `scraper.log`:

```bash
# View last 50 lines
Get-Content scraper.log -Tail 50

# Watch logs in real-time
Get-Content scraper.log -Wait -Tail 20
```

## Troubleshooting

### Scheduler not running every 10 minutes

Check if scheduler.js is running:

```powershell
Get-Process node
```

### Task Scheduler not working

1. Open Task Scheduler (taskschd.msc)
2. Find "YumeAgentWinlossScraper"
3. Right-click → Properties
4. Check "History" tab for errors

### Stop the scheduled task

```powershell
Stop-ScheduledTask -TaskName "YumeAgentWinlossScraper"
```

### Remove the scheduled task

```powershell
Unregister-ScheduledTask -TaskName "YumeAgentWinlossScraper" -Confirm:$false
```

## Changing the Schedule

Edit `scheduler.js` and change the cron pattern:

```javascript
// Every 10 minutes (default)
cron.schedule("*/10 * * * *", async () => {

// Every 5 minutes
cron.schedule("*/5 * * * *", async () => {

// Every 30 minutes
cron.schedule("*/30 * * * *", async () => {

// Every hour
cron.schedule("0 * * * *", async () => {
```

After changing, restart the scheduler or the Windows task.

## Best Practices

1. **Test first**: Run `npm run scheduler` manually to verify it works
2. **Check logs**: Monitor `scraper.log` for errors
3. **Disk space**: Old output files will accumulate - clean up periodically
4. **Session cookies**: The scheduler will reuse session cookies to reduce logins
5. **Error handling**: The scheduler automatically retries failed runs

## Example Workflow

```bash
# 1. Setup (first time only)
npm install
npm run install-browser
cp .env.example .env
# Edit .env with your credentials

# 2. Test the scraper
npm start

# 3. Test the scheduler
npm run scheduler
# Let it run for 20-30 minutes, verify it runs twice

# 4. Install as Windows task (run PowerShell as Administrator)
npm run install-task

# 5. Verify task is running
Get-ScheduledTask -TaskName "YumeAgentWinlossScraper"

# 6. View logs
Get-Content scraper.log -Wait -Tail 20
```
