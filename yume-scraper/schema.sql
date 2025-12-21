-- PostgreSQL Schema for Yume Agent Winloss Data
-- Run this to create the database schema

-- Create database (run as superuser if needed)
-- CREATE DATABASE yume_scraper;

-- Connect to database
-- \c yume_scraper

-- Create extension for UUID if needed
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Agent Winloss Table
CREATE TABLE IF NOT EXISTS agent_winloss (
    id BIGSERIAL PRIMARY KEY,
    
    -- Agent Information
    agent_id INTEGER NOT NULL,
    account TEXT NOT NULL,  -- Contains HTML, store as text
    account_name VARCHAR(255),  -- Extracted plain text name for easier querying
    
    -- Date Information
    date_from DATE NOT NULL,
    date_to DATE NOT NULL,
    
    -- Metrics
    register INTEGER DEFAULT 0,
    active INTEGER DEFAULT 0,
    currency VARCHAR(10) DEFAULT 'PHP',
    
    -- Financial Data (using NUMERIC for precision)
    adjustment NUMERIC(15, 5) DEFAULT 0.00000,
    deposit NUMERIC(15, 5) DEFAULT 0.00000,
    withdrawal NUMERIC(15, 5) DEFAULT 0.00000,
    stake NUMERIC(15, 5) DEFAULT 0.00000,
    validstake NUMERIC(15, 5) DEFAULT 0.00000,
    winloss NUMERIC(15, 5) DEFAULT 0.00000,
    
    -- Shares and Fees
    pshare NUMERIC(15, 6) DEFAULT 0.000000,
    gross NUMERIC(15, 5) DEFAULT 0.00000,
    system_fee NUMERIC(15, 4) DEFAULT 0.0000,
    referrer NUMERIC(15, 5) DEFAULT 0.00000,
    fee NUMERIC(15, 5) DEFAULT 0,
    bonus NUMERIC(15, 5) DEFAULT 0.00000,
    rebate NUMERIC(15, 5) DEFAULT 0.00000,
    
    -- Net Profit & Loss
    netpnl NUMERIC(15, 5) DEFAULT 0.00000,
    
    -- Commission Data
    rate NUMERIC(15, 7) DEFAULT 0.0000000,
    comm NUMERIC(15, 5) DEFAULT 0,
    upline_comm NUMERIC(15, 5) DEFAULT 0,
    subtotal NUMERIC(15, 5) DEFAULT 0,
    carryforward NUMERIC(15, 5) DEFAULT 0,
    
    -- Optional Fields
    agentrebate NUMERIC(15, 5),
    up_rate NUMERIC(15, 7),
    
    -- Metadata
    scraped_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Raw JSON for reference
    raw_data JSONB,
    
    -- Ensure unique entries per agent per date range
    CONSTRAINT unique_agent_date_range UNIQUE (agent_id, date_from, date_to, scraped_at)
);

-- Create indexes for common queries
CREATE INDEX IF NOT EXISTS idx_agent_winloss_agent_id ON agent_winloss(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_winloss_date_from ON agent_winloss(date_from);
CREATE INDEX IF NOT EXISTS idx_agent_winloss_date_to ON agent_winloss(date_to);
CREATE INDEX IF NOT EXISTS idx_agent_winloss_scraped_at ON agent_winloss(scraped_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_winloss_account_name ON agent_winloss(account_name);
CREATE INDEX IF NOT EXISTS idx_agent_winloss_netpnl ON agent_winloss(netpnl);

-- Create index on JSONB column for flexible querying
CREATE INDEX IF NOT EXISTS idx_agent_winloss_raw_data ON agent_winloss USING GIN (raw_data);

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create trigger to auto-update updated_at
CREATE TRIGGER update_agent_winloss_updated_at 
    BEFORE UPDATE ON agent_winloss
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Summary/Totals Table (for footer data)
CREATE TABLE IF NOT EXISTS agent_winloss_summary (
    id BIGSERIAL PRIMARY KEY,
    
    -- Date Information
    date_from DATE NOT NULL,
    date_to DATE NOT NULL,
    
    -- Summary Metrics
    total_agents INTEGER DEFAULT 0,
    register INTEGER DEFAULT 0,
    active INTEGER DEFAULT 0,
    
    -- Financial Summary
    adjustment NUMERIC(15, 5) DEFAULT 0,
    deposit NUMERIC(15, 5) DEFAULT 0,
    withdrawal NUMERIC(15, 5) DEFAULT 0,
    validstake NUMERIC(15, 5) DEFAULT 0,
    stake NUMERIC(15, 5) DEFAULT 0,
    winloss NUMERIC(15, 5) DEFAULT 0,
    gross NUMERIC(15, 5) DEFAULT 0,
    pshare NUMERIC(15, 6) DEFAULT 0,
    system_fee NUMERIC(15, 4) DEFAULT 0,
    referrer NUMERIC(15, 5) DEFAULT 0,
    fee NUMERIC(15, 5) DEFAULT 0,
    bonus NUMERIC(15, 5) DEFAULT 0,
    rebate NUMERIC(15, 5) DEFAULT 0,
    netpnl NUMERIC(15, 5) DEFAULT 0,
    comm NUMERIC(15, 5) DEFAULT 0,
    upline_comm NUMERIC(15, 5) DEFAULT 0,
    subtotal NUMERIC(15, 5) DEFAULT 0,
    carryforward NUMERIC(15, 5) DEFAULT 0,
    agentrebate NUMERIC(15, 5) DEFAULT 0,
    
    -- Metadata
    scraped_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    raw_data JSONB,
    
    -- Ensure unique entries per date range per scrape
    CONSTRAINT unique_summary_date_range UNIQUE (date_from, date_to, scraped_at)
);

-- Create indexes for summary table
CREATE INDEX IF NOT EXISTS idx_summary_date_from ON agent_winloss_summary(date_from);
CREATE INDEX IF NOT EXISTS idx_summary_date_to ON agent_winloss_summary(date_to);
CREATE INDEX IF NOT EXISTS idx_summary_scraped_at ON agent_winloss_summary(scraped_at DESC);

-- Create a view for the latest data per agent per date range
CREATE OR REPLACE VIEW latest_agent_winloss AS
SELECT DISTINCT ON (agent_id, date_from, date_to)
    *
FROM agent_winloss
ORDER BY agent_id, date_from, date_to, scraped_at DESC;

-- Create a view for daily agent performance
CREATE OR REPLACE VIEW daily_agent_performance AS
SELECT 
    agent_id,
    account_name,
    date_from,
    date_to,
    register,
    active,
    deposit,
    withdrawal,
    validstake,
    winloss,
    netpnl,
    scraped_at
FROM latest_agent_winloss
ORDER BY date_from DESC, netpnl DESC;

-- Grant permissions (adjust username as needed)
-- GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO your_username;
-- GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO your_username;

-- Comments for documentation
COMMENT ON TABLE agent_winloss IS 'Stores individual agent winloss records from Yume platform';
COMMENT ON TABLE agent_winloss_summary IS 'Stores aggregated summary/total data for each scrape';
COMMENT ON COLUMN agent_winloss.account IS 'Contains HTML with agent name and link';
COMMENT ON COLUMN agent_winloss.account_name IS 'Extracted plain text agent name for easier querying';
COMMENT ON COLUMN agent_winloss.raw_data IS 'Complete JSON object as received from API';
COMMENT ON COLUMN agent_winloss.scraped_at IS 'Timestamp when data was scraped (multiple entries per day possible)';
