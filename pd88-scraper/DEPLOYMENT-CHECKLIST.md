# Production Deployment Checklist

## 🎯 Quick Deployment Guide

Copy and paste these commands directly into your Ubuntu server terminal.

```bash
# ====================================
# STEP 1: Clone/Update Repository
# ====================================
cd /root
git clone https://github.com/tumaponchard16/pd888-scraper.git pd88-scraper
# Or if already cloned:
cd /root/pd88-scraper
git pull origin main

# ====================================
# STEP 2: Install Dependencies
# ====================================
npm install

# ====================================
# STEP 3: Install Playwright Browsers
# ⚠️  CRITICAL - Most common mistake!
# ====================================
npx playwright install chromium
npx playwright install-deps chromium

# ====================================
# STEP 4: Configure Environment
# ====================================
# Create .env file with your credentials
nano .env

# Paste your configuration (sample below)
# Then press: Ctrl+X, Y, Enter to save

# ====================================
# STEP 5: Database Setup
# ====================================
# Test connection
npm run db:test

# Run migrations (creates tables)
npm run db:migrate

# ====================================
# STEP 6: Test Scrapers
# ====================================
# Test one scraper manually
npm run scrape:betlist

# Check if data was saved
# (Use your database credentials)

# ====================================
# STEP 7: Install PM2
# ====================================
sudo npm install -g pm2

# ====================================
# STEP 8: Start Scheduler
# ====================================
pm2 start ecosystem.config.js

# ====================================
# STEP 9: Enable Auto-Start on Reboot
# ====================================
pm2 save
pm2 startup
# Run the command PM2 outputs

# ====================================
# STEP 10: Verify Everything Works
# ====================================
pm2 status
pm2 logs paldo888-scheduler --lines 50

# ====================================
# ✅ DEPLOYMENT COMPLETE!
# ====================================
```

## 📋 Detailed Checklist

### Prerequisites

- [ ] Ubuntu 20.04+ server with root access
- [ ] Node.js 14+ installed (`node --version`)
- [ ] Git installed (`git --version`)
- [ ] 2GB+ RAM available
- [ ] PostgreSQL client installed (`psql --version`)

### Repository Setup

- [ ] Repository cloned to `/root/pd88-scraper`
- [ ] Latest code pulled (`git pull origin main`)
- [ ] Correct branch checked out (`git branch`)

### Dependencies

- [ ] Node.js packages installed (`npm install`)
- [ ] **Playwright browsers installed** (`npx playwright install chromium`) ⚠️
- [ ] System dependencies installed (`npx playwright install-deps chromium`)
- [ ] Verify browsers: `ls -la /root/.cache/ms-playwright/`

### Environment Configuration

- [ ] `.env` file created in project root
- [ ] Database credentials configured (DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD)
- [ ] SSL settings configured (DB_SSL, DB_SSL_REJECT_UNAUTHORIZED)
- [ ] API credentials configured (APP_USERNAME, APP_PASSWORD, API_KEY)
- [ ] Backblaze B2 configured (B2_UPLOAD_ENABLED, credentials)
- [ ] Environment verified: `cat .env | grep -v PASSWORD`

### Database Setup

- [ ] Database connection tested (`npm run db:test`)
- [ ] Migrations run successfully (`npm run db:migrate`)
- [ ] 8 tables created (scrape_runs, betlist, members, etc.)
- [ ] Composite unique constraint exists on betlist table
- [ ] Verify tables: `psql -h <host> -p <port> -U <user> -d <db> -c "\dt"`

### Testing

- [ ] Manual scraper test successful (`npm run scrape:betlist`)
- [ ] Data appears in database (check `scrape_runs` and `betlist` tables)
- [ ] JSON file created in output folder
- [ ] PDF file created in output folder
- [ ] B2 upload successful (if enabled)
- [ ] No errors in console output

### PM2 Setup

- [ ] PM2 installed globally (`pm2 --version`)
- [ ] Scheduler started (`pm2 start ecosystem.config.js`)
- [ ] Status shows "online" (`pm2 status`)
- [ ] Logs showing scraper runs (`pm2 logs paldo888-scheduler`)
- [ ] Configuration saved (`pm2 save`)
- [ ] Startup script configured (`pm2 startup`)
- [ ] Startup command executed (the one PM2 outputs)

### Verification

- [ ] Scheduler running: `pm2 status` shows "online"
- [ ] Memory usage reasonable (400-800MB)
- [ ] CPU usage low (<5% idle, 10-20% during scraping)
- [ ] Logs show scraper runs every 5 minutes
- [ ] Database shows new records every 5 minutes
- [ ] No error messages in logs
- [ ] PM2 restarts count is 0 (except manual restarts)

### Post-Deployment

- [ ] Document server IP address
- [ ] Document database connection details
- [ ] Save PM2 logs location: `/root/pd88-scraper/logs/`
- [ ] Test server reboot: `sudo reboot` then verify scheduler auto-starts
- [ ] Set up monitoring alerts (optional)
- [ ] Schedule weekly checks

