-- Migration: Add scrape_5m_number column to all tables
-- Description: Adds 5-minute interval number (1-288) to track which interval of the day the scrape occurred
-- Created: 2025-10-10

-- Add scrape_5m_number to scrape_runs table
ALTER TABLE scrape_runs 
ADD COLUMN IF NOT EXISTS scrape_5m_number SMALLINT CHECK (scrape_5m_number >= 1 AND scrape_5m_number <= 288);

COMMENT ON COLUMN scrape_runs.scrape_5m_number IS '5-minute interval number of the day (1-288): 1=00:00-00:04, 2=00:05-00:09, ..., 288=23:55-23:59';

-- Create index for better query performance
CREATE INDEX IF NOT EXISTS idx_scrape_runs_5m_number ON scrape_runs(scrape_5m_number);
CREATE INDEX IF NOT EXISTS idx_scrape_runs_date_5m ON scrape_runs(scrape_date, scrape_5m_number);

-- Add scrape_5m_number to summary_transaction table
ALTER TABLE summary_transaction 
ADD COLUMN IF NOT EXISTS scrape_5m_number SMALLINT CHECK (scrape_5m_number >= 1 AND scrape_5m_number <= 288);

COMMENT ON COLUMN summary_transaction.scrape_5m_number IS '5-minute interval number of the day (1-288)';

-- Create index
CREATE INDEX IF NOT EXISTS idx_summary_transaction_5m_number ON summary_transaction(scrape_5m_number);
CREATE INDEX IF NOT EXISTS idx_summary_transaction_date_5m ON summary_transaction(scrape_date, scrape_5m_number);

-- Add scrape_5m_number to summary_bonus table
ALTER TABLE summary_bonus 
ADD COLUMN IF NOT EXISTS scrape_5m_number SMALLINT CHECK (scrape_5m_number >= 1 AND scrape_5m_number <= 288);

COMMENT ON COLUMN summary_bonus.scrape_5m_number IS '5-minute interval number of the day (1-288)';

-- Create index
CREATE INDEX IF NOT EXISTS idx_summary_bonus_5m_number ON summary_bonus(scrape_5m_number);
CREATE INDEX IF NOT EXISTS idx_summary_bonus_date_5m ON summary_bonus(scrape_date, scrape_5m_number);

-- Add scrape_5m_number to summary_winlose table
ALTER TABLE summary_winlose 
ADD COLUMN IF NOT EXISTS scrape_5m_number SMALLINT CHECK (scrape_5m_number >= 1 AND scrape_5m_number <= 288);

COMMENT ON COLUMN summary_winlose.scrape_5m_number IS '5-minute interval number of the day (1-288)';

-- Create index
CREATE INDEX IF NOT EXISTS idx_summary_winlose_5m_number ON summary_winlose(scrape_5m_number);
CREATE INDEX IF NOT EXISTS idx_summary_winlose_date_5m ON summary_winlose(scrape_date, scrape_5m_number);

-- Add scrape_5m_number to members table
ALTER TABLE members 
ADD COLUMN IF NOT EXISTS scrape_5m_number SMALLINT CHECK (scrape_5m_number >= 1 AND scrape_5m_number <= 288);

COMMENT ON COLUMN members.scrape_5m_number IS '5-minute interval number of the day (1-288)';

-- Create index
CREATE INDEX IF NOT EXISTS idx_members_5m_number ON members(scrape_5m_number);
CREATE INDEX IF NOT EXISTS idx_members_date_5m ON members(scrape_date, scrape_5m_number);

-- Add scrape_5m_number to betlist table
ALTER TABLE betlist 
ADD COLUMN IF NOT EXISTS scrape_5m_number SMALLINT CHECK (scrape_5m_number >= 1 AND scrape_5m_number <= 288);

COMMENT ON COLUMN betlist.scrape_5m_number IS '5-minute interval number of the day (1-288)';

-- Create index
CREATE INDEX IF NOT EXISTS idx_betlist_5m_number ON betlist(scrape_5m_number);
CREATE INDEX IF NOT EXISTS idx_betlist_date_5m ON betlist(scrape_date, scrape_5m_number);

-- Success message
DO $$
BEGIN
  RAISE NOTICE 'Migration 007: Successfully added scrape_5m_number column to all tables';
  RAISE NOTICE 'Column tracks 5-minute intervals: 1 (00:00-00:04) through 288 (23:55-23:59)';
END $$;
