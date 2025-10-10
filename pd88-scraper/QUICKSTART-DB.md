# Quick Start Guide - Database Setup (Windows)

## ✅ What You Need

1. PostgreSQL installed (you already have version 17!)
2. Database credentials configured in `.env`
3. Database created

## 🚀 Quick Setup (3 Steps)

### Step 1: Configure `.env` File

```powershell
# Copy the example file
Copy-Item .env.example .env

# Edit .env and set your database password
# (Use notepad, VS Code, or any text editor)
```

Make sure these lines are set correctly in `.env`:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=paldo888_scraper
DB_USER=postgres
DB_PASSWORD=YOUR_ACTUAL_PASSWORD_HERE
```

### Step 2: Create the Database

**Easiest way - Using pgAdmin:**

1. Open pgAdmin (should be in your Start Menu)
2. Connect to PostgreSQL (enter your password)
3. Right-click "Databases" → "Create" → "Database"
4. Name: `paldo888_scraper`
5. Click "Save"

**Alternative - Using PowerShell:**

```powershell
node -e "require('pg').Pool({host:'localhost',port:5432,user:'postgres',password:'YOUR_PASSWORD',database:'postgres'}).query('CREATE DATABASE paldo888_scraper').then(()=>{console.log('✅ Database created!');process.exit(0)}).catch(e=>{console.error('❌ Error:',e.message);process.exit(1)})"
```

### Step 3: Run Migrations

```powershell
npm run db:migrate
```

That's it! ✅

## 🧪 Test Your Setup

```powershell
# Test database connection
npm run db:test

# Run a scraper (will save to database)
npm run scrape:summary
```

If you see "✅ Database connection successful" - you're all set!

## 📊 View Your Data

Open **pgAdmin**:

1. Navigate to: paldo888_scraper → Schemas → public → Tables
2. Right-click any table → "View/Edit Data" → "All Rows"

## 🆘 Common Issues

**"Database connection failed"**

- Check PostgreSQL is running: `Get-Service -Name postgresql*`
- Verify password in `.env` matches your postgres password

**"Database does not exist"**

- Create it using pgAdmin (see Step 2 above)

**"psql not recognized"**

- Don't worry! Use `npm run db:migrate` instead (no psql needed)

## 📚 Full Documentation

For detailed instructions, see:

- `WINDOWS-DB-SETUP.md` - Complete Windows setup guide
- `DATABASE-SETUP.md` - General database documentation
- `DATABASE-INTEGRATION.md` - Integration details

## ✨ New Commands Available

```powershell
npm run db:migrate      # Run all database migrations
npm run db:test         # Test database connection
npm run scrape:summary  # Run summary scraper (saves to DB)
npm run scrape:member   # Run member scraper (saves to DB)
npm run scrape:betlist  # Run betlist scraper (saves to DB)
npm run scrape:all      # Run all scrapers
```

---

**Status:** PostgreSQL 17 is installed ✅  
**Next:** Configure `.env` → Create database → Run migrations → Start scraping! 🚀
