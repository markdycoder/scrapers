# PostgreSQL Database Integration

This guide explains how to set up and use PostgreSQL database integration for the Yume Agent Winloss Scraper.

## Features

- 📊 Stores all agent winloss data in PostgreSQL
- 📈 Separate summary/totals table for aggregated data
- 🔍 Indexed for fast queries
- 🔄 Automatic de-duplication (unique constraint on agent + date + scrape time)
- 📝 Complete audit trail with timestamps
- 💾 Raw JSON stored for reference
- 🎯 Pre-built views for common queries

## Prerequisites

### Install PostgreSQL

**Windows:**

```powershell
# Download from https://www.postgresql.org/download/windows/
# Or use Chocolatey
choco install postgresql
```

**Mac:**

```bash
brew install postgresql
brew services start postgresql
```

**Linux (Ubuntu/Debian):**

```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql
```

### Install Node.js pg Driver

```bash
npm install
```

## Database Setup

### 1. Create Database

```bash
# Connect to PostgreSQL as superuser
psql -U postgres

# Create database
CREATE DATABASE yume_scraper;

# Exit psql
\q
```

### 2. Run Schema

```bash
# Apply schema (creates tables, indexes, views)
psql -U postgres -d yume_scraper -f schema.sql
```

Or run manually:

```bash
psql -U postgres -d yume_scraper
\i schema.sql
```

### 3. Configure Environment Variables

Edit `.env` file:

```env
# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=yume_scraper
DB_USER=postgres
DB_PASSWORD=your_password
```

## Schema Overview

### Main Tables

#### `agent_winloss` Table

Stores individual agent records with all metrics:

- Agent identification (agent_id, account, account_name)
- Date range (date_from, date_to)
- Financial metrics (deposit, withdrawal, stake, winloss, netpnl, etc.)
- Metadata (scraped_at, updated_at)
- Raw JSON data

**Primary Key:** `id` (auto-increment)  
**Unique Constraint:** `(agent_id, date_from, date_to, scraped_at)`

#### `agent_winloss_summary` Table

Stores aggregated totals/summary data:

- Total agents count
- Sum of all financial metrics
- Date range
- Metadata

**Primary Key:** `id` (auto-increment)  
**Unique Constraint:** `(date_from, date_to, scraped_at)`

### Views

#### `latest_agent_winloss`

Returns the most recent scrape for each agent per date range:

```sql
SELECT * FROM latest_agent_winloss
WHERE date_from = '2025-12-21';
```

#### `daily_agent_performance`

Simplified view of key metrics ordered by date and netpnl:

```sql
SELECT * FROM daily_agent_performance
WHERE date_from >= '2025-12-01'
ORDER BY netpnl DESC;
```

## Usage

### Automatic Integration

The scraper automatically saves to database if configured:

```bash
# Run scraper (saves to files AND database)
npm start

# Run with scheduler (saves to database on each run)
npm run pm2:start
```

**Log output:**

```
💾 JSON saved: output/2025/12/21/agent-winloss/manual/2025-12-21-14-30.json
🌐 HTML saved: output/2025/12/21/agent-winloss/manual/2025-12-21-14-30.html
💾 Database: 3 records saved (+ summary)
```

### Query Examples

#### Get Latest Data for All Agents

```sql
SELECT
    agent_id,
    account_name,
    date_from,
    active,
    deposit,
    withdrawal,
    netpnl,
    scraped_at
FROM latest_agent_winloss
WHERE date_from = CURRENT_DATE
ORDER BY netpnl DESC;
```

#### Agent Performance Over Time

```sql
SELECT
    date_from,
    SUM(deposit) as total_deposit,
    SUM(withdrawal) as total_withdrawal,
    SUM(netpnl) as total_netpnl
FROM agent_winloss
WHERE agent_id = 3
    AND date_from >= '2025-12-01'
GROUP BY date_from
ORDER BY date_from;
```

#### Top Performing Agents (Last 7 Days)

```sql
SELECT
    account_name,
    COUNT(*) as days_active,
    SUM(deposit) as total_deposit,
    SUM(netpnl) as total_netpnl,
    AVG(netpnl) as avg_daily_netpnl
FROM agent_winloss
WHERE date_from >= CURRENT_DATE - INTERVAL '7 days'
GROUP BY agent_id, account_name
HAVING COUNT(*) >= 3
ORDER BY total_netpnl DESC
LIMIT 10;
```

