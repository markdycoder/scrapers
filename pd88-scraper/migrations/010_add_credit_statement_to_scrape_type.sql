-- Migration: Add 'credit-statement' to scrape_runs scrape_type constraint
-- Description: Update CHECK constraint to allow 'credit-statement' as a valid scrape type
-- Related: credit-statement-scraper.js

-- Drop the existing constraint
ALTER TABLE scrape_runs 
DROP CONSTRAINT IF EXISTS scrape_runs_scrape_type_check;

-- Add the updated constraint with 'credit-statement' included
ALTER TABLE scrape_runs 
ADD CONSTRAINT scrape_runs_scrape_type_check 
CHECK (scrape_type IN ('summary', 'member', 'betlist', 'credit-statement'));

-- Success message
DO $$
BEGIN
    RAISE NOTICE 'Migration 010: Added credit-statement to scrape_type constraint';
END $$;
