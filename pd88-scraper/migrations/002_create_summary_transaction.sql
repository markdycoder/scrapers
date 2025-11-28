-- Migration: Create summary_transaction table
-- Description: Stores transaction summary data from summary scraper
-- Created: 2025-10-09

CREATE TABLE IF NOT EXISTS summary_transaction (
  id SERIAL PRIMARY KEY,
  scrape_run_id VARCHAR(50) NOT NULL,
  scrape_date DATE NOT NULL,
  
  -- Transaction data from transactionSummary.rows[]
  transaction_type VARCHAR(50) NOT NULL,  -- Deposit, Withdrawal, Rebate, Adjustment, Bonus, etc.
  member_count VARCHAR(10),               -- Can be integer or "-" for non-member types
  transaction_count INTEGER NOT NULL DEFAULT 0,
  amount DECIMAL(15,5) NOT NULL DEFAULT 0,
  fee DECIMAL(15,5) NOT NULL DEFAULT 0,
  
  -- Metadata
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  -- Foreign key
  CONSTRAINT fk_summary_transaction_run FOREIGN KEY (scrape_run_id) 
    REFERENCES scrape_runs(run_id) ON DELETE CASCADE
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_summary_transaction_run ON summary_transaction(scrape_run_id);
CREATE INDEX IF NOT EXISTS idx_summary_transaction_date ON summary_transaction(scrape_date);
CREATE INDEX IF NOT EXISTS idx_summary_transaction_type ON summary_transaction(transaction_type);
CREATE INDEX IF NOT EXISTS idx_summary_transaction_date_type ON summary_transaction(scrape_date, transaction_type);

-- Comments
COMMENT ON TABLE summary_transaction IS 'Transaction summary data from summary scraper (deposits, withdrawals, etc.)';
COMMENT ON COLUMN summary_transaction.transaction_type IS 'Type: Deposit, Withdrawal, Rebate, Adjustment, Bonus, Agent Transfer, Agent Deduct, Commission, Member, Register';
COMMENT ON COLUMN summary_transaction.member_count IS 'Number of members (can be "-" for Member/Register types)';
