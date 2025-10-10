-- Migration: Rollback - Remove scrape_5m_number from child tables
-- Description: Keep scrape_5m_number ONLY in scrape_runs table (normalized design)
-- Created: 2025-10-10
-- Reason: Avoid data redundancy - child tables reference scrape_runs via foreign key

-- Remove scrape_5m_number from summary_transaction table
ALTER TABLE summary_transaction 
DROP COLUMN IF EXISTS scrape_5m_number;

DROP INDEX IF EXISTS idx_summary_transaction_5m_number;
DROP INDEX IF EXISTS idx_summary_transaction_date_5m;

-- Remove scrape_5m_number from summary_bonus table
ALTER TABLE summary_bonus 
DROP COLUMN IF EXISTS scrape_5m_number;

DROP INDEX IF EXISTS idx_summary_bonus_5m_number;
DROP INDEX IF EXISTS idx_summary_bonus_date_5m;

-- Remove scrape_5m_number from summary_winlose table
ALTER TABLE summary_winlose 
DROP COLUMN IF EXISTS scrape_5m_number;

DROP INDEX IF EXISTS idx_summary_winlose_5m_number;
DROP INDEX IF EXISTS idx_summary_winlose_date_5m;

-- Remove scrape_5m_number from members table
ALTER TABLE members 
DROP COLUMN IF EXISTS scrape_5m_number;

DROP INDEX IF EXISTS idx_members_5m_number;
DROP INDEX IF EXISTS idx_members_date_5m;

-- Remove scrape_5m_number from betlist table
ALTER TABLE betlist 
DROP COLUMN IF EXISTS scrape_5m_number;

DROP INDEX IF EXISTS idx_betlist_5m_number;
DROP INDEX IF EXISTS idx_betlist_date_5m;

-- Success message
DO $$
BEGIN
  RAISE NOTICE 'Migration 008: Successfully removed scrape_5m_number from child tables';
  RAISE NOTICE 'The column remains in scrape_runs table for normalized design';
  RAISE NOTICE 'Query child tables by joining: JOIN scrape_runs ON scrape_run_id = run_id';
END $$;
