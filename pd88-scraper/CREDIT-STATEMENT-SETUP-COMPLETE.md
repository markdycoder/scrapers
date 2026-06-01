# Credit Statement Scraper - Final Setup Guide

## ✅ Issue Resolved: Database Constraint

### Problem

The scraper was failing with error:

```
new row for relation "scrape_runs" violates check constraint "scrape_runs_scrape_type_check"
```

### Root Cause

The `scrape_runs` table had a CHECK constraint that only allowed these scrape types:

- 'summary'
- 'member'
- 'betlist'

The new 'credit-statement' type was not in the allowed list.

### Solution

Created **Migration 010** to add 'credit-statement' to the allowed scrape types.

## 📁 All Files Created/Modified

### New Files Created (5)

1. ✅ `src/scrapers/credit-statement-scraper.js` - Main scraper
2. ✅ `migrations/009_create_credit_statements.sql` - Table creation
3. ✅ `migrations/010_add_credit_statement_to_scrape_type.sql` - **Constraint fix**
4. ✅ `CREDIT-STATEMENT-IMPLEMENTATION.md` - Initial documentation
5. ✅ `CREDIT-STATEMENT-DATA-STRUCTURE.md` - Data structure documentation

### Files Modified (10)

1. ✅ `src/config/index.js` - Added endpoint configuration
2. ✅ `src/index.js` - Integrated scraper
3. ✅ `src/utils/db-operations.js` - Added insertCreditStatements()
4. ✅ `src/utils/html-parser.js` - Enhanced for onclick URLs and date parsing
5. ✅ `package.json` - Added npm script
6. ✅ `run-migrations.js` - Added migrations 009 and 010
7. ✅ `migrations/run_all_migrations.sql` - Added migrations 009 and 010
8. ✅ `scheduler.js` - Added to batch runs
9. ✅ `.github/copilot-instructions.md` - Updated AI instructions
10. ✅ `run-credit-statement-scraper.bat` - Windows batch file

## 🗄️ Database Setup Complete

### Tables Created

- ✅ `credit_statements` - 21 columns with proper indexes

### Constraints Updated

- ✅ `scrape_runs_scrape_type_check` now includes 'credit-statement'

### Current Allowed Scrape Types

```sql
CHECK (scrape_type IN ('summary', 'member', 'betlist', 'credit-statement'))
```

## 🚀 How to Use

### 1. Verify Migrations (All Applied)

```bash
# Check tables
node -e "const {pool} = require('./src/config/database'); pool.query('SELECT table_name FROM information_schema.tables WHERE table_schema = \'public\' ORDER BY table_name').then(r => { console.log('Tables:'); r.rows.forEach(t => console.log('  -', t.table_name)); pool.end(); });"

# Should show:
#   - betlist
#   - credit_statements    ← NEW
#   - members
#   - scrape_runs
#   - summary_bonus
#   - summary_transaction
#   - summary_winlose
```

### 2. Run Individual Scraper

```bash
npm run scrape:credit-statement
```

Expected output:

```
✅ Logged in successfully!
📊 Fetching credit statement data...
     ✅ Success: 3 records
💾 Saving data to database...
   ✅ Saved 3 credit statement records
🎉 All tasks completed successfully!
```

### 3. Run All Scrapers

```bash
npm run scrape:all
```

Now runs 5 scrapers:

1. Summary
2. Member
3. Betlist
4. **Credit Statement** ← NEW
5. Other

### 4. Run Scheduler

```bash
node scheduler.js
```

Runs all scrapers every 5 minutes (including credit-statement).

## 🧪 Testing Commands

### Test Database Connection

```bash
npm run db:test
```

### Test Credit Statement Table

```bash
node -e "const {pool} = require('./src/config/database'); pool.query('SELECT COUNT(*) FROM credit_statements').then(r => { console.log('Credit statement records:', r.rows[0].count); pool.end(); });"
```

### View Recent Records

```bash
node -e "const {pool} = require('./src/config/database'); pool.query('SELECT member_username, credit, debit, balance, remark FROM credit_statements ORDER BY created_at DESC LIMIT 5').then(r => { console.log('Recent credit statements:'); console.table(r.rows); pool.end(); });"
```

## 📊 Database Schema

### credit_statements Table Structure

```sql
CREATE TABLE credit_statements (
    id SERIAL PRIMARY KEY,
    scrape_run_id VARCHAR(50) NOT NULL,
    scrape_date DATE NOT NULL,

    -- Transaction details
    transaction_date TIMESTAMP,
    transaction_type VARCHAR(100),
    agent VARCHAR(100),

    -- Member information (parsed from HTML)
    member_username VARCHAR(100),
    member_id INTEGER,
    member_url TEXT,
    account_html TEXT,

    -- Amounts (5 decimal precision to match API)
    credit DECIMAL(15, 5),
    debit DECIMAL(15, 5),
    balance DECIMAL(15, 5),

    -- Additional info
    remark TEXT,
    ledger_type VARCHAR(200),
    bank_account VARCHAR(100),
    operated_by VARCHAR(100),
    is_rollback BOOLEAN DEFAULT FALSE,
    is_rollback_html TEXT,

    -- Audit fields
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- Foreign key
    CONSTRAINT fk_credit_statement_scrape_run
        FOREIGN KEY (scrape_run_id)
        REFERENCES scrape_runs(run_id)
        ON DELETE CASCADE
);
```

