import { readFile } from "fs/promises";
import pg from "pg";
import dotenv from "dotenv";

const { Pool } = pg;

/**
 * Migration Runner for 012_remove_bet_id_unique_constraint.sql
 * This allows saving all API records including pagination duplicates
 *
 * Usage:
 *   node run-migration-012.js
 */
async function runMigration() {
  dotenv.config();

  console.log("🗄️  Database Migration Runner");
  console.log("================================");
  console.log("Migration: 012_remove_bet_id_unique_constraint");
  console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
  console.log(`Host: ${process.env.DB_HOST}`);
  console.log(`Database: ${process.env.DB_NAME}`);
  console.log(`User: ${process.env.DB_USER}`);
  console.log("================================\n");

  const required = ["DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD"];
  const missing = required.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    console.error(
      `❌ Missing required environment variables: ${missing.join(", ")}`
    );
    console.error("Please configure your .env file");
    process.exit(1);
  }

  const poolConfig = {
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT, 10),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    max: 1,
  };

  if (process.env.DB_SSL === "true") {
    poolConfig.ssl = {
      rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
    };
    console.log("🔒 SSL enabled");
  }

  const pool = new Pool(poolConfig);

  try {
    console.log("🔌 Testing database connection...");
    const client = await pool.connect();
    console.log("✅ Connected to database\n");

    // Check current state
    console.log("🔍 Checking current constraints...");
    const checkConstraint = await client.query(`
      SELECT constraint_name 
      FROM information_schema.table_constraints 
      WHERE table_name = 'betlist_records' 
        AND constraint_name = 'unique_betlist_bet_id'
    `);

    if (checkConstraint.rows.length === 0) {
      console.log(
        "✅ Unique constraint already removed - migration already applied\n"
      );
      client.release();
      return;
    }

    console.log("⚠️  Unique constraint exists - will be removed\n");

    // Check for existing duplicates
    console.log("📊 Checking for existing duplicate bet_ids...");
    const duplicateCheck = await client.query(`
      SELECT COUNT(*) as total_records, 
             COUNT(DISTINCT bet_id) as unique_bet_ids,
             COUNT(*) - COUNT(DISTINCT bet_id) as duplicates
      FROM betlist_records
    `);

    const stats = duplicateCheck.rows[0];
    console.log(`   Total records: ${stats.total_records}`);
    console.log(`   Unique bet_ids: ${stats.unique_bet_ids}`);
    console.log(`   Duplicates: ${stats.duplicates}\n`);

    // Read migration file
    console.log("📄 Reading migration file...");
    const migration = await readFile(
      "migrations/012_remove_bet_id_unique_constraint.sql",
      "utf-8"
    );
    console.log("✅ Migration file loaded\n");

    // Execute migration
    console.log("🚀 Applying migration...");
    await client.query(migration);
    console.log("✅ Migration completed successfully!\n");

    // Verify changes
    console.log("🔍 Verifying changes...");
    const verifyConstraint = await client.query(`
      SELECT constraint_name, constraint_type 
      FROM information_schema.table_constraints 
      WHERE table_name = 'betlist_records'
        AND constraint_type IN ('UNIQUE', 'PRIMARY KEY')
      ORDER BY constraint_name
    `);

    console.log("🔒 Remaining constraints:");
    verifyConstraint.rows.forEach((row) => {
      console.log(`   ✓ ${row.constraint_name} (${row.constraint_type})`);
    });

    const verifyIndex = await client.query(`
      SELECT indexname 
      FROM pg_indexes 
      WHERE tablename = 'betlist_records'
        AND indexname LIKE '%bet_id%'
    `);

    console.log("\n📇 Indexes on bet_id:");
    verifyIndex.rows.forEach((row) => {
      console.log(`   ✓ ${row.indexname}`);
    });

    client.release();
    console.log("\n✅ Migration successful!");
    console.log("\n📝 Next steps:");
    console.log("   1. Deploy updated betlist-scraper.js to production");
    console.log(
      "   2. Re-run scrapers to capture all API records including duplicates"
    );
    console.log("   3. Total records will now match API 'total' count exactly");
  } catch (error) {
    console.error("\n❌ Migration failed:");
    console.error(error.message);

    if (error.code) {
      console.error(`Error code: ${error.code}`);
    }

    process.exit(1);
  } finally {
    await pool.end();
  }
}

runMigration();
