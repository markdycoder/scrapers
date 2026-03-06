-- ============================================================
-- MPR Scraper — Database Schema
-- Run once: psql -U postgres -d mpr_scraper -f schema.sql
-- ============================================================

-- ── Shared trigger function ───────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- ── summary ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS summary (
    id BIGSERIAL PRIMARY KEY,

    -- Date range (always same-day: date_from = date_to = today)
    date_from   DATE NOT NULL,
    date_to     DATE NOT NULL,

    -- Win/Loss metrics
    winloss     NUMERIC(15, 5) DEFAULT 0,
    valid       NUMERIC(15, 5) DEFAULT 0,        -- valid turnover

    -- User activity
    register        INTEGER DEFAULT 0,           -- new registrations
    "onlineMember"  INTEGER DEFAULT 0,           -- online members
    "activePlayer"  INTEGER DEFAULT 0,           -- active players with bets
    "memberCount"   INTEGER DEFAULT 0,

    -- Deposit
    "depositMember"  INTEGER        DEFAULT 0,
    "depositCount"   INTEGER        DEFAULT 0,
    "depositAmount"  NUMERIC(15, 5) DEFAULT 0,

    -- Withdrawal
    "withdrawMember"  INTEGER        DEFAULT 0,
    "withdrawCount"   INTEGER        DEFAULT 0,
    "withdrawAmount"  NUMERIC(15, 5) DEFAULT 0,

    -- Bonus
    "bonusMember"   INTEGER        DEFAULT 0,
    "bonusCount"    INTEGER        DEFAULT 0,
    "bonusAmount"   NUMERIC(15, 5) DEFAULT 0,

    -- Adjustment
    "adjustmentMember"  INTEGER        DEFAULT 0,
    "adjustmentCount"   INTEGER        DEFAULT 0,
    "adjustmentAmount"  NUMERIC(15, 5) DEFAULT 0,

    -- Full flattened JSON for debugging
    raw_data  JSONB,

    -- Timestamps
    scraped_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,

    -- Unique: one row per date-range + scraped_at (prevents exact duplicates)
    CONSTRAINT uq_summary_date_scraped UNIQUE (date_from, date_to, scraped_at)
);

CREATE INDEX IF NOT EXISTS idx_summary_date_from   ON summary (date_from DESC);
CREATE INDEX IF NOT EXISTS idx_summary_scraped_at  ON summary (scraped_at DESC);

CREATE OR REPLACE TRIGGER trg_summary_updated_at
    BEFORE UPDATE ON summary
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();


