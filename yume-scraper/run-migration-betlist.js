import { readFile } from "fs/promises";
import pg from "pg";
import dotenv from "dotenv";

const { Pool } = pg;

/**
 * Combined Migration Runner for Betlist bet_id Changes
 * Runs migration 011b (adds bet_id without unique constraint)
 *
 * Usage:
 *   node run-migration-betlist.js
 *
 * What it does:
 *   1. Adds bet_id column if missing
 *   2. Removes any unique constraints (old or new)
 *   3. Creates index for performance
 *   4. Safe to run multiple times
 */
async function runMigration() {
  dotenv.config();

  console.log("🗄️  Betlist Migration Runner");
  console.log("================================");
  console.log("Migration: 011b_add_bet_id_allow_duplicates");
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

    // Check current table structure
    console.log("🔍 Checking current table structure...");

    const checkColumn = await client.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'betlist_records' 
        AND column_name = 'bet_id'
    `);

    const hasBetId = checkColumn.rows.length > 0;
    console.log(`   bet_id column: ${hasBetId ? "✓ EXISTS" : "✗ MISSING"}`);

    const checkConstraints = await client.query(`
      SELECT constraint_name, constraint_type 
      FROM information_schema.table_constraints 
      WHERE table_name = 'betlist_records' 
        AND constraint_name IN ('unique_betlist_bet_id', 'unique_betlist_record')
    `);

    if (checkConstraints.rows.length > 0) {
      console.log("   Unique constraints to remove:");
      checkConstraints.rows.forEach((row) => {
        console.log(`   - ${row.constraint_name}`);
      });
    } else {
      console.log("   ✓ No unique constraints found");
    }

    // Check for existing data statistics
    console.log("\n📊 Current database statistics:");
    
    if (hasBetId) {
      // bet_id column exists, can query statistics with it
      const stats = await client.query(`
        SELECT 
          COUNT(*) as total_records,
          COUNT(DISTINCT bet_id) as unique_bet_ids,
          COUNT(*) - COUNT(DISTINCT bet_id) as duplicates
        FROM betlist_records
        WHERE bet_datetime >= CURRENT_DATE - INTERVAL '7 days'
      `);

      const data = stats.rows[0];
      console.log(
        `   Total records (last 7 days): ${parseInt(
          data.total_records
        ).toLocaleString()}`
      );
      console.log(
        `   Unique bet_ids: ${parseInt(data.unique_bet_ids).toLocaleString()}`
      );
      console.log(
        `   Duplicates: ${parseInt(data.duplicates).toLocaleString()}`
      );
    } else {
      // bet_id doesn't exist yet, just show total count
      const stats = await client.query(`
        SELECT COUNT(*) as total_records
        FROM betlist_records
        WHERE bet_datetime >= CURRENT_DATE - INTERVAL '7 days'
      `);
      
      const data = stats.rows[0];
      console.log(
        `   Total records (last 7 days): ${parseInt(
          data.total_records
        ).toLocaleString()}`
      );
      console.log("   (bet_id statistics will be available after migration)");
    }

    // Read and execute migration
    console.log("\n📄 Reading migration file...");
    const migration = await readFile(
      "migrations/011b_add_bet_id_allow_duplicates.sql",
      "utf-8"
    );
    console.log("✅ Migration file loaded\n");

    console.log("🚀 Applying migration...");
    const result = await client.query(migration);

    // PostgreSQL NOTICE messages will be shown here
    console.log("✅ Migration completed successfully!\n");

    // Verify final state
    console.log("🔍 Verifying final state...");

    const verifyColumn = await client.query(`
      SELECT column_name, data_type, character_maximum_length
      FROM information_schema.columns 
      WHERE table_name = 'betlist_records' 
        AND column_name = 'bet_id'
    `);

    if (verifyColumn.rows.length > 0) {
      const col = verifyColumn.rows[0];
      const type = col.character_maximum_length
        ? `${col.data_type}(${col.character_maximum_length})`
        : col.data_type;
      console.log(`   ✓ bet_id column: ${type}`);
    }

    const verifyConstraints = await client.query(`
      SELECT constraint_name, constraint_type 
      FROM information_schema.table_constraints 
      WHERE table_name = 'betlist_records'
        AND constraint_type IN ('UNIQUE', 'PRIMARY KEY')
      ORDER BY constraint_name
    `);

    console.log("\n🔒 Active constraints:");
    verifyConstraints.rows.forEach((row) => {
      console.log(`   ✓ ${row.constraint_name} (${row.constraint_type})`);
    });

    const verifyIndexes = await client.query(`
      SELECT indexname 
      FROM pg_indexes 
      WHERE tablename = 'betlist_records'
        AND indexname LIKE '%bet_id%'
    `);

    console.log("\n📇 Indexes on bet_id:");
    verifyIndexes.rows.forEach((row) => {
      console.log(`   ✓ ${row.indexname}`);
    });

    client.release();

    console.log("\n✅ Migration successful!");
    console.log("\n" + "=".repeat(60));
    console.log("📝 NEXT STEPS:");
    console.log("=".repeat(60));
    console.log("1. Deploy updated betlist-scraper.js to production");
    console.log(
      "2. Re-run scrapers for historical dates to capture all records"
    );
    console.log("3. Total records will now match API 'total' count exactly");
    console.log("4. Use COUNT(DISTINCT bet_id) to get unique bet count");
    console.log("5. Use COUNT(*) to get total records including duplicates");
    console.log("=".repeat(60));
  } catch (error) {
    console.error("\n❌ Migration failed:");
    console.error(error.message);

    if (error.code) {
      console.error(`Error code: ${error.code}`);
    }

    if (error.code === "ECONNREFUSED") {
      console.error("\n💡 Troubleshooting:");
      console.error("   - Check if database server is running");
      console.error("   - Verify DB_HOST and DB_PORT are correct");
    } else if (error.code === "28P01") {
      console.error("\n💡 Troubleshooting:");
      console.error("   - Check DB_USER and DB_PASSWORD are correct");
    } else if (error.code === "42P01") {
      console.error("\n💡 Troubleshooting:");
      console.error("   - Table 'betlist_records' does not exist");
      console.error("   - Run migration 010 first");
    }

    process.exit(1);
  } finally {
    await pool.end();
  }
}

runMigration();
