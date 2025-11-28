-- Migration: Create summary_bonus table
-- Description: Stores bonus summary data from summary scraper
-- Created: 2025-10-09

CREATE TABLE IF NOT EXISTS summary_bonus (
  id SERIAL PRIMARY KEY,
  scrape_run_id VARCHAR(50) NOT NULL,
  scrape_date DATE NOT NULL,
  
  -- Bonus data from bonusSummary.rows[]
  bonus_code VARCHAR(100) NOT NULL,        -- e.g., "FTD20%", "TEST_BONUS"
  apply_count INTEGER NOT NULL DEFAULT 0,  -- Number of applications
  approved_count INTEGER NOT NULL DEFAULT 0, -- Number approved
  continue_count INTEGER NOT NULL DEFAULT 0, -- Number continuing
  amount DECIMAL(15,4) NOT NULL DEFAULT 0, -- Bonus amount (4 decimal places)
  
  -- Metadata
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  -- Foreign key
  CONSTRAINT fk_summary_bonus_run FOREIGN KEY (scrape_run_id) 
    REFERENCES scrape_runs(run_id) ON DELETE CASCADE
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_summary_bonus_run ON summary_bonus(scrape_run_id);
CREATE INDEX IF NOT EXISTS idx_summary_bonus_date ON summary_bonus(scrape_date);
CREATE INDEX IF NOT EXISTS idx_summary_bonus_code ON summary_bonus(bonus_code);
CREATE INDEX IF NOT EXISTS idx_summary_bonus_date_code ON summary_bonus(scrape_date, bonus_code);

-- Comments
COMMENT ON TABLE summary_bonus IS 'Bonus summary data from summary scraper';
COMMENT ON COLUMN summary_bonus.bonus_code IS 'Bonus code identifier (e.g., FTD20%, TEST_BONUS)';
COMMENT ON COLUMN summary_bonus.apply_count IS 'Number of bonus applications';
COMMENT ON COLUMN summary_bonus.approved_count IS 'Number of approved bonuses';
COMMENT ON COLUMN summary_bonus.continue_count IS 'Number of continuing bonuses';
