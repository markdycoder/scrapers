# Betlist Database Save - Bug Fixes

## Issue

The betlist scraper was running successfully and creating JSON/PDF files, but **no data was being saved to the database**. The `scrape_runs` table showed successful runs, but the `betlist` table remained empty.

## Root Causes

Two bugs were preventing data from being saved:

### Bug 1: Incorrect Field Name in API Response

**File**: `src/utils/db-operations.js` (line 441)

**Problem**: The code was looking for `row.valid_amount`, but the actual API response uses `row.valid`.

**API Response Structure**:

```json
{
  "refno": "88013458477",
  "stake": "2.50000",
  "winloss": "-2.50000",
  "valid": "2.50000",  ← Field name is "valid" not "valid_amount"
  "pshare": "0.0000000000",
  "pwin": "0.00000"
}
```

**Fix**:

```javascript
// Before (WRONG):
parseDecimal(row.valid_amount),

// After (CORRECT):
parseDecimal(row.valid),  // Fixed: API returns "valid" not "valid_amount"
```

### Bug 2: Incorrect Data Structure Path

**File**: `src/scrapers/betlist-scraper.js` (line 316)

**Problem**: The `fetchBetlistData()` function returns a nested object structure, but the code was trying to access it incorrectly.

**Actual Data Structure**:

```javascript
{
  "betlistData": {      ← Wrapper object with endpoint name as key
    "total": 6,
    "rows": [...]
  }
}
```

**Fix**:

```javascript
// Before (WRONG):
if (betlistData && betlistData.rows) {
  const result = await insertBetlist(runTimestamp, today, betlistData.rows);
}

// After (CORRECT):
if (betlistData && betlistData.betlistData && betlistData.betlistData.rows) {
  const result = await insertBetlist(
    runTimestamp,
    today,
    betlistData.betlistData.rows
  );
}
```

## Why the Bugs Weren't Noticed

1. **Silent Failure**: The condition `if (betlistData && betlistData.rows)` evaluated to `false`, so `insertBetlist()` was never called
2. **Fast Execution**: "Database Save" completed in 0-3ms, which is normal when no data is processed
3. **No Error Thrown**: The scraper marked the run as "success" because file saving worked
4. **Logs Showed Success**: Scrape runs were recorded successfully in `scrape_runs` table

## Verification

### Before Fixes

```sql
SELECT COUNT(*) FROM betlist;
-- Result: 0 rows
```

### After Fixes

**First Run**:

```
✅ Inserted 6 new records, ℹ️ Skipped 0 duplicates
```

**Second Run** (testing duplicate prevention):

```
✅ Inserted 4 new records, ℹ️ Skipped 6 duplicates
```

**Database Count**:

```sql
SELECT COUNT(*) FROM betlist;
-- Result: 10 rows (6 from first run + 4 new from second run)
```

**Sample Data**:

```sql
SELECT id, reference_number, member_username, bet_datetime, stake, winloss, game_name
FROM betlist LIMIT 3;

 id | reference_number | member_username |    bet_datetime     |  stake  | winloss  |   game_name
----+------------------+-----------------+---------------------+---------+----------+---------------
  1 | 88013458477      | pd69test        | 2025-10-09 11:08:24 | 2.50000 | -2.50000 | Crystal Mage
  2 | 88013339094      | pd69test        | 2025-10-09 11:07:24 | 2.50000 | -2.50000 | Nyxus Empress
  3 | 88011580883      | pd69test        | 2025-10-09 10:52:44 | 0.50000 | -0.40000 | Book Of Genie
```

## Additional Improvements

### Added Logging for Empty Data

```javascript
} else {
  console.log(`   ℹ️  No betlist data to save`);
}
```

This message now appears if the API returns no data, making it clear that the database save code is being executed.

## Testing Results

✅ **Database Insert Working**: Data successfully saved to `betlist` table  
✅ **Duplicate Prevention Working**: Composite unique constraint prevents duplicates  
✅ **Field Mapping Correct**: All 19 columns populated with correct data  
✅ **Member Parsing Working**: Username, ID, and URL extracted from HTML  
✅ **Game Name Extraction Working**: Game names parsed from detail field  
✅ **Decimal Precision Correct**: All amounts stored with 5 decimal places

## Files Modified

1. **src/utils/db-operations.js**

   - Line 441: Changed `row.valid_amount` to `row.valid`

2. **src/scrapers/betlist-scraper.js**
   - Lines 316-325: Fixed data structure path from `betlistData.rows` to `betlistData.betlistData.rows`
   - Added else clause for "No betlist data to save" message

## Lessons Learned

1. **Data Structure Assumptions**: Always verify the actual API response structure, don't assume field names
2. **Silent Failures**: Add explicit logging when conditional checks fail (e.g., "No data found")
3. **Fast != Correct**: Very fast execution times (0-3ms) can indicate code is being skipped
4. **Test Database Operations**: Always verify data appears in database, not just that the scraper runs

## Prevention

To catch similar issues in the future:

1. **Add Data Validation**: Log when expected data is missing
2. **Monitor Insert Counts**: Alert if consecutive runs insert 0 records
3. **Database Tests**: Create tests that verify end-to-end data flow
4. **API Response Documentation**: Document actual field names from API responses

## Status

✅ **RESOLVED** - Both bugs fixed and tested  
✅ Duplicate prevention working correctly  
✅ All betlist data now being saved to database
