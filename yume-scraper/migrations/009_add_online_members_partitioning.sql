-- Migration: Add table partitioning for online_members
-- Date: 2026-01-06
-- Description: Implements monthly partitioning for efficient data management and fast queries
--
-- Benefits:
-- - Fast queries: Only scan relevant month's data
-- - Easy maintenance: Drop old partitions instead of DELETE
-- - Better performance: Smaller indexes per partition
--
-- IMPORTANT: This migration requires manual execution in specific order
-- 1. Create new partitioned table
-- 2. Migrate existing data
-- 3. Rename tables
-- 4. Create future partitions

-- ============================================
-- STEP 1: Create Partitioned Table
-- ============================================

-- Create new partitioned table (using _new suffix temporarily)
CREATE TABLE IF NOT EXISTS online_members_new (
    id BIGSERIAL,
    
    -- Member Information
    member_id INTEGER NOT NULL,
    account TEXT NOT NULL,
    username VARCHAR(255),
    fullname VARCHAR(255),
    
    -- Activity Details
    loginat TIMESTAMP NOT NULL,
    location TEXT,
    ip_address VARCHAR(50),
    city VARCHAR(255),
    device VARCHAR(100),
    
    -- Count Information
    count INTEGER DEFAULT 0,
    count_html TEXT,
    
    -- Date Range (for querying)
    date_from TIMESTAMP NOT NULL,
    date_to TIMESTAMP NOT NULL,
    
    -- Raw API Response
    raw_data JSONB,
    
    -- Metadata
    scraped_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Composite primary key including partition key
    PRIMARY KEY (id, date_from),
    
    -- Unique constraint to prevent duplicates
    UNIQUE (member_id, loginat, date_from)
) PARTITION BY RANGE (date_from);

-- ============================================
-- STEP 2: Create Initial Partitions
-- ============================================

-- January 2026
CREATE TABLE IF NOT EXISTS online_members_2026_01 
PARTITION OF online_members_new
FOR VALUES FROM ('2026-01-01 00:00:00') TO ('2026-02-01 00:00:00');

-- February 2026
CREATE TABLE IF NOT EXISTS online_members_2026_02 
PARTITION OF online_members_new
FOR VALUES FROM ('2026-02-01 00:00:00') TO ('2026-03-01 00:00:00');

-- March 2026
CREATE TABLE IF NOT EXISTS online_members_2026_03 
PARTITION OF online_members_new
FOR VALUES FROM ('2026-03-01 00:00:00') TO ('2026-04-01 00:00:00');

-- April 2026
CREATE TABLE IF NOT EXISTS online_members_2026_04 
PARTITION OF online_members_new
FOR VALUES FROM ('2026-04-01 00:00:00') TO ('2026-05-01 00:00:00');

-- May 2026
CREATE TABLE IF NOT EXISTS online_members_2026_05 
PARTITION OF online_members_new
FOR VALUES FROM ('2026-05-01 00:00:00') TO ('2026-06-01 00:00:00');

-- June 2026
CREATE TABLE IF NOT EXISTS online_members_2026_06 
PARTITION OF online_members_new
FOR VALUES FROM ('2026-06-01 00:00:00') TO ('2026-07-01 00:00:00');

-- ============================================
-- STEP 3: Create Indexes on Partitioned Table
-- ============================================

-- Indexes will be created on each partition automatically
CREATE INDEX IF NOT EXISTS idx_online_members_new_date_loginat 
ON online_members_new(date_from, loginat DESC);

CREATE INDEX IF NOT EXISTS idx_online_members_new_lookup 
ON online_members_new(member_id, loginat, date_from);

CREATE INDEX IF NOT EXISTS idx_online_members_new_scraped_at 
ON online_members_new(scraped_at DESC);

CREATE INDEX IF NOT EXISTS idx_online_members_new_member_id 
ON online_members_new(member_id, date_from DESC);

-- ============================================
-- STEP 4: Migration Instructions
-- ============================================

