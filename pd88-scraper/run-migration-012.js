/**
 * Run Migration 012: Convert to 1-minute intervals
 * This script uses the existing database connection from your app
 */

const fs = require("fs");
const path = require("path");
const { pool } = require("./src/config/database");

async function runMigration012() {
  console.log("========================================");
  console.log("🔧 Running Migration 012");
  console.log("========================================");

  const client = await pool.connect();

  try {
    console.log("✅ Connected to database");

    // Check if column already renamed
    const checkColumn = await client.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'scrape_runs' 
      AND column_name IN ('scrape_5m_number', 'scrape_interval_number')
    `);

    console.log("\n📋 Current columns:");
    checkColumn.rows.forEach((row) => console.log(`   - ${row.column_name}`));

    const hasOldColumn = checkColumn.rows.some(
      (row) => row.column_name === "scrape_5m_number"
    );
    const hasNewColumn = checkColumn.rows.some(
      (row) => row.column_name === "scrape_interval_number"
    );

    if (hasNewColumn && !hasOldColumn) {
      console.log("\n⏭️  Migration already completed!");
      console.log("   Column 'scrape_interval_number' already exists");
      return;
    }

    if (!hasOldColumn) {
      console.log("\n❌ Error: Neither old nor new column found!");
      console.log("   Expected 'scrape_5m_number' column");
      return;
    }

    console.log("\n🔄 Starting migration...");

    // Begin transaction
    await client.query("BEGIN");

    // Rename column
    console.log("   1. Renaming column...");
    await client.query(`
      ALTER TABLE scrape_runs 
      RENAME COLUMN scrape_5m_number TO scrape_interval_number
    `);

    // Drop old constraint
    console.log("   2. Dropping old constraint...");
    await client.query(`
      ALTER TABLE scrape_runs 
      DROP CONSTRAINT IF EXISTS scrape_runs_scrape_5m_number_check
    `);

    // Add new constraint
    console.log("   3. Adding new constraint (0-1439)...");
    await client.query(`
      ALTER TABLE scrape_runs 
      ADD CONSTRAINT scrape_runs_scrape_interval_number_check 
      CHECK (scrape_interval_number >= 0 AND scrape_interval_number <= 1439)
    `);

    // Update comment
    console.log("   4. Updating column comment...");
    await client.query(`
      COMMENT ON COLUMN scrape_runs.scrape_interval_number IS 
      '1-minute interval number of the day (0-1439): 0=00:00, 1=00:01, ..., 1439=23:59'
    `);

    // Drop old indexes
    console.log("   5. Dropping old indexes...");
    await client.query(`DROP INDEX IF EXISTS idx_scrape_runs_5m_number`);
    await client.query(`DROP INDEX IF EXISTS idx_scrape_runs_date_5m`);

    // Create new indexes
    console.log("   6. Creating new indexes...");
    await client.query(`
      CREATE INDEX idx_scrape_runs_interval_number 
      ON scrape_runs(scrape_interval_number)
    `);
    await client.query(`
      CREATE INDEX idx_scrape_runs_date_interval 
      ON scrape_runs(scrape_date, scrape_interval_number)
    `);

    // Commit transaction
    await client.query("COMMIT");

    console.log("\n========================================");
    console.log("✅ Migration 012 completed successfully!");
    console.log("========================================");
    console.log("   - Column renamed: scrape_interval_number");
    console.log("   - Constraint updated: 0-1439");
    console.log("   - Indexes rebuilt");
    console.log("   - System ready for 1-minute intervals");
    console.log("========================================");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("\n❌ Migration failed:");
    console.error(error.message);
    console.error("\nStack trace:");
    console.error(error.stack);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

// Run migration
runMigration012().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