## 🔍 Verification Commands

```bash
# Check all services
pm2 status

# View recent logs
pm2 logs paldo888-scheduler --lines 100 --nostream

# Check memory usage
pm2 show paldo888-scheduler | grep memory

# Check database records
psql -h <DB_HOST> -p <DB_PORT> -U <DB_USER> -d <DB_NAME> -c "
SELECT COUNT(*) as total_scrapes,
       MAX(started_at) as last_scrape
FROM scrape_runs;
"

# Check disk space
df -h

# Check system resources
htop
```

## 🚨 Common Issues and Solutions

### Issue 1: Playwright Browser Not Found

**Error:** `Executable doesn't exist at /root/.cache/ms-playwright/...`

**Solution:**

```bash
npx playwright install chromium
npx playwright install-deps chromium
pm2 restart paldo888-scheduler
```

### Issue 2: Database Connection Timeout

**Error:** `Connection terminated due to connection timeout`

**Solution:**

```bash
# Verify .env has correct credentials
cat .env | grep DB_

# Enable SSL for cloud databases
echo "DB_SSL=true" >> .env
echo "DB_SSL_REJECT_UNAUTHORIZED=false" >> .env

# Test connection
npm run db:test

# Restart if successful
pm2 restart paldo888-scheduler
```

### Issue 3: Permission Denied

**Error:** `EACCES: permission denied`

**Solution:**

```bash
# Fix ownership
chown -R root:root /root/pd88-scraper

# Fix permissions
chmod -R 755 /root/pd88-scraper

# Recreate logs directory
mkdir -p /root/pd88-scraper/logs
chmod 755 /root/pd88-scraper/logs
```

### Issue 4: Port Already in Use

**Error:** `EADDRINUSE: address already in use`

**Solution:**

```bash
# Find process using port
lsof -i :PORT_NUMBER

# Kill old process
pm2 delete paldo888-scheduler

# Start fresh
pm2 start ecosystem.config.js
```

## 📞 Support Resources

- **Documentation**: `/root/pd88-scraper/README.md`
- **Production Guide**: `/root/pd88-scraper/PRODUCTION-DEPLOYMENT.md`
- **Troubleshooting**: `/root/pd88-scraper/DATABASE-CONNECTION-TROUBLESHOOTING.md`
- **PM2 Config**: `/root/pd88-scraper/ecosystem.config.js`
- **Logs**: `/root/pd88-scraper/logs/`

## 🎉 Success Indicators

Your deployment is successful when:

- ✅ `pm2 status` shows scheduler as "online"
- ✅ Logs show scraper runs every 5 minutes (:00, :05, :10, etc.)
- ✅ Database `scrape_runs` table shows new records every 5 minutes
- ✅ Memory usage stable around 400-800MB
- ✅ No error messages in `pm2 logs`
- ✅ Output files created in dated folders
- ✅ PM2 restarts count is 0 or very low
- ✅ Scheduler survives server reboot

## 🔄 Regular Maintenance

### Daily

- [ ] Check `pm2 status` - verify scheduler is online
- [ ] Quick log scan: `pm2 logs paldo888-scheduler --lines 20`

### Weekly

- [ ] Review memory usage: `pm2 show paldo888-scheduler`
- [ ] Check database growth: query record counts
- [ ] Review error logs: `pm2 logs --err --lines 100`
- [ ] Verify disk space: `df -h`

### Monthly

- [ ] Update code: `git pull origin main`
- [ ] Update dependencies: `npm install`
- [ ] Reinstall browsers: `npx playwright install chromium`
- [ ] Restart scheduler: `pm2 restart paldo888-scheduler`
- [ ] Review performance trends

## 📝 Sample .env File

```bash
# Login Credentials
APP_USERNAME=datascraper
APP_PASSWORD=your_password

# API Configuration
API_KEY=your_api_key

# URLs
LOGIN_URL=https://pd888.nigaxo.com/login
REPORTS_URL=https://pd888.nigaxo.com/report/summary-new
API_BASE_URL=https://pd888.vobaka.com/api/report

# Backblaze B2
B2_UPLOAD_ENABLED=true
B2_APPLICATION_KEY_ID=your_key_id
B2_APPLICATION_KEY=your_key
B2_BUCKET_ID=your_bucket_id
B2_BUCKET_NAME=your_bucket_name
B2_FOLDER_PREFIX=paldo888-scraper/

# Database (Linode/Akamai Managed PostgreSQL)
DB_HOST=your-db-host.akamaidb.net
DB_PORT=20678
DB_NAME=defaultdb
DB_USER=akmadmin
DB_PASSWORD=your_db_password
DB_SSL=true
DB_SSL_REJECT_UNAUTHORIZED=false
DB_CONNECT_TIMEOUT=60000
```