-- ── daily_winloss ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS daily_winloss (
    id BIGSERIAL PRIMARY KEY,

    -- Date
    date     DATE         NOT NULL,
    currency VARCHAR(10)  NOT NULL DEFAULT 'PHP',

    -- User Metrics
    register INTEGER DEFAULT 0,
    active   INTEGER DEFAULT 0,
    online   INTEGER DEFAULT 0,

    -- Financial Data
    deposit       NUMERIC(15, 4) DEFAULT 0.0000,
    withdraw      NUMERIC(15, 4) DEFAULT 0.0000,
    bonus         NUMERIC(15, 4) DEFAULT 0.0000,
    turnover      NUMERIC(15, 5) DEFAULT 0.00000,
    winloss       NUMERIC(15, 5) DEFAULT 0.00000,
    ngr           NUMERIC(15, 5) DEFAULT 0.00000,

    -- Demo Account Data
    turnover_demo NUMERIC(15, 5) DEFAULT 0.00000,
    winloss_demo  NUMERIC(15, 5) DEFAULT 0.00000,

    -- Status
    status   TEXT,

    -- First deposit info: "count / amount" raw string
    firstdep TEXT,

    -- Full API response
    raw_data JSONB,

    -- Timestamps
    created_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    scraped_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_daily_winloss_date       ON daily_winloss (date DESC);
CREATE INDEX IF NOT EXISTS idx_daily_winloss_scraped_at ON daily_winloss (scraped_at DESC);
CREATE INDEX IF NOT EXISTS idx_daily_winloss_currency   ON daily_winloss (currency);

-- Convenience views
CREATE OR REPLACE VIEW recent_daily_winloss AS
SELECT date, currency, register, active, online,
       deposit, withdraw, bonus, turnover, winloss, ngr, firstdep, scraped_at
FROM daily_winloss ORDER BY date DESC LIMIT 30;

CREATE OR REPLACE VIEW current_month_daily_winloss AS
SELECT date, currency, register, active, online,
       deposit, withdraw, bonus, turnover, winloss, ngr, firstdep, scraped_at
FROM daily_winloss
WHERE date >= DATE_TRUNC('month', CURRENT_DATE)
ORDER BY date DESC;

CREATE OR REPLACE TRIGGER trg_daily_winloss_updated_at
    BEFORE UPDATE ON daily_winloss
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();


-- ── member_report_snapshots ───────────────────────────────────────────────────
-- Snapshots (one row per scrape run)
CREATE TABLE IF NOT EXISTS member_report_snapshots (
    id           BIGSERIAL   PRIMARY KEY,
    site         VARCHAR(20) NOT NULL,           -- always 'mpr'
    report_date  DATE        NOT NULL,           -- always today
    status       VARCHAR(10) NOT NULL DEFAULT 'writing',
    record_count INTEGER,                        -- set on completion
    scraped_at   TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_snapshot_status CHECK (status IN ('writing', 'complete', 'failed'))
);

-- Fast lookup: latest complete snapshot for today
CREATE INDEX IF NOT EXISTS idx_mrs_site_date_status
    ON member_report_snapshots (site, report_date, status, scraped_at DESC);


-- ── member_report ─────────────────────────────────────────────────────────────
-- Member rows (linked to a snapshot)
CREATE TABLE IF NOT EXISTS member_report (
    id BIGSERIAL PRIMARY KEY,

    -- FK → snapshot (CASCADE DELETE cleans up rows when snapshot pruned)
    snapshot_id BIGINT REFERENCES member_report_snapshots(id) ON DELETE CASCADE,

    -- Member identity (parsed from HTML anchor in "member" field)
    member_id  INTEGER      NOT NULL,
    username   VARCHAR(255) NOT NULL,
    email      VARCHAR(255),
    vip_level  VARCHAR(50),
    currency   VARCHAR(10)  DEFAULT 'PHP',

    -- Date range (always today)
    date_from  DATE NOT NULL,
    date_to    DATE NOT NULL,

    -- Deposits ("count / amount" string split into two columns)
    deposit_count   INTEGER        DEFAULT 0,
    deposit_amount  NUMERIC(15, 5) DEFAULT 0.00000,

    -- Withdrawals
    withdraw_count  INTEGER        DEFAULT 0,
    withdraw_amount NUMERIC(15, 5) DEFAULT 0.00000,

    -- Bonus
    bonus_count   INTEGER        DEFAULT 0,
    bonus_amount  NUMERIC(15, 5) DEFAULT 0.00000,

    -- Rebate
    rebate_count   INTEGER        DEFAULT 0,
    rebate_amount  NUMERIC(15, 5) DEFAULT 0.00000,

    -- Game / vendor filter context
    vendor   VARCHAR(100),
    product  VARCHAR(100),

    -- Betting metrics
    stake    NUMERIC(15, 5) DEFAULT 0.00000,
    winloss  NUMERIC(15, 5) DEFAULT 0.00000,

    -- Platform timestamps
    register    TIMESTAMP,
    lastlogin   TIMESTAMP,
    lastdeposit TIMESTAMP,

    -- Raw HTML anchor (for audit / re-parsing)
    raw_member TEXT,

    -- Scraper metadata
    scraped_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,

    -- One row per member per snapshot
    CONSTRAINT uq_member_report_member_snapshot UNIQUE (member_id, snapshot_id)
);

CREATE INDEX IF NOT EXISTS idx_member_report_snapshot_id     ON member_report (snapshot_id);
CREATE INDEX IF NOT EXISTS idx_member_report_member_id       ON member_report (member_id);
CREATE INDEX IF NOT EXISTS idx_member_report_date_from       ON member_report (date_from);
CREATE INDEX IF NOT EXISTS idx_member_report_scraped_at      ON member_report (scraped_at DESC);
CREATE INDEX IF NOT EXISTS idx_member_report_username        ON member_report (username);
CREATE INDEX IF NOT EXISTS idx_member_report_stake           ON member_report (stake);
CREATE INDEX IF NOT EXISTS idx_member_report_winloss         ON member_report (winloss);
CREATE INDEX IF NOT EXISTS idx_member_report_deposit_amount  ON member_report (deposit_amount);
CREATE INDEX IF NOT EXISTS idx_member_report_withdraw_amount ON member_report (withdraw_amount);

CREATE OR REPLACE TRIGGER trg_member_report_updated_at
    BEFORE UPDATE ON member_report
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