#### Daily Summary Trends

```sql
SELECT
    date_from,
    total_agents,
    register,
    active,
    deposit,
    withdrawal,
    netpnl
FROM agent_winloss_summary
ORDER BY date_from DESC
LIMIT 30;
```

#### Find Duplicate Scrapes

```sql
SELECT
    agent_id,
    date_from,
    COUNT(*) as scrape_count
FROM agent_winloss
WHERE date_from = CURRENT_DATE
GROUP BY agent_id, date_from
HAVING COUNT(*) > 1;
```

## Advanced Usage

### Using Database Module Programmatically

```javascript
import {
  initDatabase,
  saveAgentWinloss,
  getLatestAgentWinloss,
} from "./database.js";

// Initialize connection
const pool = initDatabase();

// Save data
const result = await saveAgentWinloss(apiData, "2025-12-21", "2025-12-21");
console.log(`Saved ${result.saved} records`);

// Query data
const records = await getLatestAgentWinloss("2025-12-01", "2025-12-21");
console.log(`Found ${records.length} agent records`);
```

### Data Types

The schema uses `NUMERIC(15, 5)` for financial data to ensure precision:

- Total digits: 15
- Decimal places: 5
- Max value: 9,999,999,999.99999

This handles large amounts with 5 decimal places (matching API precision).

## Maintenance

### Backup Database

```bash
# Full backup
pg_dump -U postgres yume_scraper > backup_$(date +%Y%m%d).sql

# Schema only
pg_dump -U postgres -s yume_scraper > schema_backup.sql

# Data only
pg_dump -U postgres -a yume_scraper > data_backup.sql
```

### Restore Database

```bash
psql -U postgres -d yume_scraper < backup_20251221.sql
```

### Clean Old Data

```sql
-- Delete records older than 90 days
DELETE FROM agent_winloss
WHERE scraped_at < CURRENT_DATE - INTERVAL '90 days';

DELETE FROM agent_winloss_summary
WHERE scraped_at < CURRENT_DATE - INTERVAL '90 days';

-- Vacuum to reclaim space
VACUUM ANALYZE agent_winloss;
VACUUM ANALYZE agent_winloss_summary;
```

### View Database Size

```sql
SELECT
    pg_size_pretty(pg_database_size('yume_scraper')) as db_size;

SELECT
    pg_size_pretty(pg_total_relation_size('agent_winloss')) as table_size;
```

## Troubleshooting

### Connection Failed

```bash
# Check PostgreSQL is running
# Windows
sc query postgresql-x64-14

# Linux/Mac
sudo systemctl status postgresql
# or
brew services list
```

### Permission Denied

```sql
-- Grant permissions
GRANT ALL PRIVILEGES ON DATABASE yume_scraper TO your_username;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO your_username;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO your_username;
```

### Unique Constraint Violation

This happens if you run the same scrape multiple times at the exact same second. Wait a second and retry, or the system will update the existing record.

### Database Save Fails But Scraper Continues

This is intentional - if database save fails, the scraper still completes successfully and saves JSON/HTML files. Check logs for specific error message:

```bash
tail -f scraper.log | grep Database
```

## Performance Tips

1. **Regular VACUUM**: Run `VACUUM ANALYZE` weekly
2. **Index Usage**: Queries on `agent_id`, `date_from`, `account_name` are indexed
3. **Partitioning** (for large datasets): Consider partitioning by date_from
4. **Connection Pooling**: Already configured (max 10 connections)

## Remote Database (Production)

For production, use managed PostgreSQL:

### AWS RDS

```env
DB_HOST=your-rds-instance.xxx.us-east-1.rds.amazonaws.com
DB_PORT=5432
DB_NAME=yume_scraper
DB_USER=admin
DB_PASSWORD=your_secure_password
```

### DigitalOcean Managed Database

```env
DB_HOST=your-db-do-user-xxx.db.ondigitalocean.com
DB_PORT=25060
DB_NAME=yume_scraper
DB_USER=doadmin
DB_PASSWORD=your_secure_password
```

Enable SSL connection:

```javascript
// In database.js, add ssl option
ssl: {
  rejectUnauthorized: true,
  ca: fs.readFileSync('./ca-certificate.crt').toString(),
}
```
