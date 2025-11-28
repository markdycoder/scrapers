/**
 * Database Migration Runner
 * Runs all PostgreSQL migrations using Node.js
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { pool, testConnection } = require("./src/config/database");

const MIGRATIONS_DIR = path.join(__dirname, "migrations");

const migrationFiles = [
  "001_create_scrape_runs.sql",
  "002_create_summary_transaction.sql",
  "003_create_summary_bonus.sql",
  "004_create_summary_winlose.sql",
  "005_create_members.sql",
  "006_create_betlist.sql",
  "007_add_scrape_5m_number.sql",
  "008_remove_scrape_5m_from_children.sql",
  "009_create_credit_statements.sql",
  "010_add_credit_statement_to_scrape_type.sql",
  "011_add_betlist_unique_constraint.sql",
  "012_convert_to_1minute_intervals.sql",
  "013_add_credit_statement_unique_constraint.sql",
];

/**
 * Run a single migration file
 */
async function runMigration(filename) {
  const filePath = path.join(MIGRATIONS_DIR, filename);

  console.log(`\n📄 Running migration: ${filename}`);

  if (!fs.existsSync(filePath)) {
    console.error(`   ❌ File not found: ${filePath}`);
    return false;
  }

  const sql = fs.readFileSync(filePath, "utf8");

  try {
    await pool.query(sql);
    console.log(`   ✅ Success: ${filename}`);
    return true;
  } catch (error) {
    console.error(`   ❌ Failed: ${filename}`);
    console.error(`   Error: ${error.message}`);
    return false;
  }
}

/**
 * Get table information from database
 */
async function getTableInfo() {
  const query = `
    SELECT tablename, schemaname
    FROM pg_tables 
    WHERE schemaname = 'public' 
    ORDER BY tablename;
  `;

  const result = await pool.query(query);
  return result.rows;
}

/**
 * Get row counts for all tables
 */
async function getRowCounts() {
  const tables = [
    "scrape_runs",
    "summary_transaction",
    "summary_bonus",
    "summary_winlose",
    "members",
    "betlist",
    "credit_statements",
  ];

  const counts = {};

  for (const table of tables) {
    try {
      const result = await pool.query(`SELECT COUNT(*) FROM ${table}`);
      counts[table] = parseInt(result.rows[0].count);
    } catch (error) {
      counts[table] = "N/A";
    }
  }

  return counts;
}

/**
 * Main migration runner
 */
async function runMigrations() {
  console.log("=========================================");
  console.log("🗄️  PostgreSQL Database Migration Runner");
  console.log("=========================================\n");

  // Test connection
  console.log("🔍 Testing database connection...");
  const connected = await testConnection();

  if (!connected) {
    console.error("\n❌ Database connection failed!");
    console.error(
      "Please check your .env file and ensure PostgreSQL is running.\n"
    );
    console.log("Required environment variables:");
    console.log("  - DB_HOST");
    console.log("  - DB_PORT");
    console.log("  - DB_NAME");
    console.log("  - DB_USER");
    console.log("  - DB_PASSWORD\n");
    process.exit(1);
  }

  console.log("\n⏱️  Starting migrations...");
  console.log("=========================================");

  let successCount = 0;
  let failCount = 0;

  for (const filename of migrationFiles) {
    const success = await runMigration(filename);
    if (success) {
      successCount++;
    } else {
      failCount++;
    }
  }

  console.log("\n=========================================");
  console.log("📊 Migration Summary");
  console.log("=========================================");
  console.log(`✅ Successful: ${successCount}`);
  console.log(`❌ Failed: ${failCount}`);
  console.log(`📁 Total: ${migrationFiles.length}`);

  if (failCount === 0) {
    console.log("\n🎉 All migrations completed successfully!");

    // Show table information
    console.log("\n📋 Database Tables:");
    console.log("=========================================");

    try {
      const tables = await getTableInfo();
      tables.forEach((table) => {
        console.log(`   - ${table.tablename}`);
      });

      console.log("\n📊 Table Row Counts:");
      console.log("=========================================");

      const counts = await getRowCounts();
      Object.entries(counts).forEach(([table, count]) => {
        console.log(`   ${table.padEnd(25)} ${count}`);
      });
    } catch (error) {
      console.log("   (Could not retrieve table information)");
    }
  } else {
    console.log("\n⚠️  Some migrations failed. Please check the errors above.");
  }

  console.log("\n=========================================");

  // Close pool
  await pool.end();

  process.exit(failCount === 0 ? 0 : 1);
}

// Run migrations
runMigrations().catch((error) => {
  console.error("\n❌ Fatal error:", error.message);
  console.error(error.stack);
  process.exit(1);
});
