-- Migration: Convert from 5-minute intervals to 1-minute intervals
-- Description: Rename scrape_5m_number to scrape_interval_number and update constraints
-- Created: 2025-11-02
-- 
-- Old: scrape_5m_number (1-288 for 5-minute intervals)
-- New: scrape_interval_number (0-1439 for 1-minute intervals)
--      0 = 00:00, 1 = 00:01, ..., 1439 = 23:59

BEGIN;

-- Rename column in scrape_runs table
ALTER TABLE scrape_runs 
RENAME COLUMN scrape_5m_number TO scrape_interval_number;

-- Drop old constraint
ALTER TABLE scrape_runs 
DROP CONSTRAINT IF EXISTS scrape_runs_scrape_5m_number_check;

-- Add new constraint for 1-minute intervals (0-1439)
ALTER TABLE scrape_runs 
ADD CONSTRAINT scrape_runs_scrape_interval_number_check 
CHECK (scrape_interval_number >= 0 AND scrape_interval_number <= 1439);

-- Update column comment
COMMENT ON COLUMN scrape_runs.scrape_interval_number IS '1-minute interval number of the day (0-1439): 0=00:00, 1=00:01, ..., 1439=23:59';

-- Rename indexes for consistency
DROP INDEX IF EXISTS idx_scrape_runs_5m_number;
DROP INDEX IF EXISTS idx_scrape_runs_date_5m;

CREATE INDEX idx_scrape_runs_interval_number ON scrape_runs(scrape_interval_number);
CREATE INDEX idx_scrape_runs_date_interval ON scrape_runs(scrape_date, scrape_interval_number);

-- Success message
DO $$
BEGIN
  RAISE NOTICE '✅ Migration 012: Successfully converted to 1-minute intervals';
  RAISE NOTICE '   - Renamed scrape_5m_number → scrape_interval_number';
  RAISE NOTICE '   - Updated constraint: 1-288 → 0-1439';
  RAISE NOTICE '   - Updated indexes for better performance';
  RAISE NOTICE '   - System now supports 1440 intervals per day (every minute)';
END $$;

COMMIT;
