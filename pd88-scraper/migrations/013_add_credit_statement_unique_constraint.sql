-- Migration: Ensure unique constraint for credit statement transactions
-- Purpose: Prevent duplicate credit statement rows when scheduler re-fetches existing data

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'unique_credit_statement_transaction'
          AND conrelid = 'credit_statements'::regclass
    ) THEN
        ALTER TABLE credit_statements
        ADD CONSTRAINT unique_credit_statement_transaction
        UNIQUE (
            transaction_date,
            member_username,
            ledger_type,
            remark,
            credit,
            debit
        );
    END IF;
END $$;

DO $$
BEGIN
    RAISE NOTICE 'Migration 013: credit statement unique constraint verified/created.';
END $$;
