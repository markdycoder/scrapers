# PostgreSQL Setup Guide for Windows

## Step 1: Download PostgreSQL

If you haven't installed PostgreSQL yet (or need the client tools):

1. Go to: https://www.postgresql.org/download/windows/
2. Download the PostgreSQL installer (latest version)
3. Run the installer and follow these steps:
   - Choose installation directory (default is fine)
   - Select components: **PostgreSQL Server** and **Command Line Tools**
   - Choose data directory (default is fine)
   - Set a password for the postgres user (remember this!)
   - Use default port: 5432
   - Complete the installation

## Step 2: Verify PostgreSQL is Running

Open PowerShell as Administrator and check if PostgreSQL service is running:

```powershell
Get-Service -Name postgresql*
```

If it's not running, start it:

```powershell
Start-Service -Name "postgresql-x64-17"  # Adjust version number if different
```

## Step 3: Configure Your Environment

1. Copy `.env.example` to `.env`:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Edit `.env` and set your database credentials:
   ```env
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=paldo888_scraper
   DB_USER=postgres
   DB_PASSWORD=your_postgres_password_here
   ```

## Step 4: Create the Database

You have two options:

### Option A: Using pgAdmin (GUI - Easiest)

1. Open **pgAdmin** (installed with PostgreSQL)
2. Connect to your PostgreSQL server (use the password you set during installation)
3. Right-click on "Databases" → "Create" → "Database"
4. Name it: `paldo888_scraper`
5. Click "Save"

### Option B: Using PowerShell with our Node.js script

First, test your database connection:

```powershell
npm run db:test
```

If the connection works, you can create the database using Node.js:

```powershell
node -e "require('pg').Pool({host:'localhost',port:5432,user:'postgres',password:'YOUR_PASSWORD',database:'postgres'}).query('CREATE DATABASE paldo888_scraper').then(()=>{console.log('Database created!');process.exit(0)}).catch(e=>{console.error(e.message);process.exit(1)})"
```

**Replace `YOUR_PASSWORD` with your actual postgres password!**

## Step 5: Run Database Migrations

Now that you have the database created, run the migrations using Node.js:

```powershell
npm run db:migrate
```

You should see output like:

```
=========================================
🗄️  PostgreSQL Database Migration Runner
=========================================

🔍 Testing database connection...
Database connection successful. Server time: ...

⏱️  Starting migrations...
=========================================

📄 Running migration: 001_create_scrape_runs.sql
   ✅ Success: 001_create_scrape_runs.sql

📄 Running migration: 002_create_summary_transaction.sql
   ✅ Success: 002_create_summary_transaction.sql

...

🎉 All migrations completed successfully!
```

## Step 6: Verify Setup

Test that everything is working:

```powershell
# Test database connection
npm run db:test

# Run a scraper (will save to database)
npm run scrape:summary
```

## Troubleshooting

### Error: "Database connection failed"

**Check PostgreSQL is running:**

```powershell
Get-Service -Name postgresql*
```

**Check your .env file:**

- Make sure DB_PASSWORD matches your postgres user password
- Verify DB_NAME is `paldo888_scraper`
- Ensure DB_HOST is `localhost` and DB_PORT is `5432`

### Error: "password authentication failed"

Your password in `.env` doesn't match the postgres user password.

To reset the postgres password:

1. Open pgAdmin
2. Right-click on your server → "Properties"
3. Go to "Connection" tab → "Password"
4. Enter a new password
5. Update your `.env` file with the new password

### Error: "database does not exist"

You need to create the database first (see Step 4 above).

### Error: "relation already exists"

The migrations have already been run. If you want to start fresh:

1. Open pgAdmin
2. Right-click on `paldo888_scraper` database → "Delete/Drop"
3. Recreate the database
4. Run migrations again

## Using pgAdmin to Query Data

After running scrapers, you can view the data in pgAdmin:

1. Open pgAdmin
2. Navigate to: Servers → PostgreSQL → Databases → paldo888_scraper → Schemas → public → Tables
3. Right-click on any table (e.g., `scrape_runs`) → "View/Edit Data" → "All Rows"

## Alternative: Using DBeaver (Free Database Tool)

If you prefer a different tool:

1. Download DBeaver: https://dbeaver.io/download/
2. Install and open DBeaver
3. Click "New Database Connection" → Select "PostgreSQL"
4. Enter connection details:
   - Host: localhost
   - Port: 5432
   - Database: paldo888_scraper
   - Username: postgres
   - Password: (your postgres password)
5. Test connection and finish

Now you can browse and query your data easily!

## Quick Commands Reference

```powershell
# Test database connection
npm run db:test

# Run all migrations
npm run db:migrate

# Run scrapers (now saves to database!)
npm run scrape:summary
npm run scrape:member
npm run scrape:betlist
npm run scrape:all
```

## Next Steps

Once everything is set up:

- Run the scrapers to populate the database
- Use pgAdmin or DBeaver to query and analyze your data
- Set up scheduled tasks to run scrapers automatically
- Create backup routines for your database

---

**Need Help?**

- Check PostgreSQL logs in: `C:\Program Files\PostgreSQL\17\data\log\`
- Review the `logs/` directory in your project for scraper errors
- Make sure your `.env` file has correct database credentials