-- MANUAL STEPS (run these after creating partitioned table):
-- 
-- 1. Migrate existing data:
--    INSERT INTO online_members_new 
--    SELECT * FROM online_members;
--
-- 2. Verify data migrated correctly:
--    SELECT COUNT(*) FROM online_members;       -- Old table
--    SELECT COUNT(*) FROM online_members_new;   -- New table (should match)
--
-- 3. Rename tables (swap old and new):
--    ALTER TABLE online_members RENAME TO online_members_old;
--    ALTER TABLE online_members_new RENAME TO online_members;
--
-- 4. Update views to use new table:
--    DROP VIEW IF EXISTS latest_online_members;
--    DROP VIEW IF EXISTS today_online_members;
--    -- Recreate views from schema.sql
--
-- 5. Drop old table after verification:
--    DROP TABLE online_members_old;
--
-- 6. Create monthly cron job to add future partitions:
--    -- Add this to your maintenance script:
--    -- CREATE TABLE online_members_YYYY_MM 
--    -- PARTITION OF online_members
--    -- FOR VALUES FROM ('YYYY-MM-01') TO ('YYYY-MM+1-01');

-- ============================================
-- STEP 5: Automatic Partition Creation Function
-- ============================================

-- Function to create next month's partition
CREATE OR REPLACE FUNCTION create_next_month_partition()
RETURNS void AS $$
DECLARE
    next_month_start DATE;
    next_month_end DATE;
    partition_name TEXT;
BEGIN
    -- Calculate next month
    next_month_start := DATE_TRUNC('month', CURRENT_DATE + INTERVAL '1 month');
    next_month_end := next_month_start + INTERVAL '1 month';
    
    -- Generate partition name
    partition_name := 'online_members_' || TO_CHAR(next_month_start, 'YYYY_MM');
    
    -- Create partition if not exists
    EXECUTE format(
        'CREATE TABLE IF NOT EXISTS %I PARTITION OF online_members FOR VALUES FROM (%L) TO (%L)',
        partition_name,
        next_month_start,
        next_month_end
    );
    
    RAISE NOTICE 'Created partition: %', partition_name;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- STEP 6: Partition Maintenance Function
-- ============================================

-- Function to drop partitions older than N months
CREATE OR REPLACE FUNCTION drop_old_partitions(months_to_keep INTEGER DEFAULT 3)
RETURNS void AS $$
DECLARE
    partition_record RECORD;
    cutoff_date DATE;
BEGIN
    cutoff_date := DATE_TRUNC('month', CURRENT_DATE - (months_to_keep || ' months')::INTERVAL);
    
    FOR partition_record IN 
        SELECT tablename 
        FROM pg_tables 
        WHERE tablename LIKE 'online_members_20%'
        AND schemaname = 'public'
    LOOP
        -- Extract year and month from partition name
        DECLARE
            partition_date DATE;
        BEGIN
            partition_date := TO_DATE(
                SUBSTRING(partition_record.tablename FROM 16 FOR 7),
                'YYYY_MM'
            );
            
            IF partition_date < cutoff_date THEN
                EXECUTE format('DROP TABLE IF EXISTS %I', partition_record.tablename);
                RAISE NOTICE 'Dropped old partition: %', partition_record.tablename;
            END IF;
        END;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- USAGE EXAMPLES
-- ============================================

-- Create next month's partition (run monthly):
-- SELECT create_next_month_partition();

-- Drop partitions older than 3 months:
-- SELECT drop_old_partitions(3);

-- List all partitions:
-- SELECT tablename FROM pg_tables 
-- WHERE tablename LIKE 'online_members_20%' 
-- ORDER BY tablename;

COMMENT ON TABLE online_members_new IS 'Partitioned version of online_members table for better performance';
COMMENT ON FUNCTION create_next_month_partition IS 'Creates partition for next month - run on 1st of each month';
COMMENT ON FUNCTION drop_old_partitions IS 'Drops partitions older than specified months - for data retention management';
