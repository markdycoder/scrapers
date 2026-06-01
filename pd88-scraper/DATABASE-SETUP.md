# PostgreSQL Database Setup Guide

This guide will help you set up the PostgreSQL database for the Paldo888 Scraper project.

## Prerequisites

- PostgreSQL 12 or higher installed
- Node.js and npm installed
- Basic knowledge of PostgreSQL commands

## Installation Steps

### 1. Install PostgreSQL

**Windows:**
Download and install from: https://www.postgresql.org/download/windows/

**Mac (using Homebrew):**

```bash
brew install postgresql@14
brew services start postgresql@14
```

**Linux (Ubuntu/Debian):**

```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql
```

### 2. Create Database

Open a PostgreSQL command prompt or terminal and run:

```bash
# Login as postgres user
psql -U postgres

# Create the database
CREATE DATABASE paldo888_scraper;

# Create a user (optional, but recommended)
CREATE USER paldo_user WITH PASSWORD 'your_secure_password';

# Grant privileges
GRANT ALL PRIVILEGES ON DATABASE paldo888_scraper TO paldo_user;

# Exit psql
\q
```

### 3. Run Migrations

Navigate to the migrations directory and run the migrations:

```bash
# Option 1: Run all migrations at once (recommended)
cd migrations
psql -U postgres -d paldo888_scraper -f run_all_migrations.sql

# Option 2: Run migrations individually
psql -U postgres -d paldo888_scraper -f 001_create_scrape_runs.sql
psql -U postgres -d paldo888_scraper -f 002_create_summary_transaction.sql
psql -U postgres -d paldo888_scraper -f 003_create_summary_bonus.sql
psql -U postgres -d paldo888_scraper -f 004_create_summary_winlose.sql
psql -U postgres -d paldo888_scraper -f 005_create_members.sql
psql -U postgres -d paldo888_scraper -f 006_create_betlist.sql
```

### 4. Configure Environment Variables

Copy the `.env.example` file to `.env`:

```bash
cp .env.example .env
```

Edit the `.env` file and add your database credentials:

```env
# PostgreSQL Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=paldo888_scraper
DB_USER=postgres
DB_PASSWORD=your_database_password_here

# Optional: Connection Pool Settings
DB_POOL_MAX=10
DB_IDLE_TIMEOUT=30000
DB_CONNECT_TIMEOUT=10000
```

### 5. Test Database Connection

Run a test script to verify the connection:

```bash
node -e "require('./src/config/database').testConnection().then(() => process.exit(0))"
```

You should see a message like:

```
Database connection successful. Server time: 2025-10-09...
```

## Database Schema Overview

### Tables Created

1. **scrape_runs** - Tracks all scrape executions

   - Stores run metadata, status, file paths, and B2 upload info

2. **summary_transaction** - Transaction summaries

   - Deposits, withdrawals, rebates, bonuses, etc.

3. **summary_bonus** - Bonus summaries

   - Bonus codes, applications, approvals, amounts

4. **summary_winlose** - Win/Loss summaries by product

   - Stakes, valid amounts, winloss, margins

5. **members** - Member data and statistics

   - User info, transaction counts, gaming stats

6. **betlist** - Individual bet transactions
   - Detailed bet records with outcomes

## How It Works

### Data Flow

1. **Scraper Runs**

   - When a scraper starts, it creates a `scrape_run` record with status `pending`
   - Data is fetched from the API and saved to JSON files
   - Parsed data is inserted into respective tables
   - The `scrape_run` status is updated to `success` or `failed`

2. **HTML Parsing**

   - Member links, game names, and other HTML fields are parsed automatically
   - Data is cleaned and normalized before insertion

3. **Database Transactions**
   - Bulk inserts use transactions for data integrity
   - If an insert fails, it rolls back to prevent partial data

### Database Operations

All database operations are in `src/utils/db-operations.js`:

- `insertScrapeRun()` - Create/update scrape run record
- `updateScrapeRunStatus()` - Update run status
- `insertSummaryTransactions()` - Bulk insert transaction data
- `insertSummaryBonus()` - Bulk insert bonus data
- `insertSummaryWinlose()` - Bulk insert winlose data
- `insertMembers()` - Bulk insert member data
- `insertBetlist()` - Bulk insert betlist data

### HTML Parsing Utilities

Located in `src/utils/html-parser.js`:

- `parseMemberLink()` - Extract username and member ID from HTML links
- `parseMemberCountLink()` - Extract member count from winlose links
- `parseGameName()` - Extract game name from betlist detail field
- `parseCountAmount()` - Parse "count / amount" format
- `stripHtmlTags()` - Remove HTML tags from strings
- `parseDecimal()` - Parse numbers with comma formatting
- `parseDateTime()` - Convert datetime strings to ISO format

## Usage

### Running Scrapers with Database

The scrapers now automatically save to the database:

