# Yume Agent Winloss Scraper

Automated scraper for Yume agent winloss data with customizable scheduling.

## Features

✅ **Agent Winloss Data Scraping** - Fetches daily agent performance data  
✅ **JSON & HTML Output** - Generates both machine-readable and human-friendly reports  
✅ **Customizable Scheduling** - Run on any cron schedule (every minute, hourly, daily, etc.)  
✅ **Session Persistence** - Reuses cookies to minimize logins  
✅ **Proxy Support** - Cloudflare bypass capability  
✅ **Windows Task Scheduler** - Run as background service

## Quick Start

1. **Install dependencies:**

```bash
npm install
npm run install-browser
```

2. **Configure credentials:**

```bash
cp .env.example .env
# Edit .env with your Yume credentials
```

3. **Test the scraper:**

```bash
npm start
```

4. **Run scheduler (every 10 minutes):**

```bash
npm run scheduler
```

## Usage

### One-Time Scrape

```bash
# Today's data (default)
npm start

# Specific date range
node scraper.js --date-from=2025-12-20 --date-to=2025-12-20
```

### Scheduled Scraping

**Option 1: Manual (Terminal Window)**

```bash
# Every minute (default)
npm run scheduler

# Every 5 minutes
node scheduler.js --schedule="*/5 * * * *"

# Every 15 minutes
node scheduler.js --schedule="*/15 * * * *"

# Every 30 minutes
node scheduler.js --schedule="*/30 * * * *"

# Every hour
node scheduler.js --schedule="0 * * * *"

# Every 2 hours
node scheduler.js --schedule="0 */2 * * *"

# Daily at noon
node scheduler.js --schedule="0 12 * * *"
```

Runs continuously until you press Ctrl+C.

**Common Cron Schedule Examples:**

| Schedule          | Cron Expression | Description                   |
| ----------------- | --------------- | ----------------------------- |
| Every minute      | `* * * * *`     | Default                       |
| Every 5 minutes   | `*/5 * * * *`   | Run at :00, :05, :10, etc.    |
| Every 10 minutes  | `*/10 * * * *`  | Run at :00, :10, :20, etc.    |
| Every 15 minutes  | `*/15 * * * *`  | Run at :00, :15, :30, :45     |
| Every 30 minutes  | `*/30 * * * *`  | Run at :00 and :30            |
| Every hour        | `0 * * * *`     | Run at the start of each hour |
| Every 2 hours     | `0 */2 * * *`   | Run at :00 of every 2nd hour  |
| Daily at midnight | `0 0 * * *`     | Run once per day at 00:00     |
| Daily at noon     | `0 12 * * *`    | Run once per day at 12:00     |

**Option 2: Windows Task Scheduler (Background Service)**

```powershell
# Run as Administrator
npm run install-task
```

Automatically starts on Windows boot and runs in background.

See [SCHEDULER_GUIDE.md](SCHEDULER_GUIDE.md) for detailed scheduling instructions.

## Output Files

Files are saved to `output/YYYY-MM-DD/agent-winloss/`:

```
output/
├── 2025-12-20/
│   └── agent-winloss/
│       ├── 2025-12-20-14-30.json  ← Raw API response
│       ├── 2025-12-20-14-30.html  ← Formatted report
│       ├── 2025-12-20-14-40.json
│       └── 2025-12-20-14-40.html
```

### JSON Output

Raw API response with agent data:

- Total agents and active members
- Deposit/withdrawal amounts
- Win/loss statistics
- Net P&L per agent
- Footer with totals

### HTML Report

Beautiful formatted report with:

- Summary cards (Total Agents, Active Members, Deposits, Withdrawals, Net P&L)
- Sortable data table
- Color-coded profits/losses (green/red)
- Responsive design

## Data Fields

Each agent record includes:

- `agent_id` - Agent identifier
- `account` - Agent name
- `register` - New registrations
- `active` - Active members
- `deposit` - Total deposits
- `withdrawal` - Total withdrawals
- `stake` - Total bets
- `validstake` - Valid bet amount
- `winloss` - Win/loss amount
- `netpnl` - Net profit & loss
- `subtotal` - Agent subtotal

## Authentication Flow

1. **Session Reuse** - Checks for existing cookies
2. **Session Validation** - Verifies session is still valid
3. **Auto-Login** - Logs in only if session expired
4. **CSRF Token** - Extracts token from `/agent/winloss-new` page
5. **API Request** - Posts to `/agent/winloss-new/data`

## Logging

All operations are logged to `scraper.log`:

```bash
# View last 50 lines
Get-Content scraper.log -Tail 50

# Watch in real-time
Get-Content scraper.log -Wait -Tail 20
```

## Troubleshooting

**Login fails:**

- Check credentials in `.env`
- Verify proxy settings (if using)
- Check `before_login.png` and `after_login.png` screenshots

**No data returned:**

- Verify date range is valid
- Check if agents have activity for that date
- Review `scraper.log` for API errors

**Scheduler not running:**

```powershell
# Check if Node.js process is running
Get-Process node

# View Task Scheduler status
Get-ScheduledTask -TaskName "YumeAgentWinlossScraper"
```

## Project Structure

```
yume-scraper/
├── scraper.js                      # Main scraper logic
├── scheduler.js                    # Cron scheduler (customizable)
├── package.json                    # Dependencies
├── .env                           # Configuration (not in git)
├── .env.example                   # Configuration template
├── run-scheduler.bat              # Windows batch file
├── install-task-scheduler.ps1     # Task Scheduler installer
├── README.md                      # This file
├── SCHEDULER_GUIDE.md             # Detailed scheduling guide
├── output/                        # Generated reports (gitignored)
└── session-cookies.json           # Saved session (gitignored)
```

## Scripts

```bash
npm start              # Run scraper once
npm run scheduler      # Start scheduler (every minute by default)
npm run install-browser # Install Chromium
npm run install-task   # Install Windows Task Scheduler
```

## Configuration (.env)

```env
LOGIN_URL=https://yume.nigaxo.com/login
LOGIN_USERNAME=your_username
LOGIN_PASSWORD=your_password
API_ENDPOINT=https://yume.nigaxo.com/agent/winloss-new/data

# Optional proxy (for Cloudflare bypass)
PROXY_SERVER=your.proxy.server:port
PROXY_USERNAME=proxy_username
PROXY_PASSWORD=proxy_password
```

## Dependencies

- `playwright` - Browser automation
- `dotenv` - Environment variables
- `date-fns` - Date formatting
- `node-cron` - Cron scheduler
