-- Migration: Create members table
-- Description: Stores member data and statistics from member scraper
-- Created: 2025-10-09

CREATE TABLE IF NOT EXISTS members (
  id SERIAL PRIMARY KEY,
  scrape_run_id VARCHAR(50) NOT NULL,
  scrape_date DATE NOT NULL,
  
  -- Member identification (parsed from HTML)
  username VARCHAR(100) NOT NULL,
  member_id INTEGER,                       -- Extracted from member detail URL
  member_url TEXT,                         -- Full URL to member detail page
  
  -- Member information
  email VARCHAR(255),                      -- Can be NULL
  currency VARCHAR(10) NOT NULL,           -- PHP, USD, etc.
  
  -- Transaction statistics (parsed from "count / amount" format)
  deposit_count INTEGER NOT NULL DEFAULT 0,
  deposit_amount DECIMAL(15,5) NOT NULL DEFAULT 0,
  withdraw_count INTEGER NOT NULL DEFAULT 0,
  withdraw_amount DECIMAL(15,5) NOT NULL DEFAULT 0,
  bonus_count INTEGER NOT NULL DEFAULT 0,
  bonus_amount DECIMAL(15,5) NOT NULL DEFAULT 0,
  rebate_count INTEGER NOT NULL DEFAULT 0,
  rebate_amount DECIMAL(15,5) NOT NULL DEFAULT 0,
  
  -- Gaming information
  vendor VARCHAR(200),                     -- Can be "All" or specific vendor
  product VARCHAR(200),                    -- Can be "All" or specific product
  stake DECIMAL(15,5) NOT NULL DEFAULT 0,  -- Total stake amount
  winloss DECIMAL(15,5) NOT NULL DEFAULT 0, -- Win/Loss amount (can be negative)
  
  -- Member timeline
  register_date TIMESTAMP NOT NULL,        -- Registration date
  last_login TIMESTAMP,                    -- Last login (can be NULL)
  last_deposit VARCHAR(100),               -- Last deposit info (raw format)
  
  -- Metadata
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  -- Foreign key
  CONSTRAINT fk_members_run FOREIGN KEY (scrape_run_id) 
    REFERENCES scrape_runs(run_id) ON DELETE CASCADE
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_members_run ON members(scrape_run_id);
CREATE INDEX IF NOT EXISTS idx_members_date ON members(scrape_date);
CREATE INDEX IF NOT EXISTS idx_members_username ON members(username);
CREATE INDEX IF NOT EXISTS idx_members_member_id ON members(member_id);
CREATE INDEX IF NOT EXISTS idx_members_date_username ON members(scrape_date, username);
CREATE INDEX IF NOT EXISTS idx_members_register ON members(register_date);

-- Comments
COMMENT ON TABLE members IS 'Member data and statistics from member scraper';
COMMENT ON COLUMN members.username IS 'Member username (parsed from HTML link)';
COMMENT ON COLUMN members.member_id IS 'Member ID extracted from detail URL';
COMMENT ON COLUMN members.deposit_count IS 'Number of deposits (parsed from "count / amount")';
COMMENT ON COLUMN members.deposit_amount IS 'Total deposit amount (parsed from "count / amount")';
COMMENT ON COLUMN members.last_deposit IS 'Last deposit information in raw format';
