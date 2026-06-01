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

-- Create last_updated_at trigger function
CREATE OR REPLACE FUNCTION update_last_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.last_updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create trigger to auto-update updated_at
DROP TRIGGER IF EXISTS update_agent_winloss_updated_at ON agent_winloss;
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

-- Summary Table (Combined Transaction & Winlose Data)
CREATE TABLE IF NOT EXISTS summary (
    id BIGSERIAL PRIMARY KEY,
    
    -- Date Information
    date_from DATE NOT NULL,
    date_to DATE NOT NULL,
    
    -- Winlose Metrics
    winloss NUMERIC(15, 5) DEFAULT 0.00000,
    valid NUMERIC(15, 5) DEFAULT 0.00000,
    
    -- Member Metrics
    register INTEGER DEFAULT 0,
    onlineMember INTEGER DEFAULT 0,
    activePlayer INTEGER DEFAULT 0,
    memberCount INTEGER DEFAULT 0,
    
    -- Deposit Metrics
    depositMember INTEGER DEFAULT 0,
    depositCount INTEGER DEFAULT 0,
    depositAmount NUMERIC(15, 5) DEFAULT 0.00000,
    
    -- Withdrawal Metrics
    withdrawMember INTEGER DEFAULT 0,
    withdrawCount INTEGER DEFAULT 0,
    withdrawAmount NUMERIC(15, 5) DEFAULT 0.00000,
    
    -- Bonus Metrics
    bonusMember INTEGER DEFAULT 0,
    bonusCount INTEGER DEFAULT 0,
    bonusAmount NUMERIC(15, 5) DEFAULT 0.00000,
    
    -- Adjustment Metrics
    adjustmentMember INTEGER DEFAULT 0,
    adjustmentCount INTEGER DEFAULT 0,
    adjustmentAmount NUMERIC(15, 5) DEFAULT 0.00000,
    
    -- Metadata
    scraped_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Raw JSON for reference
    raw_data JSONB,
    
    -- Ensure unique entries per date range per scrape
    CONSTRAINT unique_summary_combined_date_range UNIQUE (date_from, date_to, scraped_at)
);

-- Create indexes for summary table
CREATE INDEX IF NOT EXISTS idx_summary_date_from ON summary(date_from);
CREATE INDEX IF NOT EXISTS idx_summary_date_to ON summary(date_to);
CREATE INDEX IF NOT EXISTS idx_summary_scraped_at ON summary(scraped_at DESC);
CREATE INDEX IF NOT EXISTS idx_summary_winloss ON summary(winloss);
CREATE INDEX IF NOT EXISTS idx_summary_active_player ON summary(activePlayer);
CREATE INDEX IF NOT EXISTS idx_summary_member_count ON summary(memberCount);

-- Create index on JSONB column for flexible querying
CREATE INDEX IF NOT EXISTS idx_summary_raw_data ON summary USING GIN (raw_data);

-- Create updated_at trigger for summary table
DROP TRIGGER IF EXISTS update_summary_updated_at ON summary;
CREATE TRIGGER update_summary_updated_at 
    BEFORE UPDATE ON summary
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Create a view for the latest summary data
CREATE OR REPLACE VIEW latest_summary AS
SELECT DISTINCT ON (date_from, date_to)
    *
FROM summary
ORDER BY date_from, date_to, scraped_at DESC;

-- Create a view for daily summary trends
CREATE OR REPLACE VIEW daily_summary_trends AS
SELECT 
    date_from,
    date_to,
    winloss,
    valid,
    register,
    activePlayer,
    memberCount,
    depositAmount,
    withdrawAmount,
    depositAmount + withdrawAmount as net_cashflow,
    scraped_at
FROM latest_summary
ORDER BY date_from DESC;

-- Member Banks Table
CREATE TABLE IF NOT EXISTS member_banks (
    id BIGSERIAL PRIMARY KEY,
    
    -- Bank Record ID from API
    bank_id INTEGER NOT NULL UNIQUE,
    
    -- Member Information
    username VARCHAR(255) NOT NULL,
    
    -- Account Information
    account_no TEXT NOT NULL,  -- Contains HTML, store as text
    account_no_plain VARCHAR(50),  -- Extracted plain number
    account_name VARCHAR(255) NOT NULL,
    
    -- Bank Details
    bank VARCHAR(100) NOT NULL,
    bsb VARCHAR(50),
    pay_id VARCHAR(100),
    qr TEXT,
    
    -- Status
    status VARCHAR(50) NOT NULL,
    
    -- Timestamps from API
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE,
    
    -- Scraper Metadata
    scraped_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Raw JSON for reference
    raw_data JSONB
);

