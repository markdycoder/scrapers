-- Migration: Run all migrations
-- Description: Master script to run all migrations in order
-- Created: 2025-10-09
-- Usage: psql -U username -d database_name -f run_all_migrations.sql

\echo '========================================='
\echo 'Running PostgreSQL Migrations'
\echo 'Database: ' :DBNAME
\echo 'User: ' :USER
\echo '========================================='
\echo ''

-- Enable timing
\timing on

-- Show verbose output
\set ON_ERROR_STOP on

-- Run migrations in order
\echo '>>> Running migration 001: scrape_runs table'
\i 001_create_scrape_runs.sql
\echo ''

\echo '>>> Running migration 002: summary_transaction table'
\i 002_create_summary_transaction.sql
\echo ''

\echo '>>> Running migration 003: summary_bonus table'
\i 003_create_summary_bonus.sql
\echo ''

\echo '>>> Running migration 004: summary_winlose table'
\i 004_create_summary_winlose.sql
\echo ''

\echo '>>> Running migration 005: members table'
\i 005_create_members.sql
\echo ''

\echo '>>> Running migration 006: betlist table'
\i 006_create_betlist.sql
\echo ''

\echo '>>> Running migration 009: credit_statements table'
\i 009_create_credit_statements.sql
\echo ''

\echo '>>> Running migration 010: add credit-statement to scrape_type'
\i 010_add_credit_statement_to_scrape_type.sql
\echo ''

\echo '>>> Running migration 011: add unique constraint to betlist'
\i 011_add_betlist_unique_constraint.sql
\echo ''

\echo '>>> Running migration 013: ensure credit statement unique constraint'
\i 013_add_credit_statement_unique_constraint.sql
\echo ''

\echo '========================================='
\echo 'All migrations completed successfully!'
\echo '========================================='
\echo ''

-- Display table information
\echo 'Created tables:'
SELECT schemaname, tablename, tableowner 
FROM pg_tables 
WHERE schemaname = 'public' 
ORDER BY tablename;

\echo ''
\echo 'Table row counts:'
SELECT 
  'scrape_runs' as table_name, COUNT(*) as row_count FROM scrape_runs
UNION ALL
SELECT 'summary_transaction', COUNT(*) FROM summary_transaction
UNION ALL
SELECT 'summary_bonus', COUNT(*) FROM summary_bonus
UNION ALL
SELECT 'summary_winlose', COUNT(*) FROM summary_winlose
UNION ALL
SELECT 'members', COUNT(*) FROM members
UNION ALL
SELECT 'betlist', COUNT(*) FROM betlist
UNION ALL
SELECT 'credit_statements', COUNT(*) FROM credit_statements
ORDER BY table_name;
