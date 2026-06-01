/**
 * Database Cleanup Script
 * Safely removes all data from tables while preserving schema
 * Respects foreign key constraints by deleting in correct order
 */

require("dotenv").config();
const { pool } = require("./src/config/database");
const readline = require("readline");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

/**
 * Prompt user for confirmation
 */
function askQuestion(question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer);
    });
  });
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
  ];

  console.log("\n📊 Current row counts:");
  console.log("=========================================");

  const counts = {};
  for (const table of tables) {
    try {
      const result = await pool.query(`SELECT COUNT(*) FROM ${table}`);
      counts[table] = parseInt(result.rows[0].count);
      console.log(`   ${table.padEnd(25)} ${counts[table].toLocaleString()}`);
    } catch (error) {
      counts[table] = 0;
      console.log(`   ${table.padEnd(25)} ERROR`);
    }
  }

  return counts;
}

/**
 * Clean up all data from tables
 */
async function cleanupDatabase(options = {}) {
  const {
    cleanAll = true,
    cleanScrapeRuns = false,
    cleanSummary = false,
    cleanMembers = false,
    cleanBetlist = false,
  } = options;

  console.log("\n🧹 Starting database cleanup...");
  console.log("=========================================\n");

  try {
    // Delete in reverse order of foreign key dependencies
    // Child tables first, then parent table

    if (cleanAll || cleanSummary) {
      console.log("Deleting summary_transaction records...");
      const txResult = await pool.query("DELETE FROM summary_transaction");
      console.log(`   ✅ Deleted ${txResult.rowCount} records`);

      console.log("Deleting summary_bonus records...");
      const bonusResult = await pool.query("DELETE FROM summary_bonus");
      console.log(`   ✅ Deleted ${bonusResult.rowCount} records`);

      console.log("Deleting summary_winlose records...");
      const winloseResult = await pool.query("DELETE FROM summary_winlose");
      console.log(`   ✅ Deleted ${winloseResult.rowCount} records`);
    }

    if (cleanAll || cleanMembers) {
      console.log("Deleting members records...");
      const membersResult = await pool.query("DELETE FROM members");
      console.log(`   ✅ Deleted ${membersResult.rowCount} records`);
    }

    if (cleanAll || cleanBetlist) {
      console.log("Deleting betlist records...");
      const betlistResult = await pool.query("DELETE FROM betlist");
      console.log(`   ✅ Deleted ${betlistResult.rowCount} records`);
    }

    if (cleanAll || cleanScrapeRuns) {
      console.log("Deleting scrape_runs records...");
      const runsResult = await pool.query("DELETE FROM scrape_runs");
      console.log(`   ✅ Deleted ${runsResult.rowCount} records`);
    }

    // Reset sequences (auto-increment counters)
    if (cleanAll || cleanScrapeRuns) {
      console.log("\n🔄 Resetting ID sequences...");
      await pool.query("ALTER SEQUENCE scrape_runs_id_seq RESTART WITH 1");
      console.log("   ✅ scrape_runs_id_seq reset");
    }

    if (cleanAll || cleanSummary) {
      await pool.query(
        "ALTER SEQUENCE summary_transaction_id_seq RESTART WITH 1"
      );
      console.log("   ✅ summary_transaction_id_seq reset");

      await pool.query("ALTER SEQUENCE summary_bonus_id_seq RESTART WITH 1");
      console.log("   ✅ summary_bonus_id_seq reset");

      await pool.query("ALTER SEQUENCE summary_winlose_id_seq RESTART WITH 1");
      console.log("   ✅ summary_winlose_id_seq reset");
    }

    if (cleanAll || cleanMembers) {
      await pool.query("ALTER SEQUENCE members_id_seq RESTART WITH 1");
      console.log("   ✅ members_id_seq reset");
    }

    if (cleanAll || cleanBetlist) {
      await pool.query("ALTER SEQUENCE betlist_id_seq RESTART WITH 1");
      console.log("   ✅ betlist_id_seq reset");
    }

    console.log("\n✅ Database cleanup completed successfully!");
  } catch (error) {
    console.error("\n❌ Error during cleanup:", error.message);
    throw error;
  }
}

/**
 * Main function
 */
async function main() {
  console.log("=========================================");
  console.log("🗑️  Database Cleanup Script");
  console.log("=========================================");

  try {
    // Show current state
    const counts = await getRowCounts();

    const totalRows = Object.values(counts).reduce(
      (sum, count) => sum + count,
      0
    );

    if (totalRows === 0) {
      console.log("\n✨ Database is already empty!");
      rl.close();
      await pool.end();
      return;
    }

    console.log("\n⚠️  WARNING: This will permanently delete all data!");
    console.log("   The database schema will be preserved.");
    console.log("   Foreign key sequences will be reset to 1.\n");

    const answer = await askQuestion(
      "Are you sure you want to proceed? (yes/no): "
    );

    if (answer.toLowerCase() !== "yes") {
      console.log("\n❌ Cleanup cancelled.");
      rl.close();
      await pool.end();
      return;
    }

    const confirmAnswer = await askQuestion(
      "\nType 'DELETE ALL DATA' to confirm: "
    );

    if (confirmAnswer !== "DELETE ALL DATA") {
      console.log("\n❌ Cleanup cancelled. Confirmation text did not match.");
      rl.close();
      await pool.end();
      return;
    }

    console.log("");
    await cleanupDatabase({ cleanAll: true });

    // Show final state
    console.log("");
    await getRowCounts();

    console.log("\n=========================================");
    console.log("✅ All data has been removed!");
    console.log("   Database schema is intact and ready for new data.");
    console.log("=========================================\n");
  } catch (error) {
    console.error("\n❌ Fatal error:", error.message);
    process.exit(1);
  } finally {
    rl.close();
    await pool.end();
  }
}

// Run the cleanup
main();
