-- Migration: Remove bet_id unique constraint to allow duplicate API returns
-- Description: Allows saving all records from API including pagination duplicates
-- Created: 2026-01-08
-- Version: 012

BEGIN;

-- Remove unique constraint on bet_id to allow duplicates
ALTER TABLE betlist_records 
DROP CONSTRAINT IF EXISTS unique_betlist_bet_id;

-- Note: Index on bet_id is kept for query performance
-- The idx_betlist_bet_id index remains for lookups

COMMIT;

-- Post-migration notes:
-- - Database will now accept duplicate bet_ids
-- - Total records will match API "total" count exactly
-- - Use COUNT(DISTINCT bet_id) to get unique bet count
-- - Use COUNT(*) to get total records including duplicates
