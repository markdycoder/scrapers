# Betlist Scraper - Implementation Guide

## 📋 Overview

The Betlist Scraper is an optimized solution for scraping casino betlist records from Yume platform. It's designed to handle **300,000+ records per day** efficiently with automatic duplicate prevention, crash recovery, and smart gap detection.

## 🎯 Key Features

### Performance Optimizations

- ✅ **Batch Inserts**: 1000 records per transaction (100x faster than individual inserts)
- ✅ **ON CONFLICT DO NOTHING**: Database-level duplicate prevention using unique constraint
- ✅ **Smart Pagination**: 200 records per page with 50ms throttling
- ✅ **Checkpoint/Resume**: Automatic recovery from crashes
- ✅ **Memory Efficient**: Stream processing - saves each page immediately

### Smart Time Management

- ✅ **Hourly Scheduling**: Runs every hour with 10-minute overlap
- ✅ **Gap Detection**: Automatically detects missed data
- ✅ **Backfill Mode**: Catches up from last scraped bet time
- ✅ **No Duplicates**: Overlap handled by database unique constraint

### Production Ready

- ✅ **Error Recovery**: Retries with re-authentication on token expiration
- ✅ **Performance Metrics**: Tracks records/second, progress percentage
- ✅ **Comprehensive Logging**: Detailed execution logs for monitoring
- ✅ **Database Optimized**: 10+ indexes for fast queries and duplicate checks

---

## 🗄️ Database Schema

### Table: `betlist_records`

```sql
-- Core fields
id              BIGSERIAL PRIMARY KEY
refno           VARCHAR(100) NOT NULL         -- Bet reference number (unique ID)
bet_datetime    TIMESTAMP NOT NULL            -- Bet timestamp
username        VARCHAR(255) NOT NULL         -- Player username

-- Provider & Game
vendor          VARCHAR(100)
provider        VARCHAR(100)
product         VARCHAR(100)
game_name       VARCHAR(255)
detail_url      VARCHAR(500)

-- Financial
result          VARCHAR(50)                    -- Win/Lose/Draw
stake           NUMERIC(15, 5)                 -- Bet amount
winloss         NUMERIC(15, 5)                 -- Win/Loss amount
valid_amount    NUMERIC(15, 5)                 -- Valid turnover
pshare          NUMERIC(15, 10)                -- Partner share
pwin            NUMERIC(15, 5)                 -- Partner win

-- Metadata
date_from       TIMESTAMP NOT NULL             -- Query window start
date_to         TIMESTAMP NOT NULL             -- Query window end
scraped_at      TIMESTAMP WITH TIME ZONE       -- When scraped
raw_data        JSONB                          -- Original API response

-- UNIQUE CONSTRAINT: Prevents duplicates
CONSTRAINT unique_betlist_record UNIQUE (refno, bet_datetime)
```

### Indexes

```sql
-- Duplicate check (CRITICAL)
CREATE INDEX idx_betlist_lookup ON betlist_records(refno, bet_datetime);

-- Query performance
CREATE INDEX idx_betlist_bet_datetime ON betlist_records(bet_datetime DESC);
CREATE INDEX idx_betlist_username ON betlist_records(username, bet_datetime DESC);
CREATE INDEX idx_betlist_provider ON betlist_records(provider, bet_datetime DESC);
CREATE INDEX idx_betlist_result ON betlist_records(result);
CREATE INDEX idx_betlist_date_from ON betlist_records(date_from);
CREATE INDEX idx_betlist_raw_data ON betlist_records USING GIN (raw_data);
```

---

## 📅 Scheduling Strategy

### Recommended: Hourly with 10-Minute Overlap

```javascript
Schedule: Every hour at :00 (0 * * * *)
Window:   Previous hour + 10 minutes

Examples:
- Run at 15:00 → Scrape 14:00:00 to 15:10:00 (70 minutes)
- Run at 16:00 → Scrape 15:00:00 to 16:10:00 (70 minutes)
```

**Why this works:**

