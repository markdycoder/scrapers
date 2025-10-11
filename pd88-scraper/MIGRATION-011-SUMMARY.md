# Migration 011: Betlist Composite Unique Constraint

## Summary

Migration 011 adds a **composite unique constraint** to the `betlist` table to prevent duplicate bet records. This is necessary because the scraper runs every 5 minutes, which can result in overlapping data between runs.

## The Challenge

### Problem 1: Overlapping Scrape Intervals

When the scraper runs at 10:00 and 10:05, both runs may fetch bets that occurred around 10:00, resulting in duplicates.

### Problem 2: Source System Bug

The source system has a bug where **multiple different bets can have `reference_number = "0"`**. This means we cannot use `reference_number` alone as a unique identifier.

Example from real API data:

```json
[
  {
    "refno": "0",
    "member": "<a href='...'>user1</a>",
    "datetime": "2025/10/11 10:30:00",
    "stake": "100.00"
  },
  {
    "refno": "0",
    "member": "<a href='...'>user2</a>",
    "datetime": "2025/10/11 10:31:00",
    "stake": "200.00"
  }
]
```

These are **different bets** but share `reference_number = "0"`.

## Solution: Composite Unique Key

The migration creates a unique constraint on **three columns**:

```sql
ALTER TABLE betlist
ADD CONSTRAINT betlist_unique_bet
UNIQUE (bet_datetime, reference_number, member_username);
```

### Why This Combination?

1. **bet_datetime** - When the bet was placed (timestamp)
2. **reference_number** - The bet reference (even if "0")
3. **member_username** - Who placed the bet

**Logic**: The same member cannot place the same bet (same reference) at the exact same timestamp. This uniquely identifies each bet.

### Why Not member_id?

We use `member_username` instead of `member_id` because:

- Username is always present in API responses
- `member_id` can be NULL (depends on URL format parsing)
- Username is more reliable for uniqueness

## Implementation Details

### Migration File

`migrations/011_add_betlist_unique_constraint.sql`

### Changes to Code

`src/utils/db-operations.js` - Updated `insertBetlist()` function:

```javascript
INSERT INTO betlist (...)
VALUES (...)
ON CONFLICT (bet_datetime, reference_number, member_username) DO NOTHING
RETURNING id
```

### Return Value Change

The `insertBetlist()` function now returns:

```javascript
{
  inserted: 15,  // Number of new records inserted
  skipped: 3     // Number of duplicates skipped
}
```

### Scraper Output

`src/scrapers/betlist-scraper.js` now displays:

```
✅ Inserted 15 new records, ℹ️ Skipped 3 duplicates
```

## How to Apply

Run the migration:

```bash
node run-migrations.js
```

Or manually:

```bash
psql -U postgres -d paldo888_scraper -f migrations/011_add_betlist_unique_constraint.sql
```

## Testing

### Test 1: Run Scraper Twice

```bash
npm run scrape:betlist
# Wait a few seconds
npm run scrape:betlist
```

**Expected**: Second run should show "Skipped X duplicates" if no new bets occurred.

### Test 2: Verify Constraint Exists

```sql
SELECT constraint_name, constraint_type
FROM information_schema.table_constraints
WHERE table_name = 'betlist' AND constraint_name = 'betlist_unique_bet';
```

Should return:

```
 constraint_name   | constraint_type
-------------------+-----------------
 betlist_unique_bet | UNIQUE
```

### Test 3: Check for Duplicates (Should Be Zero)

```sql
SELECT bet_datetime, reference_number, member_username, COUNT(*)
FROM betlist
GROUP BY bet_datetime, reference_number, member_username
HAVING COUNT(*) > 1;
```

Should return 0 rows (no duplicates).

### Test 4: Verify reference_number = 0 Cases

```sql
-- Count bets with reference_number = 0
SELECT COUNT(*) FROM betlist WHERE reference_number = '0';

-- Show unique combinations even with refno = 0
SELECT DISTINCT bet_datetime, reference_number, member_username
FROM betlist
WHERE reference_number = '0'
ORDER BY bet_datetime;
```

## Edge Cases Handled

| Case                                       | Result                                     |
| ------------------------------------------ | ------------------------------------------ |
| Same user, same refno, same time           | ✅ Second one **skipped** (true duplicate) |
| Same user, same refno, different time      | ✅ Both **inserted** (different bets)      |
| Different user, same refno, same time      | ✅ Both **inserted** (different users)     |
| Multiple refno=0 bets from different users | ✅ All **inserted** (unique combinations)  |

## Performance Impact

- **Minimal**: The unique constraint automatically creates an index
- **Fast lookups**: O(log n) complexity for duplicate checks
- **No extra queries**: Duplicate check happens in single INSERT statement
- **Atomic**: All inserts in single transaction

## Rollback (If Needed)

If you need to remove the constraint:

```sql
ALTER TABLE betlist DROP CONSTRAINT IF EXISTS betlist_unique_bet;
DROP INDEX IF EXISTS idx_betlist_composite_unique;
```

## Related Files Modified

1. `migrations/011_add_betlist_unique_constraint.sql` - Migration file
2. `run-migrations.js` - Added migration 011 to list
3. `migrations/run_all_migrations.sql` - Added migration 011
4. `src/utils/db-operations.js` - Updated `insertBetlist()` with ON CONFLICT
5. `src/scrapers/betlist-scraper.js` - Updated to display insert/skip counts
6. `.github/copilot-instructions.md` - Documented the constraint
7. `BETLIST-DUPLICATE-PREVENTION.md` - Comprehensive documentation

## Benefits

✅ **Reliable**: Handles `reference_number = 0` bug  
✅ **Fast**: Database-level deduplication  
✅ **Safe**: Transaction-based, no race conditions  
✅ **Atomic**: Single SQL operation per bet  
✅ **Visible**: Clear logging of inserts vs skips  
✅ **Maintainable**: Simple logic, enforced by database

## Status

- [x] Migration file created
- [x] Migration runner updated
- [x] Database operations updated
- [x] Scraper updated
- [x] Documentation created
- [ ] **Migration applied** (run `node run-migrations.js`)
- [ ] **Testing completed** (run scraper twice to verify)

## Next Steps

1. Apply migration: `node run-migrations.js`
2. Test with: `npm run scrape:betlist` (twice)
3. Monitor logs for duplicate statistics
4. Verify no duplicates in database
