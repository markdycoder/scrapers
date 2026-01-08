-- Migration: Add bet_id column WITHOUT unique constraint
-- Description: Adds bet_id for duplicate detection but allows API pagination duplicates
-- Created: 2026-01-08
-- Version: 011b (combined 011 + 012)

BEGIN;

-- Check if bet_id column already exists
DO $$ 
BEGIN
    -- Add bet_id column if it doesn't exist
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'betlist_records' AND column_name = 'bet_id'
    ) THEN
        ALTER TABLE betlist_records 
        ADD COLUMN bet_id VARCHAR(255);
        
        RAISE NOTICE 'Added bet_id column';
    ELSE
        RAISE NOTICE 'bet_id column already exists';
    END IF;
    
    -- Remove unique constraint if it exists (from migration 011)
    IF EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE table_name = 'betlist_records' 
        AND constraint_name = 'unique_betlist_bet_id'
    ) THEN
        ALTER TABLE betlist_records 
        DROP CONSTRAINT unique_betlist_bet_id;
        
        RAISE NOTICE 'Removed unique_betlist_bet_id constraint';
    ELSE
        RAISE NOTICE 'unique_betlist_bet_id constraint does not exist';
    END IF;
    
    -- Remove old unique constraint if it exists (from migration 010)
    IF EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE table_name = 'betlist_records' 
        AND constraint_name = 'unique_betlist_record'
    ) THEN
        ALTER TABLE betlist_records 
        DROP CONSTRAINT unique_betlist_record;
        
        RAISE NOTICE 'Removed unique_betlist_record constraint';
    END IF;
END $$;

-- Create index on bet_id for performance (if not exists)
CREATE INDEX IF NOT EXISTS idx_betlist_bet_id ON betlist_records (bet_id);

-- Add documentation comments
COMMENT ON COLUMN betlist_records.bet_id IS 'Bet identifier extracted from detail field. May contain duplicates from API pagination.';
COMMENT ON COLUMN betlist_records.game_name IS 'Formatted as: {bet_id} - {game_name} (e.g., 693c474e78eb10279ba717f8 - LIGHTNING BOMB)';

COMMIT;

-- Post-migration notes:
-- - bet_id column added without unique constraint
-- - Allows saving all API records including pagination duplicates
-- - Use COUNT(DISTINCT bet_id) for unique bet count
-- - Use COUNT(*) for total records matching API "total"
