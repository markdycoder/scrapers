-- Migration: Create betlist_records table
-- Description: Stores casino betlist records with optimized schema for 300K+ daily records
-- Created: 2026-01-07

-- Drop table if exists (for development only - remove in production)
-- DROP TABLE IF EXISTS betlist_records CASCADE;

CREATE TABLE IF NOT EXISTS betlist_records (
    id BIGSERIAL PRIMARY KEY,
    
    -- Bet Identification (unique constraint)
    refno VARCHAR(100) NOT NULL,
    bet_datetime TIMESTAMP NOT NULL,
    
    -- Member Information
    username VARCHAR(255) NOT NULL,
    
    -- Provider Information
    vendor VARCHAR(100),
    provider VARCHAR(100),
    product VARCHAR(100),
    
    -- Game Information
    game_name VARCHAR(255),
    detail_url VARCHAR(500),
    
    -- Bet Details
    result VARCHAR(255),
    stake NUMERIC(15, 5) DEFAULT 0.00000,
    winloss NUMERIC(15, 5) DEFAULT 0.00000,
    valid_amount NUMERIC(15, 5) DEFAULT 0.00000,
    pshare NUMERIC(15, 10) DEFAULT 0.0000000000,
    pwin NUMERIC(15, 5) DEFAULT 0.00000,
    
    -- Query Metadata (for tracking and partitioning)
    date_from TIMESTAMP NOT NULL,
    date_to TIMESTAMP NOT NULL,
    
    -- System Fields
    scraped_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Raw data for reference (optional but useful)
    raw_data JSONB,
    
    -- CRITICAL: Unique constraint to prevent duplicates
    CONSTRAINT unique_betlist_record UNIQUE (refno, bet_datetime)
);

-- CRITICAL: Composite index for FAST duplicate checks during batch inserts
CREATE INDEX IF NOT EXISTS idx_betlist_lookup 
ON betlist_records(refno, bet_datetime);

-- Index for date range queries (for partition key in future)
CREATE INDEX IF NOT EXISTS idx_betlist_date_from 
ON betlist_records(date_from);

-- Index for username queries
CREATE INDEX IF NOT EXISTS idx_betlist_username 
ON betlist_records(username, bet_datetime DESC);

-- Index for bet_datetime queries (most common query pattern)
CREATE INDEX IF NOT EXISTS idx_betlist_bet_datetime 
ON betlist_records(bet_datetime DESC);

-- Index for provider filtering
CREATE INDEX IF NOT EXISTS idx_betlist_provider 
ON betlist_records(provider, bet_datetime DESC);

-- Index for product filtering
CREATE INDEX IF NOT EXISTS idx_betlist_product 
ON betlist_records(product, bet_datetime DESC);

-- Index for result filtering (Win/Lose queries)
CREATE INDEX IF NOT EXISTS idx_betlist_result 
ON betlist_records(result);

-- GIN index for JSONB data (for flexible queries on raw_data)
CREATE INDEX IF NOT EXISTS idx_betlist_raw_data 
ON betlist_records USING GIN (raw_data);

-- Index for scraped_at (for monitoring and gap detection)
CREATE INDEX IF NOT EXISTS idx_betlist_scraped_at 
ON betlist_records(scraped_at DESC);

-- Create a function to get the last scraped bet time (for gap detection)
CREATE OR REPLACE FUNCTION get_last_betlist_time()
RETURNS TIMESTAMP AS $$
BEGIN
    RETURN (
        SELECT MAX(bet_datetime) 
        FROM betlist_records 
        WHERE scraped_at > NOW() - INTERVAL '3 hours'
    );
END;
$$ LANGUAGE plpgsql;

-- Add comment for documentation
COMMENT ON TABLE betlist_records IS 'Stores casino betlist records with 300K+ daily volume. Uses batch inserts with ON CONFLICT DO NOTHING for duplicate prevention.';
COMMENT ON COLUMN betlist_records.refno IS 'Unique reference number from casino API';
COMMENT ON COLUMN betlist_records.bet_datetime IS 'Timestamp when bet was placed/settled';
COMMENT ON COLUMN betlist_records.date_from IS 'Start of the query time window (for tracking and future partitioning)';
COMMENT ON COLUMN betlist_records.date_to IS 'End of the query time window';
COMMENT ON CONSTRAINT unique_betlist_record ON betlist_records IS 'Prevents duplicate records - enforced at database level';

-- Display success message
DO $$
BEGIN
    RAISE NOTICE 'Migration 010: betlist_records table created successfully with optimized indexes';
    RAISE NOTICE 'Indexes created for: refno+datetime (duplicate check), date_from, username, datetime, provider, product, result';
    RAISE NOTICE 'Ready for 300K+ records/day with batch insert optimization';
END $$;
