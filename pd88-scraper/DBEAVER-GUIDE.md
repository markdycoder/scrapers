# Finding Tables in DBeaver

## ✅ Good News: Your Tables Exist!

All 6 tables are successfully created:

- ✅ betlist
- ✅ members
- ✅ scrape_runs
- ✅ summary_bonus
- ✅ summary_transaction
- ✅ summary_winlose

They're empty right now (0 rows) because you haven't run any scrapers yet.

## 🔍 How to Find Tables in DBeaver

### Step 1: Check Your Connection Settings

1. In DBeaver, look at the left sidebar (Database Navigator)
2. Find your PostgreSQL connection
3. **Make sure you're connected to the correct database: `paldo888_scraper`**

If you don't see `paldo888_scraper`:

**Create a new connection:**

1. Click "Database" → "New Database Connection"
2. Select "PostgreSQL"
3. Enter these details:
   - **Host:** localhost
   - **Port:** 5432
   - **Database:** paldo888_scraper ⚠️ IMPORTANT!
   - **Username:** postgres
   - **Password:** postgres123
4. Click "Test Connection"
5. Click "Finish"

### Step 2: Navigate to Tables

Once connected to `paldo888_scraper`, expand the tree:

```
📁 paldo888_scraper
  └─ 📁 Schemas
      └─ 📁 public
          └─ 📁 Tables  ← YOUR TABLES ARE HERE!
              ├─ betlist
              ├─ members
              ├─ scrape_runs
              ├─ summary_bonus
              ├─ summary_transaction
              └─ summary_winlose
```

### Step 3: Refresh If Needed

If you don't see the tables:

1. Right-click on "Tables" folder
2. Click "Refresh"

OR

1. Right-click on the database connection
2. Click "Invalidate/Reconnect"

### Step 4: View Table Structure

To see table columns:

1. Expand a table (e.g., `scrape_runs`)
2. Click on "Columns" to see all fields

To see data:

1. Right-click on a table
2. Select "View Data" → "View Data"
   - Currently shows 0 rows (tables are empty)

## 🚀 Populate Tables with Data

To add data to your tables, run the scrapers:

```powershell
# Run summary scraper (adds data to 3 summary tables + scrape_runs)
npm run scrape:summary

# Run member scraper (adds data to members table + scrape_runs)
npm run scrape:member

# Run betlist scraper (adds data to betlist table + scrape_runs)
npm run scrape:betlist

# Or run all at once
npm run scrape:all
```

After running a scraper:

1. Go back to DBeaver
2. Right-click on the table → "Refresh"
3. Right-click → "View Data" → "View Data"
4. You should see rows!

## 🔧 Common DBeaver Issues

### Issue: "No tables shown"

**Solution 1:** Check you're in the right database

- Make sure you're looking at `paldo888_scraper`, not `postgres` database

**Solution 2:** Check schema filter

1. Right-click on your connection → "Connection Settings"
2. Go to "PostgreSQL" tab
3. Make sure "public" schema is selected
4. Click "OK"

**Solution 3:** Refresh

1. Right-click on "public" → "Refresh"

### Issue: "Can't see 'public' schema"

1. Expand your database connection
2. Look for "Schemas" folder
3. If you see other schemas but not "public", right-click "Schemas" → "Refresh"

### Issue: "Connection says 'postgres' database"

You're connected to the wrong database!

1. Right-click the connection → "Edit Connection"
2. Change database name from `postgres` to `paldo888_scraper`
3. Click "Test Connection"
4. Click "OK"
5. Reconnect

## 📊 Verify Tables with SQL

You can also run SQL directly in DBeaver:

1. Right-click your database → "SQL Editor" → "New SQL Script"
2. Paste this query:

```sql
-- List all tables
SELECT tablename
FROM pg_tables
WHERE schemaname = 'public';

-- Show row counts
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
```

3. Press `Ctrl+Enter` or click "Execute SQL Script"

You should see all 6 tables listed!

## ✅ Quick Checklist

- [ ] Connected to `paldo888_scraper` database (not `postgres`)
- [ ] Navigated to: Database → Schemas → public → Tables
- [ ] Refreshed the Tables folder
- [ ] Can see all 6 tables listed
- [ ] Tables show 0 rows (normal - haven't run scrapers yet)
- [ ] Ready to run scrapers: `npm run scrape:summary`

## 🎯 Next Steps

1. **Run a scraper to test:**

   ```powershell
   npm run scrape:summary
   ```

2. **Go back to DBeaver:**

   - Refresh the `scrape_runs` table
   - View data → You should see 1 row with your scrape run info
   - Refresh `summary_transaction`, `summary_bonus`, `summary_winlose`
   - View data → You should see the scraped data!

3. **Query your data:**

   ```sql
   -- See all scrape runs
   SELECT * FROM scrape_runs ORDER BY started_at DESC;

   -- See summary data
   SELECT * FROM summary_transaction;
   SELECT * FROM summary_bonus;
   SELECT * FROM summary_winlose;
   ```

---

**Your tables are there! You just need to navigate to the correct location in DBeaver.** 🎉

Need more help? Let me know which step you're stuck on!
