# Betlist Duplicate Prevention Strategy

## Problem

The betlist scraper runs every 5 minutes, which means consecutive runs may fetch overlapping bet data. Without proper duplicate prevention, the same bets could be inserted multiple times into the database.

**Additional Challenge**: The source system has a bug where `reference_number` can be `0` for multiple different bets, making it unreliable as a sole unique identifier.

## Solution: Composite Unique Constraint

We use a **composite unique constraint** on three fields to uniquely identify each bet:

```sql
UNIQUE (bet_datetime, reference_number, member_username)
```

### Why This Combination?

1. **bet_datetime** - The exact timestamp when the bet was placed
2. **reference_number** - The bet reference (even if it's "0")
3. **member_username** - Who placed the bet

**Rationale**: The same member cannot place the same bet (same reference) at the exact same timestamp. This combination safely identifies unique bets even when `reference_number = 0`.

### Why Not Just reference_number?

❌ **Problem**: Multiple bets can have `reference_number = 0` due to a bug in the source system:

```json
{
  "refno": "0",
  "member": "<a href='...'>user1</a>",
  "datetime": "2025/10/11 10:30:00",
  "stake": "100.00"
}
```

```json
{
  "refno": "0",
  "member": "<a href='...'>user2</a>",
  "datetime": "2025/10/11 10:31:00",
  "stake": "200.00"
}
```

These are **different bets** but have the same `reference_number = 0`. A single-field unique constraint would incorrectly reject the second bet.

### Why Not member_id Instead?

We use `member_username` instead of `member_id` because:

- Username is always present in the HTML response
- `member_id` is sometimes `NULL` (parsed from optional URL formats)
- Username is more reliable for deduplication

## Implementation

### 1. Database Constraint (Migration 011)

```sql
ALTER TABLE betlist
ADD CONSTRAINT betlist_unique_bet
UNIQUE (bet_datetime, reference_number, member_username);
```

This enforces uniqueness at the database level - PostgreSQL will not allow duplicate combinations.

### 2. Insert Logic with ON CONFLICT

```javascript
INSERT INTO betlist (...)
VALUES (...)
ON CONFLICT (bet_datetime, reference_number, member_username) DO NOTHING
RETURNING id
```

**How it works**:

- Tries to insert each bet
- If the combination already exists, **silently skips** (no error thrown)
- `RETURNING id` only returns data for **actually inserted** rows
- We count inserted vs skipped rows for logging

### 3. Result Tracking

```javascript
const result = await insertBetlist(runId, date, rows);
// Returns: { inserted: 15, skipped: 3 }

console.log(`✅ Inserted ${result.inserted} new records`);
console.log(`ℹ️  Skipped ${result.skipped} duplicates`);
```

## Testing

### Test Case 1: Same Bets (Should Be Deduplicated)

Run the scraper twice in a row:

```bash
npm run scrape:betlist
# Wait a few seconds
npm run scrape:betlist
```

**Expected Result**: Second run shows "Skipped X duplicates" where X equals the total bets from the first run (assuming no new bets occurred).

### Test Case 2: Overlapping Time Periods

If scraper runs at:

- 10:00:00 - fetches bets from 09:55:00 to 10:00:00
- 10:05:00 - fetches bets from 10:00:00 to 10:05:00

Bets that occurred between 10:00:00 and 10:00:05 appear in **both runs**. The duplicate prevention ensures they're only stored once.

### Test Case 3: Multiple Bets with reference_number = 0

```sql
-- Both should be inserted (different users, different times)
INSERT INTO betlist (bet_datetime, reference_number, member_username, ...)
VALUES ('2025-10-11 10:30:00', '0', 'user1', ...);

INSERT INTO betlist (bet_datetime, reference_number, member_username, ...)
VALUES ('2025-10-11 10:31:00', '0', 'user2', ...);

-- This should be skipped (exact duplicate)
INSERT INTO betlist (bet_datetime, reference_number, member_username, ...)
VALUES ('2025-10-11 10:30:00', '0', 'user1', ...);
```

## Edge Cases Handled

### ✅ Same member, same reference, different time

**Result**: Both inserted (different bets)

```
User1, Ref 123, 10:00:00 → INSERT
User1, Ref 123, 10:05:00 → INSERT (different time)
```

### ✅ Different member, same reference, same time

**Result**: Both inserted (different users)

```
User1, Ref 0, 10:00:00 → INSERT
User2, Ref 0, 10:00:00 → INSERT (different user)
```

### ✅ Same member, same reference, same time

**Result**: Second one skipped (true duplicate)

```
User1, Ref 123, 10:00:00 → INSERT
User1, Ref 123, 10:00:00 → SKIP (duplicate)
```

### ✅ Multiple reference_number = 0 bets

**Result**: Each unique (user + time) combination is inserted

```
User1, Ref 0, 10:00:00 → INSERT
User2, Ref 0, 10:00:00 → INSERT (different user)
User1, Ref 0, 10:01:00 → INSERT (different time)
User1, Ref 0, 10:00:00 → SKIP (duplicate of first)
```

## Performance

### Index Strategy

The unique constraint automatically creates an index on `(bet_datetime, reference_number, member_username)`. This index:

- Makes deduplication checks **very fast** (O(log n))
- Speeds up INSERT operations
- No performance penalty from checking duplicates

### Transaction Safety

All inserts happen in a single transaction:

```javascript
BEGIN
  INSERT ... ON CONFLICT DO NOTHING
  INSERT ... ON CONFLICT DO NOTHING
  ...
COMMIT
```

If any error occurs, **all inserts are rolled back** - ensuring data consistency.

## Benefits

✅ **Reliable**: Handles reference_number = 0 bug gracefully  
✅ **Fast**: Database-level deduplication (no SELECT-then-INSERT logic)  
✅ **Safe**: Transaction-based, no race conditions  
✅ **Atomic**: Single SQL operation per bet  
✅ **Visible**: Clear logging of inserts vs skips  
✅ **Maintainable**: Simple logic, no complex application-level deduplication

## Migration

To apply this strategy:

```bash
node run-migrations.js
```

This runs migration 011 which adds the composite unique constraint.

## Verification

Check the constraint exists:

```sql
SELECT constraint_name, constraint_type
FROM information_schema.table_constraints
WHERE table_name = 'betlist' AND constraint_name = 'betlist_unique_bet';
```

Check the columns in the constraint:

```sql
SELECT column_name
FROM information_schema.key_column_usage
WHERE constraint_name = 'betlist_unique_bet'
ORDER BY ordinal_position;
```

Should return:

- bet_datetime
- reference_number
- member_username

## Alternative Strategies Considered

### ❌ Strategy 1: Application-level SELECT before INSERT

```javascript
// Check if exists
const exists = await query("SELECT id FROM betlist WHERE ...");
if (!exists) {
  await query("INSERT INTO betlist ...");
}
```

**Problem**: Race condition possible, slower (2 queries per bet)

### ❌ Strategy 2: Single reference_number unique constraint

```sql
UNIQUE (reference_number)
```

**Problem**: Fails when multiple bets have `reference_number = 0`

### ✅ Strategy 3: Composite constraint (CHOSEN)

```sql
UNIQUE (bet_datetime, reference_number, member_username)
```

**Benefits**: Handles all edge cases, fast, reliable

## Monitoring

Check duplicate statistics in logs:

```bash
# Today's scraper log
cat logs/scraper-2025-10-11.log | grep "Skipped.*duplicates"
```

Query database for analysis:

```sql
-- Find all bets with reference_number = 0
SELECT COUNT(*) FROM betlist WHERE reference_number = '0';

-- Find duplicate combinations (should return 0 rows)
SELECT bet_datetime, reference_number, member_username, COUNT(*)
FROM betlist
GROUP BY bet_datetime, reference_number, member_username
HAVING COUNT(*) > 1;
```

## Summary

The composite unique constraint `(bet_datetime, reference_number, member_username)` provides reliable duplicate prevention that handles the source system's bug where `reference_number` can be `0` for multiple bets. Combined with PostgreSQL's `ON CONFLICT DO NOTHING` clause, we achieve fast, safe, and maintainable deduplication at the database level.
