-- Migration: Add performance indexes for online_members table
-- Date: 2026-01-06
-- Description: Optimizes queries for duplicate detection and data retrieval

-- Index for duplicate detection query (getLastSavedRecords)
-- Query: SELECT * FROM online_members WHERE date_from = $1 ORDER BY loginat DESC LIMIT 2
CREATE INDEX IF NOT EXISTS idx_online_members_date_loginat 
ON online_members(date_from, loginat DESC);

-- Composite index for UNIQUE constraint and lookups
-- Speeds up ON CONFLICT checks and member activity queries
CREATE INDEX IF NOT EXISTS idx_online_members_lookup 
ON online_members(member_id, loginat, date_from);

-- Index for time-based queries (finding recent activity)
CREATE INDEX IF NOT EXISTS idx_online_members_scraped_at 
ON online_members(scraped_at DESC);

-- Index for member-specific queries
CREATE INDEX IF NOT EXISTS idx_online_members_member_id 
ON online_members(member_id, date_from DESC);

COMMENT ON INDEX idx_online_members_date_loginat IS 'Optimizes getLastSavedRecords() query for duplicate detection';
COMMENT ON INDEX idx_online_members_lookup IS 'Speeds up UNIQUE constraint checks and member lookups';
COMMENT ON INDEX idx_online_members_scraped_at IS 'Enables fast queries for recently scraped data';
COMMENT ON INDEX idx_online_members_member_id IS 'Optimizes member activity history queries';
