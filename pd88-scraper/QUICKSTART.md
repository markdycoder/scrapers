# Quick Start Guide

Get up and running with PD888 Web Scraper in 5 minutes! ⚡

## Prerequisites Check

Before starting, ensure you have:

- ✅ Node.js installed (v14+)
  ```bash
  node --version  # Should show v14.0.0 or higher
  ```
- ✅ npm installed
  ```bash
  npm --version
  ```
- ✅ Valid PD888 credentials
- ✅ API access key

## Installation (3 steps)

### Step 1: Clone & Install

```bash
# Clone the repository
git clone https://github.com/tumaponchard16/pd888-scraper.git
cd pd888-scraper

# Install dependencies
npm install
```

### Step 2: Configure Environment

```bash
# Copy the example environment file
cp .env.example .env

# Edit .env with your credentials
# On Windows: notepad .env
# On Mac/Linux: nano .env
```

Add your credentials to `.env`:

```env
USERNAME=your_username
PASSWORD=your_password
API_KEY=your_api_key
```

### Step 3: Run!

```bash
node paldo-scraper.js
```

That's it! 🎉

## What to Expect

When you run the scraper, you'll see:

```
🚀 Launching browser...
⏰ Run timestamp: 2025-10-07T09-04-39-116Z
🔗 Navigating to login page...
🔐 Filling login credentials...
👆 Clicking login button...
✅ Logged in successfully!
```

After ~20-30 seconds, it will complete and create:

```
summary-2025-10-07/
└── summary-2025-10-07T09-04-39-116Z/
    ├── summary-2025-10-07T09-04-39-116Z.json  ← API data
    └── summary-page-2025-10-07T09-04-39-116Z.pdf  ← Screenshot
```

## Verify Success

Check your output:

```bash
# List the created files
ls -la summary-*/summary-*/

# View the JSON data
cat summary-*/summary-*/summary-*.json

# Open the PDF
# Windows: start summary-*/summary-*/summary-*.pdf
# Mac: open summary-*/summary-*/summary-*.pdf
# Linux: xdg-open summary-*/summary-*/summary-*.pdf
```

## Common Issues

### Issue: "Cannot find module 'playwright'"

**Solution:**

```bash
npm install
```

### Issue: "Login failed"

**Solution:**

- Check credentials in `.env`
- Ensure no extra spaces
- Verify username/password are correct

### Issue: "API_KEY is undefined"

**Solution:**

```bash
# Make sure .env file exists
ls -la .env

# Check if API_KEY is set
cat .env | grep API_KEY
```

### Issue: "Permission denied"

**Solution:**

```bash
# Make sure you have write permissions
chmod +w .

# Or run from a directory you own
```

## Next Steps

Now that you're up and running:

1. 📖 Read the full [README.md](README.md) for detailed documentation
2. ⚙️ Customize settings in `CONFIG` object
3. 🔄 Schedule regular runs (see [Scheduling](#scheduling))
4. 📊 Process the JSON data for your needs

## Scheduling

### Windows (Task Scheduler)

1. Open Task Scheduler
2. Create Basic Task
3. Set trigger (e.g., daily at 9 AM)
4. Action: Start a program
   - Program: `node`
   - Arguments: `C:\path\to\paldo888-scraper\paldo-scraper.js`
   - Start in: `C:\path\to\paldo888-scraper`

### Mac/Linux (Cron)

```bash
# Edit crontab
crontab -e

# Run daily at 9 AM
0 9 * * * cd /path/to/paldo888-scraper && node paldo-scraper.js
```

## Tips & Tricks

### 1. Run in background

```bash
# Linux/Mac
nohup node paldo-scraper.js > scraper.log 2>&1 &

# Windows PowerShell
Start-Process node -ArgumentList "paldo-scraper.js" -NoNewWindow
```

### 2. Custom date range

Currently uses today's date. To modify:

```javascript
// In paldo-scraper.js, change:
const today = getTodayDate();

// To:
const today = "2025-10-05"; // Custom date
```

### 3. Multiple runs

```bash
# Run 3 times
for i in {1..3}; do
  node paldo-scraper.js
  sleep 60  # Wait 1 minute between runs
done
```

### 4. Monitor runs

```bash
# Watch the output folder grow
watch -n 5 'ls -lh summary-*/*/'
```

## Getting Help

If you're stuck:

1. Check the [Troubleshooting](README.md#troubleshooting) section
2. Review [common issues](#common-issues) above
3. Search [existing issues](https://github.com/tumaponchard16/pd888-scraper/issues)
4. Create a [new issue](https://github.com/tumaponchard16/pd888-scraper/issues/new)

## Resources

- 📖 [Full Documentation](README.md)
- 🤝 [Contributing Guide](CONTRIBUTING.md)
- 📝 [Changelog](CHANGELOG.md)
- 🐛 [Report Issues](https://github.com/tumaponchard16/pd888-scraper/issues)

Happy scraping! 🚀