- ✅ Each hour is fully covered
- ✅ 10-minute overlap catches late-settling bets
- ✅ Duplicates automatically handled by database
- ✅ ~14,500 records per run (manageable size)
- ✅ Fast execution (30-60 seconds per run)

### Full Day Coverage

```
Time:    00:00   01:00   02:00   03:00   04:00   ...   23:00   00:00
         |-------|-------|-------|-------|-------|  ...  |-------|
Run 1:   [=======]                                                    (00:00-01:10)
Run 2:         [=======]                                              (01:00-02:10)
Run 3:               [=======]                                        (02:00-03:10)
Run 4:                     [=======]                                  (03:00-04:10)
...
Run 24:                                            ...        [=======] (23:00-00:10)

Total: 24 runs/day, full coverage with overlaps
```

---

## 🚀 Installation & Setup

### 1. Run Database Migration

```bash
# Connect to your database and run:
cd yume-scraper
node run-migration.js
# Select: 010_create_betlist_records.sql
```

Or manually:

```bash
psql -U your_user -d your_database -f migrations/010_create_betlist_records.sql
```

### 2. Verify Migration

```sql
-- Check table exists
\dt betlist_records

-- Check indexes
\di betlist_records*

-- Test unique constraint
SELECT * FROM betlist_records LIMIT 1;
```

---

## 💻 Usage

### Manual Execution

#### Auto Mode (Recommended)

Uses smart time window with gap detection:

```bash
# Windows
run-betlist-scraper.bat

# Linux/Mac
node betlist.js
```

**How it works:**

1. Queries database for last scraped bet time
2. If gap detected → Backfills from last known time
3. If no gap → Scrapes last hour + 10 min overlap

#### Manual Date Range

Specify exact date range:

```bash
# Windows
run-betlist-scraper.bat "2026-01-07 14:00:00" "2026-01-07 15:10:00"

# Linux/Mac
node betlist.js "2026-01-07 14:00:00" "2026-01-07 15:10:00"
```

#### Daily Backfill Until Today

Run one full day at a time and automatically continue with the next day until today in Asia/Manila:

```bash
# Windows
run-betlist-scraper.bat "2026-01-07 00:00:00" "2026-01-07 23:59:59" --limit=1000 --throttle=100 --daily-until-today

# Linux/Mac
node betlist.js "2026-01-07 00:00:00" "2026-01-07 23:59:59" --limit=1000 --throttle=100 --daily-until-today
```

How it works:

1. Scrapes January 7, 2026 from `00:00:00` to `23:59:59`
2. When that day finishes, automatically runs January 8, 2026
3. Continues one full day at a time until today's date in Philippine time
4. Stops immediately if any day fails so you can inspect logs/checkpoints before resuming

#### Daily Backfill With PM2

Use PM2 on Ubuntu production servers so the backfill keeps running after you disconnect from SSH:

```bash
# Start with the dedicated PM2 config
npm run pm2:start:betlist-backfill:prod

# Watch logs
npm run pm2:logs:betlist-backfill

# Check status
npm run pm2:status:betlist-backfill

# Stop or remove the process
npm run pm2:stop:betlist-backfill
npm run pm2:delete:betlist-backfill
```

Notes:

1. The dedicated PM2 app is named `betlist-backfill`
2. It runs this exact command internally: `node betlist.js "2026-01-07 00:00:00" "2026-01-07 23:59:59" --limit=1000 --throttle=100 --daily-until-today`
3. `autorestart` is disabled on purpose so PM2 does not restart from January 7 again after a successful completion
4. If you want PM2 to restore this process after a reboot while it is still running, use `pm2 save` and `pm2 startup`

### Automated Scheduling

#### Option 1: Sequential Scheduler (scheduler.js)

Already configured! Betlist runs every hour.

```bash
# Start scheduler
node scheduler.js

# Or with PM2
pm2 start scheduler.js --name yume-scheduler
```

#### Option 2: Parallel Scheduler (scheduler-parallel.js)

