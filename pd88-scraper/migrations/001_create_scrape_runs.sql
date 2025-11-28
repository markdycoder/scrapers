-- Migration: Create scrape_runs table
-- Description: Tracks each scrape run for all scraper types (summary, member, betlist)
-- Created: 2025-10-09

CREATE TABLE IF NOT EXISTS scrape_runs (
  id SERIAL PRIMARY KEY,
  run_id VARCHAR(50) UNIQUE NOT NULL,
  scrape_type VARCHAR(20) NOT NULL CHECK (scrape_type IN ('summary', 'member', 'betlist')),
  scrape_date DATE NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'success', 'failed', 'partial')),
  
  -- File information
  json_filename VARCHAR(255),
  pdf_filename VARCHAR(255),
  folder_path TEXT,
  
  -- Backblaze B2 upload information
  b2_uploaded BOOLEAN DEFAULT FALSE,
  b2_prefix VARCHAR(500),
  
  -- Error tracking
  error_message TEXT,
  
  -- Timing information
  started_at TIMESTAMP NOT NULL,
  completed_at TIMESTAMP,
  
  -- Metadata
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_scrape_runs_run_id ON scrape_runs(run_id);
CREATE INDEX IF NOT EXISTS idx_scrape_runs_type ON scrape_runs(scrape_type);
CREATE INDEX IF NOT EXISTS idx_scrape_runs_date ON scrape_runs(scrape_date);
CREATE INDEX IF NOT EXISTS idx_scrape_runs_status ON scrape_runs(status);
CREATE INDEX IF NOT EXISTS idx_scrape_runs_type_date ON scrape_runs(scrape_type, scrape_date);

-- Comments
COMMENT ON TABLE scrape_runs IS 'Tracks all scrape runs across summary, member, and betlist scrapers';
COMMENT ON COLUMN scrape_runs.run_id IS 'Unique timestamp-based identifier for the run (e.g., 2025-10-09T01-58-55-199Z)';
COMMENT ON COLUMN scrape_runs.scrape_type IS 'Type of scraper: summary, member, or betlist';
COMMENT ON COLUMN scrape_runs.scrape_date IS 'Business date being scraped (not execution date)';
COMMENT ON COLUMN scrape_runs.status IS 'Run status: pending, success, failed, or partial';
