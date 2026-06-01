# Database Migrations

This directory contains PostgreSQL migration files for the Paldo888 Scraper database.

## Database Schema Overview

The database consists of 7 tables organized around three scraper types:

### Core Table

- **scrape_runs**: Tracks all scrape executions across all scraper types

### Summary Scraper Tables (3 tables)

- **summary_transaction**: Transaction summaries (deposits, withdrawals, etc.)
- **summary_bonus**: Bonus summaries by code
- **summary_winlose**: Win/Loss summaries by product

### Member Scraper Table

- **members**: Member data and statistics

### Betlist Scraper Table

- **betlist**: Individual bet transactions

## Migration Files

Migrations are numbered and should be run in order:

1. `001_create_scrape_runs.sql` - Core tracking table
2. `002_create_summary_transaction.sql` - Transaction summaries
3. `003_create_summary_bonus.sql` - Bonus summaries
4. `004_create_summary_winlose.sql` - Win/Loss summaries
5. `005_create_members.sql` - Member data
6. `006_create_betlist.sql` - Bet transactions

## Running Migrations

### Prerequisites

- PostgreSQL 12 or higher
- Database created and accessible
- User with CREATE TABLE privileges

### Method 1: Using the master script (Recommended)

```bash
# From the migrations directory
psql -U your_username -d your_database -f run_all_migrations.sql
```

### Method 2: Run individual migrations

```bash
# Run migrations one by one in order
psql -U your_username -d your_database -f 001_create_scrape_runs.sql
psql -U your_username -d your_database -f 002_create_summary_transaction.sql
psql -U your_username -d your_database -f 003_create_summary_bonus.sql
# ... and so on
```

### Method 3: Using Node.js migration runner (Coming soon)

```bash
npm run migrate
```

## Database Connection

You'll need to set up your database connection in the project. Expected environment variables:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=paldo888_scraper
DB_USER=your_username
DB_PASSWORD=your_password
```

## Key Features

### Foreign Key Constraints

All data tables reference `scrape_runs.run_id` with `ON DELETE CASCADE` to maintain referential integrity.

### Indexes

Strategic indexes are created for:

- Foreign keys (scrape_run_id)
- Date fields (scrape_date)
- Search fields (username, reference_number, etc.)
- Composite indexes for common query patterns

### Data Types

- **DECIMAL(15,5)**: Standard precision for monetary amounts
- **DECIMAL(15,10)**: High precision for percentages (pshare, margin)
- **TEXT**: For HTML content and URLs
- **VARCHAR**: For known-length strings with appropriate sizes

### HTML Data Parsing

Several fields contain HTML that needs parsing:

- **Members table**: username, member_id from HTML links
- **Betlist table**: member info, game name from HTML
- **Summary winlose**: member_count from HTML links

## Rollback Migrations

To drop all tables (careful!):

```sql
DROP TABLE IF EXISTS betlist CASCADE;
DROP TABLE IF EXISTS members CASCADE;
DROP TABLE IF EXISTS summary_winlose CASCADE;
DROP TABLE IF EXISTS summary_bonus CASCADE;
DROP TABLE IF EXISTS summary_transaction CASCADE;
DROP TABLE IF EXISTS scrape_runs CASCADE;
```

## Next Steps

After running migrations:

1. **Create database connection module** - Configure PostgreSQL client
2. **Create data insertion utilities** - Functions to insert scraped data
3. **Create HTML parsing utilities** - Extract data from HTML fields
4. **Update scrapers** - Integrate database saves into scraper workflows
5. **Create query utilities** - Helper functions for common queries

## Table Relationships

```
scrape_runs (1)
    ├── (many) summary_transaction
    ├── (many) summary_bonus
    ├── (many) summary_winlose
    ├── (many) members
    └── (many) betlist
```

Each scrape run can have multiple records in the data tables, all linked via `scrape_run_id`.