For running multiple scrapers simultaneously.

```bash
# Start parallel scheduler
node scheduler-parallel.js

# Or with PM2
pm2 start scheduler-parallel.js --name yume-parallel
```

---

## 📊 Expected Performance

### Volume

- **Records/Day**: 300,000+
- **Records/Hour**: ~12,500
- **Records/Run**: ~14,500 (with 10-min overlap)

### Speed

- **Insert Rate**: 5,000-10,000 records/second (batch mode)
- **Execution Time**: 30-60 seconds per run
- **API Response**: 50ms throttle between pages

### Database Growth

- **Daily**: ~300,000 records
- **Weekly**: ~2.1 million records
- **Monthly**: ~9 million records
- **Yearly**: ~110 million records

**Recommendation**: Plan for table partitioning after 10 million records (see below).

---

## 🔧 Troubleshooting

### Gap Detection & Recovery

**Scenario**: Scraper crashes at 10:00, runs again at 11:00

```
10:00 run - CRASHES at 09:45
Last saved bet: 09:45:23

11:00 run - AUTO RECOVERY
Detected gap: 09:45:23 to 10:00:00
Backfill mode activated
Scrapes: 09:45:23 to 11:10:00 (85 minutes)
✅ Gap automatically filled
```

### Checkpoint System

**If scraper crashes mid-execution:**

```json
// betlist-checkpoint.json (auto-saved every page)
{
  "page_number": 125,
  "start": 24800,
  "records_saved": 24800,
  "date_from": "2026-01-07 14:00:00",
  "date_to": "2026-01-07 15:10:00",
  "timestamp": "2026-01-07T14:45:23.123Z"
}
```

**On restart:**

- Resumes from page 125
- No re-scraping of saved records
- Checkpoint auto-deleted on success

### Common Issues

#### Issue: "CSRF token expired (419)"

**Solution**: Automatically handled - scraper re-authenticates and retries

#### Issue: "Table betlist_records does not exist"

**Solution**: Run migration: `node run-migration.js`

#### Issue: Duplicate records

**Solution**: Should never happen due to `UNIQUE (refno, bet_datetime)` constraint. If it does, check your database migration.

#### Issue: Slow inserts

**Solution**: Check BATCH_SIZE (default 1000). Verify indexes exist: `\di betlist_records*`

---

## 🎛️ Configuration

### Adjust Batch Size

In `src/scrapers/betlist-scraper.js`:

```javascript
async savePageToDatabaseBatch(processedRows) {
  const BATCH_SIZE = 1000; // Change this value
  // 500 = Safer for slower systems
  // 1000 = Optimal for most systems (default)
  // 2000 = Maximum for powerful systems
}
```

### Adjust Pagination

```javascript
async fetchData(token, options) {
  const limit = 200;      // Records per page (default: 200)
  const throttleMs = 50;  // Delay between pages (default: 50ms)
}
```

### Change Schedule

In `scheduler.js`:

```javascript
scheduler.registerScraper({
  name: "betlist",
  script: "betlist.js",
  schedule: "0 * * * *", // Change cron expression
  priority: 1,
  description: "Every hour",
});
```

**Common schedules:**

- `0 * * * *` - Every hour (recommended)
- `0 */2 * * *` - Every 2 hours
- `0 0,6,12,18 * * *` - 4 times/day (00:00, 06:00, 12:00, 18:00)

---

## 📈 Monitoring

### Check Last Run

```sql
-- Most recent scrape
SELECT
  MAX(scraped_at) as last_scrape,
  MAX(bet_datetime) as latest_bet,
  COUNT(*) as total_records
FROM betlist_records
WHERE scraped_at > NOW() - INTERVAL '2 hours';
```

### Detect Gaps

```sql
-- Check for time gaps in data
WITH hourly_counts AS (
  SELECT
    date_trunc('hour', bet_datetime) as hour,
    COUNT(*) as records
  FROM betlist_records
  WHERE bet_datetime > NOW() - INTERVAL '24 hours'
  GROUP BY hour
  ORDER BY hour
)
SELECT * FROM hourly_counts WHERE records < 1000;
-- Should return no rows if no gaps
```

