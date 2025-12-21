# Quick Start - Database Integration

This guide shows you how to quickly set up PostgreSQL database integration.

## 1. Install PostgreSQL

### Windows

```powershell
# Download installer from https://www.postgresql.org/download/windows/
# Or use Chocolatey
choco install postgresql
```

### Mac

```bash
brew install postgresql@14
brew services start postgresql@14
```

### Linux (Ubuntu/Debian)

```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql
```

## 2. Create Database

```bash
# Connect as postgres user
sudo -u postgres psql

# Or on Windows
psql -U postgres
```

In psql prompt:

```sql
-- Create database
CREATE DATABASE yume_scraper;

-- Connect to it
\c yume_scraper

-- Verify
\l
```

## 3. Apply Schema

Exit psql (type `\q`) and run:

```bash
# Apply schema
psql -U postgres -d yume_scraper -f schema.sql

# Verify tables created
psql -U postgres -d yume_scraper -c "\dt"
```

You should see:

```
                List of relations
 Schema |         Name          | Type  |  Owner
--------+-----------------------+-------+----------
 public | agent_winloss         | table | postgres
 public | agent_winloss_summary | table | postgres
```

## 4. Install Dependencies

```bash
npm install
```

This installs the `pg` PostgreSQL driver.

## 5. Configure Environment

Edit `.env` file:

```env
# Add these lines
DB_HOST=localhost
DB_PORT=5432
DB_NAME=yume_scraper
DB_USER=postgres
DB_PASSWORD=your_password
```

## 6. Test Connection

Run a test scrape:

```bash
npm start
```

Look for database confirmation in the output:

```
✅ Database connection pool initialized
💾 JSON saved: output/2025/12/21/agent-winloss/manual/2025-12-21-14-30.json
🌐 HTML saved: output/2025/12/21/agent-winloss/manual/2025-12-21-14-30.html
💾 Database: 3 records saved (+ summary)
⏱️  Total execution time: 12.34 seconds
```

## 7. Query Your Data

```bash
psql -U postgres -d yume_scraper
```

```sql
-- View all agents from today
SELECT agent_id, account_name, deposit, withdrawal, netpnl
FROM latest_agent_winloss
WHERE date_from = CURRENT_DATE;

-- View summary data
SELECT * FROM agent_winloss_summary
ORDER BY scraped_at DESC
LIMIT 5;

-- Count total records
SELECT COUNT(*) FROM agent_winloss;
```

## Troubleshooting

### Connection Refused

```bash
# Check if PostgreSQL is running
# Windows
sc query postgresql-x64-14

# Mac
brew services list

# Linux
sudo systemctl status postgresql
```

### Authentication Failed

Check your password in `.env` matches your PostgreSQL user password.

Reset if needed:

```bash
# Connect as superuser
sudo -u postgres psql

# Change password
ALTER USER postgres PASSWORD 'new_password';
```

### Permission Denied

```sql
-- Grant permissions
GRANT ALL PRIVILEGES ON DATABASE yume_scraper TO postgres;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO postgres;
```

## Next Steps

- Read [DATABASE_GUIDE.md](DATABASE_GUIDE.md) for advanced queries
- Set up automatic backups
- Configure scheduled scraping with PM2
- View data with database GUI tools (pgAdmin, DBeaver)

## Optional: GUI Tools

### pgAdmin (Official PostgreSQL GUI)

- Download: https://www.pgadmin.org/download/
- Connect with same credentials as .env

### DBeaver (Universal Database Tool)

- Download: https://dbeaver.io/download/
- Supports PostgreSQL and many other databases

### TablePlus (Mac/Windows)

- Download: https://tableplus.com/
- Clean interface, great for quick queries
