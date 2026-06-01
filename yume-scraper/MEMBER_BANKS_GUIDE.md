# Member Banks Scraper

This scraper collects member bank account information from the Yume platform.

## Features

- ✅ Extends `BaseScraper` following SOLID principles
- ✅ Smart pagination with duplicate detection
- ✅ Stops scraping when existing records are found
- ✅ Upserts data to PostgreSQL (prevents duplicates)
- ✅ Saves JSON and HTML files organized by date
- ✅ Backblaze B2 cloud backup integration
- ✅ Scheduled execution every 15 minutes

## Data Schema

The scraper collects the following data for each bank account:

```sql
- bank_id (unique identifier)
- username
- account_no (with HTML)
- account_no_plain (extracted number)
- account_name
- bank (GCASH, PAYMAYA, etc.)
- bsb
- pay_id
- qr
- status (Active, Inactive)
- created_at
- updated_at
- scraped_at (scraper timestamp)
- raw_data (full JSON)
```

## Usage

### Manual Run

```bash
# Run once manually
npm run member-banks

# With custom interval tag
node member-banks.js --interval=manual
```

### Scheduled Run

The scraper is automatically scheduled to run every 15 minutes via the scheduler:

```bash
# Start scheduler (includes member-banks)
npm run scheduler

# Or with PM2 (recommended for production)
npm run pm2:start:prod
```

## Pagination Strategy

The scraper uses smart pagination to minimize API calls:

1. **Fetch last 2 saved records** from database
2. **Paginate through API** using `start` and `limit` parameters:
   - Page 1: `start=0, limit=100`
   - Page 2: `start=100, limit=100`
   - Page 3: `start=200, limit=100`
   - And so on...
3. **Stop when existing records found** - if any of the last 2 saved records appear in the current page, pagination stops
4. **Upsert unique data** - only new/updated records are saved

**Why this works:**
- New bank accounts appear at the top (highest ID)
- Pagination starts from newest records
- When we hit records we've already saved, we know there's nothing new beyond that point
- Significantly reduces API calls and processing time

## Output Files

Files are organized by date and interval:

```
output/YYYY/MM/DD/member-banks/15m/
├── json/
│   └── member-banks-YYYY-MM-DD-HH-MM.json
└── html/
    └── member-banks-YYYY-MM-DD-HH-MM.html
```

Example:
```
output/2025/12/27/member-banks/15m/
├── json/
│   ├── member-banks-2025-12-27-09-00.json
│   ├── member-banks-2025-12-27-09-15.json
│   └── member-banks-2025-12-27-09-30.json
└── html/
    ├── member-banks-2025-12-27-09-00.html
    ├── member-banks-2025-12-27-09-15.html
    └── member-banks-2025-12-27-09-30.html
```

## Database Setup

### 1. Apply Schema

```bash
# If you already have the database
psql -U postgres -d yume_scraper -f schema.sql

# This adds the member_banks table, indexes, and views
```

### 2. Verify Tables

```bash
psql -U postgres -d yume_scraper
```

```sql
-- Check table exists
\dt member_banks

-- View structure
\d member_banks

-- Check indexes
\di member_banks*
```

## Database Queries

### Get Latest Records

```sql
SELECT * FROM latest_member_banks
ORDER BY bank_id DESC
LIMIT 20;
```

### Find Specific User's Accounts

```sql
SELECT 
    username,
    account_no_plain,
    account_name,
    bank,
    status,
    created_at
FROM member_banks
WHERE username = 'jajing'
ORDER BY created_at DESC;
```

### Count by Bank Type

```sql
SELECT 
    bank,
    COUNT(*) as total_accounts,
    COUNT(CASE WHEN status = 'Active' THEN 1 END) as active_accounts
FROM member_banks
GROUP BY bank
ORDER BY total_accounts DESC;
```

### Recent Bank Registrations

```sql
SELECT 
    username,
    account_name,
    bank,
    created_at
FROM member_banks
WHERE created_at >= CURRENT_DATE
ORDER BY created_at DESC;
```

