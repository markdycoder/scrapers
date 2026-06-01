-- Migration: Create summary_winlose table
-- Description: Stores win/loss summary data by product from summary scraper
-- Created: 2025-10-09

CREATE TABLE IF NOT EXISTS summary_winlose (
  id SERIAL PRIMARY KEY,
  scrape_run_id VARCHAR(50) NOT NULL,
  scrape_date DATE NOT NULL,
  
  -- Win/Loss data from winloseSummary.rows[]
  product VARCHAR(200) NOT NULL,           -- e.g., "TURBO GAMES", "LIVE CASINO"
  member_count INTEGER NOT NULL DEFAULT 0, -- Extracted from HTML link
  member_url TEXT,                         -- Full URL from the member link
  wager_count INTEGER NOT NULL DEFAULT 0,  -- Number of wagers
  stake DECIMAL(15,5) NOT NULL DEFAULT 0,  -- Total stake amount
  valid_amount DECIMAL(15,5) NOT NULL DEFAULT 0, -- Valid bet amount
  winloss DECIMAL(15,5) NOT NULL DEFAULT 0, -- Win/Loss amount (can be negative)
  pshare DECIMAL(15,10) NOT NULL DEFAULT 0, -- Partner share (10 decimal places)
  pwin DECIMAL(15,5) NOT NULL DEFAULT 0,   -- Partner win amount
  margin DECIMAL(15,10) NOT NULL DEFAULT 0, -- Margin percentage (high precision)
  
  -- Metadata
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  -- Foreign key
  CONSTRAINT fk_summary_winlose_run FOREIGN KEY (scrape_run_id) 
    REFERENCES scrape_runs(run_id) ON DELETE CASCADE
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_summary_winlose_run ON summary_winlose(scrape_run_id);
CREATE INDEX IF NOT EXISTS idx_summary_winlose_date ON summary_winlose(scrape_date);
CREATE INDEX IF NOT EXISTS idx_summary_winlose_product ON summary_winlose(product);
CREATE INDEX IF NOT EXISTS idx_summary_winlose_date_product ON summary_winlose(scrape_date, product);

-- Comments
COMMENT ON TABLE summary_winlose IS 'Win/Loss summary data by product from summary scraper';
COMMENT ON COLUMN summary_winlose.product IS 'Product name (e.g., TURBO GAMES, LIVE CASINO)';
COMMENT ON COLUMN summary_winlose.member_count IS 'Number of members (parsed from HTML link)';
COMMENT ON COLUMN summary_winlose.member_url IS 'URL to detailed member list for this product';
COMMENT ON COLUMN summary_winlose.wager_count IS 'Total number of wagers placed';
COMMENT ON COLUMN summary_winlose.margin IS 'Profit margin percentage';
