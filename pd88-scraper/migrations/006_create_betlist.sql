-- Migration: Create betlist table
-- Description: Stores individual bet transactions from betlist scraper
-- Created: 2025-10-09

CREATE TABLE IF NOT EXISTS betlist (
  id SERIAL PRIMARY KEY,
  scrape_run_id VARCHAR(50) NOT NULL,
  scrape_date DATE NOT NULL,
  
  -- Bet identification
  reference_number VARCHAR(100) NOT NULL,  -- Unique bet reference (refno)
  
  -- Provider information
  vendor VARCHAR(200) NOT NULL,            -- e.g., "FC / LV22 / HD/ PP (DEMO)"
  provider VARCHAR(200) NOT NULL,          -- e.g., "PRAGMATIC PLAY (DEMO)"
  product VARCHAR(100) NOT NULL,           -- e.g., "Live Casino", "Slots"
  
  -- Member information (parsed from HTML)
  member_username VARCHAR(100) NOT NULL,
  member_id INTEGER,                       -- Extracted from member detail URL
  member_url TEXT,                         -- Full URL to member detail page
  
  -- Bet details
  bet_datetime TIMESTAMP NOT NULL,         -- When the bet was placed
  game_name VARCHAR(200),                  -- Extracted from detail field (e.g., "Baccarat 1")
  detail_text TEXT,                        -- Raw detail text with HTML
  detail_url TEXT,                         -- URL to bet detail page
  
  -- Bet result
  result VARCHAR(50) NOT NULL,             -- "Win", "Loss", "Draw", etc. (cleaned)
  stake DECIMAL(15,5) NOT NULL DEFAULT 0,  -- Bet amount
  winloss DECIMAL(15,5) NOT NULL DEFAULT 0, -- Win/Loss amount (can be negative)
  valid_amount DECIMAL(15,5) NOT NULL DEFAULT 0, -- Valid bet amount
  pshare DECIMAL(15,10) NOT NULL DEFAULT 0, -- Partner share (10 decimal places)
  pwin DECIMAL(15,5) NOT NULL DEFAULT 0,   -- Partner win amount
  
  -- Metadata
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  -- Foreign key
  CONSTRAINT fk_betlist_run FOREIGN KEY (scrape_run_id) 
    REFERENCES scrape_runs(run_id) ON DELETE CASCADE
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_betlist_run ON betlist(scrape_run_id);
CREATE INDEX IF NOT EXISTS idx_betlist_date ON betlist(scrape_date);
CREATE INDEX IF NOT EXISTS idx_betlist_refno ON betlist(reference_number);
CREATE INDEX IF NOT EXISTS idx_betlist_username ON betlist(member_username);
CREATE INDEX IF NOT EXISTS idx_betlist_member_id ON betlist(member_id);
CREATE INDEX IF NOT EXISTS idx_betlist_datetime ON betlist(bet_datetime);
CREATE INDEX IF NOT EXISTS idx_betlist_date_username ON betlist(scrape_date, member_username);
CREATE INDEX IF NOT EXISTS idx_betlist_product ON betlist(product);
CREATE INDEX IF NOT EXISTS idx_betlist_provider ON betlist(provider);

-- Comments
COMMENT ON TABLE betlist IS 'Individual bet transactions from betlist scraper';
COMMENT ON COLUMN betlist.reference_number IS 'Unique bet reference number from the system';
COMMENT ON COLUMN betlist.member_username IS 'Member username (parsed from HTML link)';
COMMENT ON COLUMN betlist.member_id IS 'Member ID extracted from detail URL';
COMMENT ON COLUMN betlist.game_name IS 'Game name extracted from detail field (e.g., Baccarat 1)';
COMMENT ON COLUMN betlist.detail_text IS 'Raw detail text including HTML markup';
COMMENT ON COLUMN betlist.result IS 'Bet result (Win, Loss, Draw, etc.) with HTML tags removed';
