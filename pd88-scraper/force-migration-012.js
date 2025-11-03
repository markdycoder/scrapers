require("dotenv").config();
const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
});

(async () => {
  const client = await pool.connect();
  try {
    console.log("========================================");
    console.log("🔧 Running Migration 012 - FORCE MODE");
    console.log("========================================");

    await client.query("BEGIN");

    console.log("1. Renaming column...");
    await client.query(`
      ALTER TABLE scrape_runs 
      RENAME COLUMN scrape_5m_number TO scrape_interval_number
    `);

    console.log("2. Dropping old constraint...");
    await client.query(`
      ALTER TABLE scrape_runs 
      DROP CONSTRAINT IF EXISTS scrape_runs_scrape_5m_number_check
    `);

    console.log("3. Adding new constraint...");
    await client.query(`
      ALTER TABLE scrape_runs 
      ADD CONSTRAINT scrape_runs_scrape_interval_number_check 
      CHECK (scrape_interval_number >= 0 AND scrape_interval_number <= 1439)
    `);

    console.log("4. Updating indexes...");
    await client.query(`DROP INDEX IF EXISTS idx_scrape_runs_5m_number`);
    await client.query(`DROP INDEX IF EXISTS idx_scrape_runs_date_5m`);
    await client.query(
      `CREATE INDEX idx_scrape_runs_interval_number ON scrape_runs(scrape_interval_number)`
    );
    await client.query(
      `CREATE INDEX idx_scrape_runs_date_interval ON scrape_runs(scrape_date, scrape_interval_number)`
    );

    await client.query("COMMIT");

    console.log("========================================");
    console.log("✅ Migration completed successfully!");
    console.log("========================================");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("❌ Migration failed:", error.message);
    process.exit(1);
  } finally {
    client.release();
    pool.end();
  }
})();