-- Create indexes for member_banks
CREATE INDEX IF NOT EXISTS idx_member_banks_bank_id ON member_banks(bank_id);
CREATE INDEX IF NOT EXISTS idx_member_banks_username ON member_banks(username);
CREATE INDEX IF NOT EXISTS idx_member_banks_account_name ON member_banks(account_name);
CREATE INDEX IF NOT EXISTS idx_member_banks_bank ON member_banks(bank);
CREATE INDEX IF NOT EXISTS idx_member_banks_status ON member_banks(status);
CREATE INDEX IF NOT EXISTS idx_member_banks_created_at ON member_banks(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_member_banks_scraped_at ON member_banks(scraped_at DESC);
CREATE INDEX IF NOT EXISTS idx_member_banks_raw_data ON member_banks USING GIN (raw_data);

-- Create trigger to auto-update last_updated_at
DROP TRIGGER IF EXISTS update_member_banks_updated_at ON member_banks;
CREATE TRIGGER update_member_banks_updated_at 
    BEFORE UPDATE ON member_banks
    FOR EACH ROW
    EXECUTE FUNCTION update_last_updated_at_column();

-- View for latest member banks data
CREATE OR REPLACE VIEW latest_member_banks AS
SELECT DISTINCT ON (bank_id)
    bank_id,
    username,
    account_no_plain,
    account_name,
    bank,
    status,
    created_at,
    updated_at,
    scraped_at
FROM member_banks
ORDER BY bank_id, scraped_at DESC;

-- Online Members Table
CREATE TABLE IF NOT EXISTS online_members (
    id BIGSERIAL PRIMARY KEY,
    
    -- Member ID extracted from API
    member_id INTEGER NOT NULL,
    
    -- Member Information
    account TEXT NOT NULL,  -- Contains HTML with member link
    username VARCHAR(255) NOT NULL,
    fullname VARCHAR(255),
    
    -- Login Information
    loginat TIMESTAMP WITH TIME ZONE NOT NULL,
    
    -- Location Details
    location TEXT,  -- Contains IP and city
    ip_address VARCHAR(100),
    city VARCHAR(255),
    
    -- Device Information
    device VARCHAR(50),
    
    -- Activity Count
    count INTEGER DEFAULT 0,
    count_html TEXT,  -- Contains HTML link
    
    -- Date Range (from payload)
    date_from TIMESTAMP WITH TIME ZONE NOT NULL,
    date_to TIMESTAMP WITH TIME ZONE NOT NULL,
    
    -- Scraper Metadata
    scraped_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Raw JSON for reference
    raw_data JSONB,
    
    -- Unique constraint: member + loginat + date range
    CONSTRAINT unique_online_member UNIQUE (member_id, loginat, date_from)
);

-- Create indexes for online_members
CREATE INDEX IF NOT EXISTS idx_online_members_member_id ON online_members(member_id);
CREATE INDEX IF NOT EXISTS idx_online_members_username ON online_members(username);
CREATE INDEX IF NOT EXISTS idx_online_members_loginat ON online_members(loginat DESC);
CREATE INDEX IF NOT EXISTS idx_online_members_date_from ON online_members(date_from);
CREATE INDEX IF NOT EXISTS idx_online_members_city ON online_members(city);
CREATE INDEX IF NOT EXISTS idx_online_members_device ON online_members(device);
CREATE INDEX IF NOT EXISTS idx_online_members_scraped_at ON online_members(scraped_at DESC);
CREATE INDEX IF NOT EXISTS idx_online_members_raw_data ON online_members USING GIN (raw_data);

-- Performance indexes for duplicate detection and minute-by-minute scraping
CREATE INDEX IF NOT EXISTS idx_online_members_date_loginat ON online_members(date_from, loginat DESC);
CREATE INDEX IF NOT EXISTS idx_online_members_lookup ON online_members(member_id, loginat, date_from);
CREATE INDEX IF NOT EXISTS idx_online_members_member_activity ON online_members(member_id, date_from DESC);

-- Create trigger to auto-update last_updated_at
DROP TRIGGER IF EXISTS update_online_members_updated_at ON online_members;
CREATE TRIGGER update_online_members_updated_at 
    BEFORE UPDATE ON online_members
    FOR EACH ROW
    EXECUTE FUNCTION update_last_updated_at_column();

-- View for latest online members data (most recent per member per day)
CREATE OR REPLACE VIEW latest_online_members AS
SELECT DISTINCT ON (member_id, date_from)
    member_id,
    username,
    fullname,
    loginat,
    city,
    device,
    count,
    date_from,
    scraped_at
FROM online_members
ORDER BY member_id, date_from, loginat DESC;

-- View for today's online members
CREATE OR REPLACE VIEW today_online_members AS
SELECT 
    member_id,
    username,
    fullname,
    loginat,
    city,
    device,
    count,
    scraped_at
FROM online_members
WHERE date_from >= CURRENT_DATE
  AND date_from < CURRENT_DATE + INTERVAL '1 day'
ORDER BY loginat DESC;

-- Comments for documentation
COMMENT ON TABLE agent_winloss IS 'Stores individual agent winloss records from Yume platform';
COMMENT ON TABLE agent_winloss_summary IS 'Stores aggregated summary/total data for each scrape';
COMMENT ON TABLE summary IS 'Stores combined transaction and winlose summary data from daily reports';
COMMENT ON TABLE member_banks IS 'Stores member bank account information from Yume platform';
COMMENT ON TABLE online_members IS 'Stores hourly snapshots of online member activity from Yume platform';
COMMENT ON COLUMN agent_winloss.account IS 'Contains HTML with agent name and link';
COMMENT ON COLUMN agent_winloss.account_name IS 'Extracted plain text agent name for easier querying';
COMMENT ON COLUMN agent_winloss.raw_data IS 'Complete JSON object as received from API';
COMMENT ON COLUMN agent_winloss.scraped_at IS 'Timestamp when data was scraped (multiple entries per day possible)';
COMMENT ON COLUMN summary.winloss IS 'Total winloss from all products (from winlose footer)';
COMMENT ON COLUMN summary.valid IS 'Total valid stake from all products (from winlose footer)';
COMMENT ON COLUMN summary.activePlayer IS 'Number of active players (from winlose footer member count)';
COMMENT ON COLUMN summary.raw_data IS 'Complete JSON object with all summary data';
COMMENT ON COLUMN member_banks.account_no IS 'Contains HTML with account number and link';
COMMENT ON COLUMN member_banks.account_no_plain IS 'Extracted plain account number for easier querying';
COMMENT ON COLUMN member_banks.bank_id IS 'Unique bank record ID from API (used for deduplication)';
COMMENT ON COLUMN member_banks.raw_data IS 'Complete JSON object as received from API';
COMMENT ON COLUMN online_members.account IS 'Contains HTML with member account link';
COMMENT ON COLUMN online_members.member_id IS 'Unique member ID extracted from account HTML';
COMMENT ON COLUMN online_members.loginat IS 'Timestamp when member logged in';
COMMENT ON COLUMN online_members.location IS 'Full location string with IP and city';
COMMENT ON COLUMN online_members.date_from IS 'Start of monitoring period (00:00:00)';
COMMENT ON COLUMN online_members.date_to IS 'End of monitoring period (23:59:59)';
COMMENT ON COLUMN online_members.raw_data IS 'Complete JSON object as received from API';

-- Member Inquiry Table
CREATE TABLE IF NOT EXISTS member_inquiry (
    id BIGSERIAL PRIMARY KEY,
    
    -- Member ID from API
    account_id INTEGER NOT NULL,
    member_id INTEGER,  -- Extracted from HTML
    
    -- Member Information
    account TEXT NOT NULL,  -- Contains HTML with member link
    username VARCHAR(255) NOT NULL,
    fullname VARCHAR(255),
    uid BIGINT,
    mobile VARCHAR(50),
    
    -- Agent & Marketing
    agent VARCHAR(255),
    channel VARCHAR(100),
    campaign VARCHAR(100),
    domains VARCHAR(255),
    
    -- Financial Information
    currency VARCHAR(10),
    balance NUMERIC(15, 2) DEFAULT 0.00,
    deposit_count INTEGER DEFAULT 0,
    deposit_amount NUMERIC(15, 2) DEFAULT 0.00,
    withdraw_count INTEGER DEFAULT 0,
    withdraw_amount NUMERIC(15, 2) DEFAULT 0.00,
    bonus TEXT,  -- Contains "count / amount" format
    lastdeposit VARCHAR(50),
    
    -- Account Status & Dates
    status TEXT,  -- Contains HTML badge
    status_text VARCHAR(50),  -- Extracted plain text
    birthday VARCHAR(50),
    register TIMESTAMP WITH TIME ZONE,
    lastlogin TIMESTAMP WITH TIME ZONE,
    
    -- Location Details
    ip TEXT,  -- Contains IP and city
    ip_address VARCHAR(100),
    city VARCHAR(255),
    
    -- Date Range (from payload)
    created_from DATE NOT NULL,
    created_to DATE NOT NULL,
    
    -- Scraper Metadata
    scraped_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Raw JSON for reference
    raw_data JSONB,
    
    -- Unique constraint: account_id + register date + created_from
    CONSTRAINT unique_member_inquiry UNIQUE (account_id, register, created_from)
);

-- Create indexes for member_inquiry
CREATE INDEX IF NOT EXISTS idx_member_inquiry_account_id ON member_inquiry(account_id);
CREATE INDEX IF NOT EXISTS idx_member_inquiry_member_id ON member_inquiry(member_id);
CREATE INDEX IF NOT EXISTS idx_member_inquiry_username ON member_inquiry(username);
CREATE INDEX IF NOT EXISTS idx_member_inquiry_uid ON member_inquiry(uid);
CREATE INDEX IF NOT EXISTS idx_member_inquiry_register ON member_inquiry(register DESC);
CREATE INDEX IF NOT EXISTS idx_member_inquiry_lastlogin ON member_inquiry(lastlogin DESC);
CREATE INDEX IF NOT EXISTS idx_member_inquiry_created_from ON member_inquiry(created_from);
CREATE INDEX IF NOT EXISTS idx_member_inquiry_city ON member_inquiry(city);
CREATE INDEX IF NOT EXISTS idx_member_inquiry_status_text ON member_inquiry(status_text);
CREATE INDEX IF NOT EXISTS idx_member_inquiry_channel ON member_inquiry(channel);
CREATE INDEX IF NOT EXISTS idx_member_inquiry_campaign ON member_inquiry(campaign);
CREATE INDEX IF NOT EXISTS idx_member_inquiry_scraped_at ON member_inquiry(scraped_at DESC);
CREATE INDEX IF NOT EXISTS idx_member_inquiry_raw_data ON member_inquiry USING GIN (raw_data);

-- View for latest member inquiry data (most recent per member per day)
CREATE OR REPLACE VIEW latest_member_inquiry AS
SELECT DISTINCT ON (account_id, created_from)
    account_id,
    member_id,
    username,
    fullname,
    uid,
    mobile,
    balance,
    deposit_count,
    deposit_amount,
    withdraw_count,
    withdraw_amount,
    status_text,
    register,
    lastlogin,
    city,
    created_from,
    scraped_at
FROM member_inquiry
ORDER BY account_id, created_from, register DESC;

-- View for today's member inquiry
CREATE OR REPLACE VIEW today_member_inquiry AS
SELECT 
    account_id,
    member_id,
    username,
    fullname,
    uid,
    mobile,
    balance,
    deposit_count,
    deposit_amount,
    status_text,
    register,
    lastlogin,
    city,
    scraped_at
FROM member_inquiry
WHERE created_from = CURRENT_DATE
ORDER BY register DESC;

COMMENT ON TABLE member_inquiry IS 'Stores member inquiry data from Yume platform member search';
COMMENT ON COLUMN member_inquiry.account IS 'Contains HTML with member account link';
COMMENT ON COLUMN member_inquiry.account_id IS 'Unique account ID from API';
COMMENT ON COLUMN member_inquiry.member_id IS 'Member ID extracted from account HTML';
COMMENT ON COLUMN member_inquiry.uid IS 'Unique identifier from Yume system';
COMMENT ON COLUMN member_inquiry.register IS 'Member registration timestamp';
COMMENT ON COLUMN member_inquiry.lastlogin IS 'Last login timestamp';
COMMENT ON COLUMN member_inquiry.ip IS 'Full IP string with city';
COMMENT ON COLUMN member_inquiry.created_from IS 'Start of search period (YYYY-MM-DD)';
COMMENT ON COLUMN member_inquiry.created_to IS 'End of search period (YYYY-MM-DD)';
COMMENT ON COLUMN member_inquiry.raw_data IS 'Complete JSON object as received from API';

-- ============================================
-- Daily Win/Loss Table
-- ============================================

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