### Key Indexes

- scrape_run_id
- scrape_date
- member_username
- member_id
- transaction_date
- ledger_type
- Composite: (scrape_date, transaction_type)
- Composite: (scrape_date, member_username)

## 🔍 Query Examples

### Get All Transactions for Today

```sql
SELECT
  transaction_date,
  member_username,
  credit,
  debit,
  balance,
  remark,
  ledger_type
FROM credit_statements
WHERE scrape_date = CURRENT_DATE
ORDER BY transaction_date DESC;
```

### Get Transactions by Member

```sql
SELECT
  transaction_date,
  credit,
  debit,
  balance,
  remark
FROM credit_statements
WHERE member_username = 'HHHtest'
  AND scrape_date = CURRENT_DATE
ORDER BY transaction_date DESC;
```

### Get Summary by Ledger Type

```sql
SELECT
  ledger_type,
  COUNT(*) as transaction_count,
  SUM(credit) as total_credit,
  SUM(ABS(debit)) as total_debit
FROM credit_statements
WHERE scrape_date = CURRENT_DATE
GROUP BY ledger_type
ORDER BY transaction_count DESC;
```

### Get Rollback-able Transactions

```sql
SELECT
  transaction_date,
  member_username,
  credit,
  debit,
  remark
FROM credit_statements
WHERE is_rollback = true
  AND scrape_date = CURRENT_DATE
ORDER BY transaction_date DESC;
```

## ✅ Complete Migration History

| #   | Migration                           | Status     | Purpose                    |
| --- | ----------------------------------- | ---------- | -------------------------- |
| 001 | create_scrape_runs                  | ✅ Exists  | Core tracking table        |
| 002 | create_summary_transaction          | ✅ Exists  | Transaction summaries      |
| 003 | create_summary_bonus                | ✅ Exists  | Bonus summaries            |
| 004 | create_summary_winlose              | ✅ Exists  | Win/Loss summaries         |
| 005 | create_members                      | ✅ Exists  | Member data                |
| 006 | create_betlist                      | ✅ Exists  | Bet transactions           |
| 007 | add_scrape_5m_number                | ✅ Exists  | 5-minute interval tracking |
| 008 | remove_scrape_5m_from_children      | ✅ Exists  | Normalize 5m number        |
| 009 | create_credit_statements            | ✅ **NEW** | Credit statement table     |
| 010 | add_credit_statement_to_scrape_type | ✅ **NEW** | Fix scrape_type constraint |

## 🎯 What's Working

✅ Database table created with all fields  
✅ Constraint updated to allow 'credit-statement' type  
✅ HTML parser handles onclick format  
✅ Date parser handles "2025/10/09 17:46:11" format  
✅ Member extraction from complex HTML  
✅ 5-decimal precision for amounts  
✅ Rollback detection from HTML  
✅ Integration with scheduler  
✅ npm script command  
✅ B2 cloud backup support  
✅ Production logging

## 🚨 Important Notes

1. **Migration Order**: Migrations must be run in sequence (001-010)
2. **Existing Tables**: Migrations 001-008 will fail if tables exist (this is normal)
3. **New Migrations**: Only 009 and 010 need to be applied for credit-statement
4. **Constraint**: Migration 010 is CRITICAL - scraper won't work without it
5. **Data Format**: API returns 5-decimal amounts (e.g., "100.00000")
6. **HTML Parsing**: Account field contains onclick with escaped quotes
7. **Date Format**: API uses "YYYY/MM/DD HH:MM:SS" format

## 📝 Troubleshooting

### Scraper Fails with "violates check constraint"

**Solution**: Run migration 010

```bash
node -e "const {pool} = require('./src/config/database'); const fs = require('fs'); const sql = fs.readFileSync('./migrations/010_add_credit_statement_to_scrape_type.sql', 'utf8'); pool.query(sql).then(() => { console.log('✅ Fixed'); pool.end(); });"
```

### No data saved to database

**Check**:

1. Database connection: `npm run db:test`
2. Table exists: Check output above
3. Scraper logs for warnings

### HTML parsing errors

The parser handles multiple formats:

- Standard: `<a href="/detail?mid=10">user</a>`
- Onclick: `<a href="#" onclick="...'/detail/45'...">user</a>`

## 🎉 Ready for Production!

The credit statement scraper is fully integrated and ready to use:

- ✅ All database migrations applied
- ✅ Constraint fixed for new scrape type
- ✅ HTML parsing handles complex onclick format
- ✅ Date parsing handles "/" format
- ✅ Integration with existing system complete
- ✅ Scheduler includes new scraper
- ✅ Documentation complete

**Start scraping**: `npm run scrape:credit-statement`  
**Run scheduler**: `node scheduler.js`  
**Check database**: See query examples above