### Detect Duplicates (Multiple Accounts per User)

```sql
SELECT 
    username,
    COUNT(*) as account_count,
    STRING_AGG(bank, ', ') as banks
FROM member_banks
GROUP BY username
HAVING COUNT(*) > 1
ORDER BY account_count DESC;
```

## API Details

**Endpoint:** `POST https://yume.nigaxo.com/member/banks`

**Payload:**
```javascript
{
  username: "",
  account_no: "",
  account_name: "",
  status: "",
  banned: "",
  limit: 100,
  start: 0,  // Pagination offset
  sort: "",
  order: "",
  _token: "csrf_token"
}
```

**Response:**
```javascript
{
  "total": 7495,  // Total records available
  "rows": [
    {
      "id": 7507,
      "username": "jajing",
      "account_no": "<a href=\"#\" onclick=\"...\">09159239862</a>",
      "account_name": "Elerica Mallari",
      "bank": "GCASH",
      "bsb": "",
      "pay_id": "",
      "qr": "",
      "status": "Active",
      "created_at": "2025-12-27 10:10:27",
      "updated_at": "2025-12-27 10:10:27",
      "options": "-"
    },
    // ... more records
  ]
}
```

## Troubleshooting

### Scraper Not Finding Existing Records

Check if database has records:

```sql
SELECT COUNT(*) FROM member_banks;
SELECT * FROM member_banks ORDER BY bank_id DESC LIMIT 5;
```

### Pagination Not Stopping

Enable detailed logging:

```bash
# Check logs
tail -f member-banks-scraper.log
```

Look for:
```
🔍 Last saved records: 2 records
   Most recent: ID 7507 - jajing
📄 Fetching page 1 (start=0, limit=100)...
🎯 Found 2 existing records on page 1
```

### Database Duplicates

Should not happen due to `UNIQUE` constraint on `bank_id`, but if it does:

```sql
-- Find duplicates
SELECT bank_id, COUNT(*) 
FROM member_banks 
GROUP BY bank_id 
HAVING COUNT(*) > 1;

-- Keep only latest
DELETE FROM member_banks a
USING member_banks b
WHERE a.bank_id = b.bank_id 
  AND a.scraped_at < b.scraped_at;
```

## Performance

- **Average execution time:** 3-10 seconds (depends on new records)
- **API calls:** 1-5 pages (100 records each)
- **Database operations:** Upserts only (efficient)
- **File size:** ~500KB-2MB per JSON file

## Integration with Scheduler

The member-banks scraper is already configured in `scheduler.js`:

```javascript
scheduler.registerScraper({
  name: "member-banks",
  script: "member-banks.js",
  schedule: "*/15 * * * *",  // Every 15 minutes
  priority: 0,  // NORMAL priority
  description: "Every 15 minutes",
});
```

**Execution order with other scrapers:**
1. Summary scraper: Every 1 minute (HIGH priority)
2. Agent winloss: Every 5 minutes (NORMAL priority)
3. Member banks: Every 15 minutes (NORMAL priority)

## Logs

Check execution logs:

```bash
# Real-time monitoring
tail -f member-banks-scraper.log

# Last 50 lines
Get-Content member-banks-scraper.log -Tail 50

# Search for errors
Select-String -Path member-banks-scraper.log -Pattern "error|failed" -CaseSensitive:$false
```

## Next Steps

1. **Apply database schema:**
   ```bash
   psql -U postgres -d yume_scraper -f schema.sql
   ```

2. **Test manual run:**
   ```bash
   npm run member-banks
   ```

3. **Verify database:**
   ```sql
   SELECT COUNT(*) FROM member_banks;
   SELECT * FROM latest_member_banks LIMIT 10;
   ```

4. **Start scheduler:**
   ```bash
   npm run pm2:start:prod
   ```

5. **Monitor execution:**
   ```bash
   pm2 logs yume-scraper-scheduler
   ```