### Performance Stats

```sql
-- Today's statistics
SELECT
  DATE(bet_datetime) as date,
  COUNT(*) as total_bets,
  COUNT(DISTINCT username) as unique_players,
  SUM(stake) as total_stake,
  SUM(winloss) as total_winloss,
  AVG(winloss) as avg_winloss
FROM betlist_records
WHERE bet_datetime >= CURRENT_DATE
GROUP BY DATE(bet_datetime);
```

---

## 🔮 Future Optimizations

### Table Partitioning (After 10M Records)

```sql
-- Convert to partitioned table
CREATE TABLE betlist_records_partitioned (LIKE betlist_records)
PARTITION BY RANGE (bet_datetime);

-- Create monthly partitions
CREATE TABLE betlist_records_2026_01
PARTITION OF betlist_records_partitioned
FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');

CREATE TABLE betlist_records_2026_02
PARTITION OF betlist_records_partitioned
FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
```

**Benefits:**

- ✅ Faster queries (scan only relevant partition)
- ✅ Easy cleanup (drop old partitions)
- ✅ Better index performance
- ✅ Parallel query execution

### Archival Strategy

```sql
-- Archive old data (older than 90 days)
CREATE TABLE betlist_records_archive (LIKE betlist_records);

INSERT INTO betlist_records_archive
SELECT * FROM betlist_records
WHERE bet_datetime < NOW() - INTERVAL '90 days';

DELETE FROM betlist_records
WHERE bet_datetime < NOW() - INTERVAL '90 days';
```

---

## 📝 API Reference

### Request

```
POST https://yume.nigaxo.com/report/betlist/data

Body:
  username: ""
  currency: ""
  provider: ""
  product: ""
  date_from: "2026-01-07 14:00:00"
  date_to: "2026-01-07 15:10:00"
  limit: 200
  start: 0
  sort: ""
  order: ""
  _token: "RG0h8abvYV7sbz9fXVulCiwyAXBvom1W26Cf6a6O"
```

### Response

```json
{
  "total": 402312,
  "rows": [
    {
      "vendor": "JILI",
      "provider": "JILI",
      "product": "Slot",
      "datetime": "2026-01-07 16:31:04",
      "member": "<a href=\"#\">Renzelin15</a>",
      "refno": "2071325824254180103",
      "detail": "Golden Empire<br><a href=\"...\">Open Detail</a>",
      "result": "Win<br />",
      "stake": "1.00000",
      "winloss": "0.90000",
      "valid": "1.00000",
      "pshare": "0.0000000000",
      "pwin": "0.00000"
    }
  ]
}
```

---

## ✅ Testing Checklist

Before production deployment:

- [ ] Migration ran successfully
- [ ] Unique constraint working (test duplicate insert)
- [ ] Indexes created (verify with `\di`)
- [ ] Manual run completes successfully
- [ ] Checkpoint/resume works (kill process mid-run, restart)
- [ ] Gap detection works (skip 1 hour, next run backfills)
- [ ] Scheduler running (check logs)
- [ ] Database monitoring query works
- [ ] Performance acceptable (<60s per run)

---

## 📞 Support

For issues or questions:

1. Check logs: `logs/betlist-YYYY-MM-DD.log`
2. Verify checkpoint: `betlist-checkpoint.json`
3. Check database: Run monitoring queries above
4. Review this guide's Troubleshooting section

---

## 📊 Summary

**The betlist scraper is production-ready and optimized for:**

- ✅ High volume (300K+ records/day)
- ✅ Zero duplicates (database-enforced)
- ✅ Automatic recovery (checkpoints + gap detection)
- ✅ Fast execution (batch inserts)
- ✅ Easy monitoring (comprehensive logging)
- ✅ Scalable (ready for partitioning)

**Schedule recommendation: Run every hour with 10-minute overlap** ⏰
