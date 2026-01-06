-- Migration: Create daily_winloss table
-- Date: 2026-01-06
-- Description: Stores daily win/loss report data from Yume platform

CREATE TABLE IF NOT EXISTS daily_winloss (
    id BIGSERIAL PRIMARY KEY,
    
    -- Date Information
    date DATE NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'PHP',
    
    -- User Metrics
    register INTEGER DEFAULT 0,
    active INTEGER DEFAULT 0,
    online INTEGER DEFAULT 0,
    
    -- Financial Data (using NUMERIC for precision)
    deposit NUMERIC(15, 4) DEFAULT 0.0000,
    withdraw NUMERIC(15, 4) DEFAULT 0.0000,
    bonus NUMERIC(15, 4) DEFAULT 0.0000,
    turnover NUMERIC(15, 5) DEFAULT 0.00000,
    winloss NUMERIC(15, 5) DEFAULT 0.00000,
    ngr NUMERIC(15, 5) DEFAULT 0.00000,
    
    -- Demo Account Data
    turnover_demo NUMERIC(15, 5) DEFAULT 0.00000,
    winloss_demo NUMERIC(15, 5) DEFAULT 0.00000,
    
    -- Status
    status TEXT,
    
    -- First Deposit Info (stored as text: "count / amount")
    firstdep TEXT,
    
    -- Raw API Response (full JSON for debugging/analysis)
    raw_data JSONB,
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    scraped_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_daily_winloss_date ON daily_winloss(date DESC);
CREATE INDEX IF NOT EXISTS idx_daily_winloss_scraped_at ON daily_winloss(scraped_at DESC);
CREATE INDEX IF NOT EXISTS idx_daily_winloss_currency ON daily_winloss(currency);

-- View for recent records
CREATE OR REPLACE VIEW recent_daily_winloss AS
SELECT 
    date,
    currency,
    register,
    active,
    online,
    deposit,
    withdraw,
    bonus,
    turnover,
    winloss,
    ngr,
    firstdep,
    scraped_at
FROM daily_winloss
ORDER BY date DESC
LIMIT 30;

-- View for current month
CREATE OR REPLACE VIEW current_month_daily_winloss AS
SELECT 
    date,
    currency,
    register,
    active,
    online,
    deposit,
    withdraw,
    bonus,
    turnover,
    winloss,
    ngr,
    firstdep,
    scraped_at
FROM daily_winloss
WHERE date >= DATE_TRUNC('month', CURRENT_DATE)
ORDER BY date DESC;

COMMENT ON TABLE daily_winloss IS 'Stores daily win/loss report data from Yume platform report/daily-winloss';
COMMENT ON COLUMN daily_winloss.date IS 'Report date (YYYY-MM-DD)';
COMMENT ON COLUMN daily_winloss.register IS 'Number of new registrations';
COMMENT ON COLUMN daily_winloss.active IS 'Number of active members';
COMMENT ON COLUMN daily_winloss.online IS 'Number of online members';
COMMENT ON COLUMN daily_winloss.deposit IS 'Total deposit amount';
COMMENT ON COLUMN daily_winloss.withdraw IS 'Total withdrawal amount (negative)';
COMMENT ON COLUMN daily_winloss.bonus IS 'Total bonus amount';
COMMENT ON COLUMN daily_winloss.turnover IS 'Total betting turnover';
COMMENT ON COLUMN daily_winloss.winloss IS 'Total win/loss amount';
COMMENT ON COLUMN daily_winloss.ngr IS 'Net Gaming Revenue';
COMMENT ON COLUMN daily_winloss.turnover_demo IS 'Demo account turnover';
COMMENT ON COLUMN daily_winloss.winloss_demo IS 'Demo account win/loss';
COMMENT ON COLUMN daily_winloss.status IS 'Report status HTML';
COMMENT ON COLUMN daily_winloss.firstdep IS 'First deposit info (count / amount)';
COMMENT ON COLUMN daily_winloss.raw_data IS 'Complete JSON object as received from API';
COMMENT ON COLUMN daily_winloss.scraped_at IS 'When this record was scraped';
