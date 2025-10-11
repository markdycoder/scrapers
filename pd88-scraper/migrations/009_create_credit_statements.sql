-- Migration: Create credit_statements table
-- Description: Store credit statement/transaction records from system/website/statement endpoint
-- Scraper: credit-statement-scraper.js

-- Drop table if exists (for clean migrations)
DROP TABLE IF EXISTS credit_statements CASCADE;

-- Create credit_statements table
CREATE TABLE credit_statements (
    id SERIAL PRIMARY KEY,
    scrape_run_id VARCHAR(50) NOT NULL,
    scrape_date DATE NOT NULL,
    
    -- Transaction details
    transaction_date TIMESTAMP,
    transaction_type VARCHAR(100),
    agent VARCHAR(100),
    
    -- Member information (parsed from HTML account field)
    member_username VARCHAR(100),
    member_id INTEGER,
    member_url TEXT,
    account_html TEXT,
    
    -- Amounts (using DECIMAL(15,5) to match API precision)
    credit DECIMAL(15, 5),
    debit DECIMAL(15, 5),
    balance DECIMAL(15, 5),
    
    -- Additional transaction info
    remark TEXT,
    ledger_type VARCHAR(200),
    bank_account VARCHAR(100),
    operated_by VARCHAR(100),
    is_rollback BOOLEAN DEFAULT FALSE,
    is_rollback_html TEXT,
    
    -- Audit fields
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key to scrape_runs
    CONSTRAINT fk_credit_statement_scrape_run 
        FOREIGN KEY (scrape_run_id) 
        REFERENCES scrape_runs(run_id) 
        ON DELETE CASCADE
);

-- Create indexes for common queries
CREATE INDEX idx_credit_statement_scrape_run_id ON credit_statements(scrape_run_id);
CREATE INDEX idx_credit_statement_scrape_date ON credit_statements(scrape_date);
CREATE INDEX idx_credit_statement_member_username ON credit_statements(member_username);
CREATE INDEX idx_credit_statement_member_id ON credit_statements(member_id);
CREATE INDEX idx_credit_statement_agent ON credit_statements(agent);
CREATE INDEX idx_credit_statement_type ON credit_statements(transaction_type);
CREATE INDEX idx_credit_statement_transaction_date ON credit_statements(transaction_date);
CREATE INDEX idx_credit_statement_ledger_type ON credit_statements(ledger_type);

-- Composite indexes for common query patterns
CREATE INDEX idx_credit_statement_date_type ON credit_statements(scrape_date, transaction_type);
CREATE INDEX idx_credit_statement_date_member ON credit_statements(scrape_date, member_username);

-- Add table comment
COMMENT ON TABLE credit_statements IS 'Credit statement/transaction records from PD888 system website statement';

-- Add column comments
COMMENT ON COLUMN credit_statements.scrape_run_id IS 'Reference to scrape_runs.run_id';
COMMENT ON COLUMN credit_statements.scrape_date IS 'Date of the scrape (YYYY-MM-DD)';
COMMENT ON COLUMN credit_statements.transaction_date IS 'Transaction timestamp from system (date field in API)';
COMMENT ON COLUMN credit_statements.transaction_type IS 'Type field from API (often empty)';
COMMENT ON COLUMN credit_statements.agent IS 'Agent name or identifier';
COMMENT ON COLUMN credit_statements.member_username IS 'Member username extracted from account HTML link';
COMMENT ON COLUMN credit_statements.member_id IS 'Member ID extracted from account HTML link';
COMMENT ON COLUMN credit_statements.member_url IS 'Member detail URL extracted from account HTML link';
COMMENT ON COLUMN credit_statements.account_html IS 'Raw HTML from account field';
COMMENT ON COLUMN credit_statements.credit IS 'Credit amount (positive values)';
COMMENT ON COLUMN credit_statements.debit IS 'Debit amount (negative values)';
COMMENT ON COLUMN credit_statements.balance IS 'Balance after transaction';
COMMENT ON COLUMN credit_statements.remark IS 'Transaction remark (e.g., "Approved Withdrawal #2690")';
COMMENT ON COLUMN credit_statements.ledger_type IS 'Ledger type (e.g., "Withdrawal[PAYMAYA - 4]", "Deposit[GOLDPAY - PAYM]")';
COMMENT ON COLUMN credit_statements.bank_account IS 'Bank account or payment method';
COMMENT ON COLUMN credit_statements.operated_by IS 'User who operated the transaction';
COMMENT ON COLUMN credit_statements.is_rollback IS 'Boolean indicating if transaction can be rolled back';
COMMENT ON COLUMN credit_statements.is_rollback_html IS 'Raw HTML from is_rollback field';

-- Success message
DO $$
BEGIN
    RAISE NOTICE 'Migration 009: credit_statements table created successfully';
END $$;
