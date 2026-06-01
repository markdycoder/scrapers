-- Migration: Add composite unique constraint to betlist table
-- Description: Prevent duplicate bet records using multiple fields
-- Created: 2025-10-11
-- Purpose: Avoid inserting duplicate bets when scraping overlapping time periods
--          Uses composite key because reference_number can be "0" for multiple bets (bug in source system)

-- Add composite unique constraint on (bet_datetime, reference_number, member_username)
-- This ensures the same bet from the same member at the same time cannot be duplicated
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'betlist_unique_bet'
          AND conrelid = 'betlist'::regclass
    ) THEN
        ALTER TABLE betlist 
        ADD CONSTRAINT betlist_unique_bet UNIQUE (bet_datetime, reference_number, member_username);
    ELSE
        RAISE NOTICE 'Constraint betlist_unique_bet already exists. Skipping add operation.';
    END IF;
END $$;

-- Create composite index for faster lookups during insert operations
-- This index will be used automatically by the unique constraint, but we can create it explicitly if needed
CREATE INDEX IF NOT EXISTS idx_betlist_composite_unique 
ON betlist(bet_datetime, reference_number, member_username);

-- Add comment to constraint
COMMENT ON CONSTRAINT betlist_unique_bet ON betlist IS 
'Ensures no duplicate bets are stored - combination of bet_datetime, reference_number, and member_username must be unique. Uses composite key because reference_number can be 0 for different bets.';

-- Success message
DO $$
BEGIN
    RAISE NOTICE 'Migration 011: Added composite unique constraint to betlist table';
    RAISE NOTICE 'Unique key: (bet_datetime, reference_number, member_username)';
    RAISE NOTICE 'Duplicate prevention: ON CONFLICT will now work for betlist inserts';
END $$;