```bash
# Run summary scraper (saves to summary tables)
npm run scrape:summary

# Run member scraper (saves to members table)
npm run scrape:member

# Run betlist scraper (saves to betlist table)
npm run scrape:betlist

# Run all scrapers
npm run scrape:all
```

### Checking Database Status

```bash
# Connect to database
psql -U postgres -d paldo888_scraper

# Check table row counts
SELECT 'scrape_runs' as table_name, COUNT(*) as row_count FROM scrape_runs
UNION ALL
SELECT 'summary_transaction', COUNT(*) FROM summary_transaction
UNION ALL
SELECT 'summary_bonus', COUNT(*) FROM summary_bonus
UNION ALL
SELECT 'summary_winlose', COUNT(*) FROM summary_winlose
UNION ALL
SELECT 'members', COUNT(*) FROM members
UNION ALL
SELECT 'betlist', COUNT(*) FROM betlist
ORDER BY table_name;

# View recent scrape runs
SELECT run_id, scrape_type, scrape_date, status, started_at
FROM scrape_runs
ORDER BY started_at DESC
LIMIT 10;

# View summary data for a specific run
SELECT * FROM summary_transaction WHERE scrape_run_id = 'your_run_id_here';
```

## Querying Examples

### Get Summary Data by Date

```sql
-- Get all transaction summaries for a specific date
SELECT * FROM summary_transaction
WHERE scrape_date = '2025-10-09'
ORDER BY transaction_type;

-- Get bonus summaries
SELECT * FROM summary_bonus
WHERE scrape_date = '2025-10-09'
ORDER BY amount DESC;

-- Get winlose by product
SELECT product, SUM(stake) as total_stake, SUM(winloss) as total_winloss
FROM summary_winlose
WHERE scrape_date = '2025-10-09'
GROUP BY product
ORDER BY total_stake DESC;
```

### Get Member Data

```sql
-- Find members with highest deposits
SELECT username, deposit_count, deposit_amount, currency
FROM members
WHERE scrape_date = '2025-10-09'
ORDER BY deposit_amount DESC
LIMIT 10;

-- Find members with losses
SELECT username, winloss, stake, product
FROM members
WHERE scrape_date = '2025-10-09' AND winloss < 0
ORDER BY winloss ASC
LIMIT 10;
```

### Get Betlist Data

```sql
-- Get all bets for a specific member
SELECT bet_datetime, game_name, stake, winloss, result
FROM betlist
WHERE member_username = 'specific_username'
ORDER BY bet_datetime DESC;

-- Get win/loss summary by game
SELECT game_name, COUNT(*) as bet_count,
       SUM(stake) as total_stake,
       SUM(winloss) as total_winloss
FROM betlist
WHERE scrape_date = '2025-10-09'
GROUP BY game_name
ORDER BY total_stake DESC;
```

## Troubleshooting

### Connection Errors

**Error: "password authentication failed"**

- Check your DB_PASSWORD in `.env`
- Verify user has correct privileges

**Error: "database does not exist"**

- Create the database: `CREATE DATABASE paldo888_scraper;`

**Error: "could not connect to server"**

- Ensure PostgreSQL is running
- Check DB_HOST and DB_PORT settings

### Migration Errors

**Error: "relation already exists"**

- Tables already exist. To recreate:

```sql
DROP TABLE IF EXISTS betlist CASCADE;
DROP TABLE IF EXISTS members CASCADE;
DROP TABLE IF EXISTS summary_winlose CASCADE;
DROP TABLE IF EXISTS summary_bonus CASCADE;
DROP TABLE IF EXISTS summary_transaction CASCADE;
DROP TABLE IF EXISTS scrape_runs CASCADE;
```

Then run migrations again.

### Data Insertion Errors

**Error: "foreign key constraint violation"**

- The scrape_run must exist before inserting data
- Check that `insertScrapeRun()` is called first

**Error: "invalid input syntax for type"**

- HTML parsing may have failed
- Check the raw data in JSON files
- Verify parsing functions in `html-parser.js`

## Backup and Restore

### Backup Database

```bash
# Backup entire database
pg_dump -U postgres paldo888_scraper > backup.sql

# Backup specific table
pg_dump -U postgres -t members paldo888_scraper > members_backup.sql
```

### Restore Database

```bash
# Restore from backup
psql -U postgres -d paldo888_scraper < backup.sql
```

## Performance Tips

1. **Indexes** - Already created on common query fields
2. **Connection Pooling** - Configured with max 10 connections
3. **Transactions** - Used for bulk inserts
4. **Batch Size** - Current implementation processes all rows at once

## Next Steps

- Set up regular database backups
- Monitor database size and performance
- Create views for common queries
- Set up database monitoring tools (pgAdmin, DBeaver)
- Consider partitioning for large datasets

## Support

For issues or questions:

1. Check the logs in `logs/` directory
2. Review error messages in console output
3. Check PostgreSQL logs
4. Verify environment variables in `.env`
