/**
 * Verify Migration 007 - Check scrape_5m_number column
 */

require("dotenv").config();
const { pool } = require("./src/config/database");

async function verifyMigration() {
  console.log("🔍 Verifying migration 007_add_scrape_5m_number.sql...\n");

  try {
    const tables = [
      "scrape_runs",
      "summary_transaction",
      "summary_bonus",
      "summary_winlose",
      "members",
      "betlist",
    ];

    console.log("Checking scrape_5m_number column in all tables:\n");

    for (const table of tables) {
      const result = await pool.query(
        `SELECT column_name, data_type, character_maximum_length 
         FROM information_schema.columns 
         WHERE table_name = $1 AND column_name = 'scrape_5m_number'`,
        [table]
      );

      if (result.rows.length > 0) {
        const col = result.rows[0];
        console.log(
          `   ✅ ${table.padEnd(25)} ${col.data_type.padEnd(
            15
          )} (Column exists)`
        );
      } else {
        console.log(`   ❌ ${table.padEnd(25)} Column NOT found!`);
      }
    }

    console.log("\n🔍 Checking indexes:\n");

    const indexResult = await pool.query(
      `SELECT indexname, tablename 
       FROM pg_indexes 
       WHERE schemaname = 'public' 
       AND indexname LIKE '%5m%'
       ORDER BY tablename, indexname`
    );

    if (indexResult.rows.length > 0) {
      indexResult.rows.forEach((row) => {
        console.log(`   ✅ ${row.tablename.padEnd(25)} ${row.indexname}`);
      });
    } else {
      console.log("   ⚠️  No indexes found with '5m' in name");
    }

    console.log("\n✅ Migration verification complete!");
  } catch (error) {
    console.error("\n❌ Error:", error.message);
  } finally {
    await pool.end();
  }
}

verifyMigration();
