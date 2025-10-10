# DBeaver Connection Troubleshooting Guide

## ✅ Your Database EXISTS!

We confirmed your database is working:

- Database name: `paldo888_scraper`
- 6 tables created
- 3 scrape runs completed
- 30 transaction records saved

The problem is **DBeaver's connection settings**.

## 🔧 Step-by-Step: Fix DBeaver Connection

### Problem: DBeaver Can't Find Your Database

This happens when DBeaver connects to the **wrong database** (usually `postgres` instead of `paldo888_scraper`).

### Solution: Create/Fix Connection

#### Option 1: Create a NEW Connection (Recommended)

1. **Open DBeaver**

2. **Click "Database" menu → "New Database Connection"**

   - Or click the plug icon (⚡) in the toolbar

3. **Select PostgreSQL**

   - Click "Next"

4. **Enter Connection Details:** ⚠️ THIS IS CRITICAL!

   ```
   Host: localhost
   Port: 5432
   Database: paldo888_scraper    ← MUST BE EXACTLY THIS!
   Username: postgres
   Password: postgres123          ← From your .env file
   ```

5. **IMPORTANT: Check "Show all databases"**

   - Uncheck this option! We only want to see `paldo888_scraper`

6. **Click "Test Connection"**

   - Should show: "Connected (PostgreSQL 17.x)"
   - If it asks to download drivers, click "Download"

7. **Click "Finish"**

8. **Find your connection in the left sidebar:**
   ```
   📁 paldo888_scraper (localhost)  ← Look for this exact name
       └─ 📁 Databases
           └─ 📁 paldo888_scraper
               └─ 📁 Schemas
                   └─ 📁 public
                       └─ 📁 Tables  ← YOUR TABLES ARE HERE!
                           ├─ betlist (0 rows)
                           ├─ members (0 rows)
                           ├─ scrape_runs (3 rows) ✅
                           ├─ summary_bonus (0 rows)
                           ├─ summary_transaction (30 rows) ✅
                           └─ summary_winlose (0 rows)
   ```

#### Option 2: Fix Existing Connection

If you already have a PostgreSQL connection:

1. **Right-click your connection** → "Edit Connection"

2. **Check the "Database" field:**

   - Is it `postgres`? ❌ WRONG!
   - Change it to: `paldo888_scraper` ✅ CORRECT!

3. **Verify other settings:**

   ```
   Host: localhost
   Port: 5432
   Database: paldo888_scraper
   Username: postgres
   Password: postgres123
   ```

4. **Click "Test Connection"** → Should work

5. **Click "OK"**

6. **Disconnect and Reconnect:**

   - Right-click connection → "Disconnect"
   - Right-click connection → "Connect"

7. **Now navigate:**
   ```
   Your Connection
   └─ Databases
       └─ paldo888_scraper  ← Should now show this!
           └─ Schemas
               └─ public
                   └─ Tables ← YOUR TABLES!
   ```

## 🔍 Common Issues & Solutions

### Issue 1: "I see 'postgres' database but not 'paldo888_scraper'"

**Problem:** Connected to wrong database

**Solution:**

1. Your connection is configured for `postgres` database
2. Edit connection and change database to `paldo888_scraper`
3. OR create a new connection with correct database name

### Issue 2: "Connection test fails"

**Problem:** Wrong credentials

**Check:**

1. Is PostgreSQL running?
   ```powershell
   Get-Service -Name postgresql*
   ```
2. Is password correct? Should be `postgres123` (from your .env)
3. Try password: `postgres` (if you didn't change it)

### Issue 3: "I see the database but no tables"

**Problem:** Looking in wrong schema

**Solution:**

1. Expand: Databases → paldo888_scraper → Schemas
2. Look for **public** schema (not `pg_catalog` or `information_schema`)
3. Expand: public → Tables
4. Right-click "Tables" → "Refresh"

### Issue 4: "Show all databases" is checked

**Problem:** DBeaver shows ALL databases, making it confusing

**Solution:**

1. Edit connection
2. On the "PostgreSQL" tab
3. **Uncheck** "Show all databases"
4. Reconnect

## 📊 Verify Using SQL

Once connected, you can verify with SQL:

1. Right-click your database → "SQL Editor" → "New SQL Script"

2. Run this query:

```sql
-- List all tables
SELECT tablename, schemaname
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- Show row counts
SELECT
    'scrape_runs' as table_name,
    COUNT(*) as row_count
FROM scrape_runs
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

3. Press **Ctrl+Enter**

You should see:

- 6 tables listed
- scrape_runs: 3 rows
- summary_transaction: 30 rows

## 🎯 Quick Checklist

Before asking for help, verify:

- [ ] PostgreSQL service is running
- [ ] DBeaver connection uses database name: `paldo888_scraper` (not `postgres`)
- [ ] Password is `postgres123` (or whatever you set)
- [ ] Looking in `public` schema (not other schemas)
- [ ] Tried "Refresh" on Tables folder
- [ ] Tried "Disconnect" then "Reconnect"

## 🆘 If Still Not Working

### Try pgAdmin Instead

1. Open **pgAdmin** from Start Menu
2. Connect to PostgreSQL server (password: `postgres123`)
3. Navigate: Servers → PostgreSQL 17 → Databases → paldo888_scraper
4. Expand: Schemas → public → Tables
5. You should see all 6 tables!

### Create Fresh Connection

Sometimes DBeaver caches old settings:

1. Delete existing PostgreSQL connection
2. Restart DBeaver
3. Create completely new connection with exact settings above

### Last Resort: Use SQL to Force Connection

In DBeaver:

1. Create connection to `postgres` database
2. Open SQL Editor
3. Run: `\c paldo888_scraper` (this switches databases)
4. Then run the SELECT queries above

## 📸 What You Should See

When correctly connected, the tree should look like:

```
📦 paldo888_scraper (localhost:5432)
 └─ 📁 Databases
     └─ 📂 paldo888_scraper              ← YOUR DATABASE
         ├─ 📁 Schemas
         │   └─ 📂 public                ← MAIN SCHEMA
         │       ├─ 📁 Tables            ← EXPAND THIS!
         │       │   ├─ 📄 betlist
         │       │   ├─ 📄 members
         │       │   ├─ 📄 scrape_runs
         │       │   ├─ 📄 summary_bonus
         │       │   ├─ 📄 summary_transaction
         │       │   └─ 📄 summary_winlose
         │       ├─ 📁 Views
         │       ├─ 📁 Indexes
         │       └─ ...
         └─ 📁 Extensions
```

## ✅ Success Test

Once connected properly:

1. Right-click `scrape_runs` table
2. Click "View Data" → "First 100 rows"
3. You should see **3 rows** with your scrape run data!

---

**Your database is 100% working. This is purely a DBeaver connection issue.**

The key is making sure the connection database field says `paldo888_scraper`, not `postgres`!
