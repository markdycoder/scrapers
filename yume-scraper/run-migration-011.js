import { readFile } from "fs/promises";
import pg from "pg";
import dotenv from "dotenv";

const { Pool } = pg;

/**
 * Migration Runner for 011_add_bet_id_unique_constraint.sql
 * This script runs a specific migration file for betlist_records table
 *
 * Usage:
 *   node run-migration-011.js
 *
 * What it does:
 *   1. Adds bet_id column to betlist_records
 *   2. Removes old (refno, bet_datetime) unique constraint
 *   3. Creates index on bet_id
 *   4. Adds unique constraint on bet_id
 */
async function runMigration() {
  // Load environment variables
  dotenv.config();

  console.log("🗄️  Database Migration Runner");
  console.log("================================");
  console.log("Migration: 011_add_bet_id_unique_constraint");
  console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
  console.log(`Host: ${process.env.DB_HOST}`);
  console.log(`Database: ${process.env.DB_NAME}`);
  console.log(`User: ${process.env.DB_USER}`);
  console.log("================================\n");

  // Validate required environment variables
  const required = ["DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD"];
  const missing = required.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    console.error(
      `❌ Missing required environment variables: ${missing.join(", ")}`
    );
    console.error("Please configure your .env file");
    process.exit(1);
  }

  // Create database connection
  const poolConfig = {
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT, 10),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    max: 1,
  };

  // Add SSL configuration if enabled
  if (process.env.DB_SSL === "true") {
    poolConfig.ssl = {
      rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
    };
    console.log("🔒 SSL enabled");
  }

  const pool = new Pool(poolConfig);

  try {
    // Test connection
    console.log("🔌 Testing database connection...");
    const client = await pool.connect();
    console.log("✅ Connected to database\n");

    // Check if migration already applied
    console.log("🔍 Checking current table structure...");
    const checkColumn = await client.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'betlist_records' 
        AND column_name = 'bet_id'
    `);

    if (checkColumn.rows.length > 0) {
      console.log("⚠️  bet_id column already exists!");
      console.log("   Checking if unique constraint exists...");

      const checkConstraint = await client.query(`
        SELECT constraint_name 
        FROM information_schema.table_constraints 
        WHERE table_name = 'betlist_records' 
          AND constraint_name = 'unique_betlist_bet_id'
      `);

      if (checkConstraint.rows.length > 0) {
        console.log("✅ Migration already applied - nothing to do\n");
        client.release();
        return;
      } else {
        console.log("⚠️  Unique constraint missing - will add it\n");
      }
    }

    // Read migration file
    console.log("📄 Reading migration file...");
    const migration = await readFile(
      "migrations/011_add_bet_id_unique_constraint.sql",
      "utf-8"
    );
    console.log("✅ Migration file loaded\n");

    // Execute migration
    console.log("🚀 Applying migration...");
    await client.query(migration);
    console.log("✅ Migration completed successfully!\n");

    // Verify changes
    console.log("🔍 Verifying changes...");

    const columns = await client.query(`
      SELECT column_name, data_type, character_maximum_length
      FROM information_schema.columns 
      WHERE table_name = 'betlist_records' 
        AND column_name IN ('bet_id', 'game_name', 'refno', 'bet_datetime')
      ORDER BY ordinal_position
    `);

    console.log("📊 Updated columns:");
    columns.rows.forEach((row) => {
      const type = row.character_maximum_length
        ? `${row.data_type}(${row.character_maximum_length})`
        : row.data_type;
      console.log(`   ✓ ${row.column_name}: ${type}`);
    });

    const constraints = await client.query(`
      SELECT constraint_name, constraint_type 
      FROM information_schema.table_constraints 
      WHERE table_name = 'betlist_records'
        AND constraint_type IN ('UNIQUE', 'PRIMARY KEY')
      ORDER BY constraint_name
    `);

    console.log("\n🔒 Constraints:");
    constraints.rows.forEach((row) => {
      console.log(`   ✓ ${row.constraint_name} (${row.constraint_type})`);
    });

    const indexes = await client.query(`
      SELECT indexname 
      FROM pg_indexes 
      WHERE tablename = 'betlist_records'
        AND indexname LIKE '%bet_id%'
      ORDER BY indexname
    `);

    console.log("\n📇 Indexes on bet_id:");
    indexes.rows.forEach((row) => {
      console.log(`   ✓ ${row.indexname}`);
    });

    // Check for records without bet_id
    const nullCount = await client.query(`
      SELECT COUNT(*) as count 
      FROM betlist_records 
      WHERE bet_id IS NULL OR bet_id = ''
    `);

    const nullRecords = parseInt(nullCount.rows[0].count);
    if (nullRecords > 0) {
      console.log(
        `\n⚠️  Warning: ${nullRecords.toLocaleString()} records have NULL/empty bet_id`
      );
      console.log("   These records were created before the migration.");
      console.log("   Recommended action:");
      console.log(
        "   1. Delete old records: DELETE FROM betlist_records WHERE bet_id IS NULL OR bet_id = '';"
      );
      console.log(
        "   2. Re-run the scraper to populate with correct bet_id values"
      );
    } else {
      console.log("\n✅ All records have valid bet_id values");
    }

    client.release();
    console.log("\n✅ Migration successful!");
    console.log("\n📝 Next steps:");
    console.log(
      "   1. If you have old records, clean them up (see warning above)"
    );
    console.log(
      "   2. Run the betlist scraper to verify duplicate detection works"
    );
    console.log(
      "   3. Check that multiple bets per second are now saved correctly"
    );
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
      console.error(
        "   - Run migration 010 first: migrations/010_create_betlist_records.sql"
      );
    }

    process.exit(1);
  } finally {
    await pool.end();
  }
}

// Run migration
runMigration();
