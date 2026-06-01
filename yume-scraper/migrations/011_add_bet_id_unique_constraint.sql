-- Migration: Add bet_id column and fix unique constraint
-- Description: Replace (refno, bet_datetime) with bet_id as the unique identifier
--              Multiple bets can occur in the same second with same refno
-- Created: 2026-01-08
-- Version: 011

-- ============================================================================
-- IMPORTANT: This migration changes the duplicate detection mechanism
-- ============================================================================
-- OLD: Used (refno, bet_datetime) - caused issues with multiple bets per second
-- NEW: Uses bet_id - unique identifier extracted from detail field
--
-- After migration:
-- 1. Clean up old records: DELETE FROM betlist_records WHERE bet_id IS NULL;
-- 2. Re-run scraper to populate with new bet_id format
-- ============================================================================

BEGIN;

-- Step 1: Add bet_id column
-- This will store the unique identifier extracted from the detail field
-- Example: "693c474e78eb10279ba717f8" from "FC / 693c474e78eb10279ba717f8<br />LIGHTNING BOMB"
ALTER TABLE betlist_records 
ADD COLUMN IF NOT EXISTS bet_id VARCHAR(255);

-- Step 2: Drop the old unique constraint that caused duplicate issues
-- The old constraint (refno, bet_datetime) rejected valid bets happening in the same second
ALTER TABLE betlist_records 
DROP CONSTRAINT IF EXISTS unique_betlist_record;

-- Step 3: Create index for fast bet_id lookups (required for ON CONFLICT)
CREATE INDEX IF NOT EXISTS idx_betlist_bet_id ON betlist_records (bet_id);

-- Step 4: Add unique constraint on bet_id
-- This ensures each bet is stored only once, even if multiple bets occur per second
ALTER TABLE betlist_records 
ADD CONSTRAINT unique_betlist_bet_id UNIQUE (bet_id);

-- Step 5: Add documentation comments
COMMENT ON COLUMN betlist_records.bet_id IS 'Unique bet identifier extracted from detail field (e.g., 693c474e78eb10279ba717f8). Used as primary duplicate detection key.';
COMMENT ON COLUMN betlist_records.game_name IS 'Formatted as: {bet_id} - {game_name} (e.g., 693c474e78eb10279ba717f8 - LIGHTNING BOMB). For games without provider prefix, just the game name is stored.';

COMMIT;

-- ============================================================================
-- POST-MIGRATION CLEANUP (run manually if needed)
-- ============================================================================
-- If you have old records without bet_id, delete them:
-- DELETE FROM betlist_records WHERE bet_id IS NULL OR bet_id = '';
--
-- Then re-run the scraper to populate with correct bet_id values
-- ============================================================================
