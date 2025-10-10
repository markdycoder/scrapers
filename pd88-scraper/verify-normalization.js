/**
 * Verify that scrape_5m_number exists only in scrape_runs table
 */

require("dotenv").config();
const { pool } = require("./src/config/database");

async function verifyNormalization() {
  console.log("🔍 Verifying database normalization...\n");

  const tables = [
    "scrape_runs",
    "summary_transaction",
    "summary_bonus",
    "summary_winlose",
    "members",
    "betlist",
  ];

  console.log("Checking for scrape_5m_number column:\n");

  for (const table of tables) {
    const query = `
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = $1 
        AND column_name = 'scrape_5m_number';
    `;

    const result = await pool.query(query, [table]);

    if (result.rows.length > 0) {
      console.log(
        `✅ ${table.padEnd(25)} HAS scrape_5m_number (${
          result.rows[0].data_type
        })`
      );
    } else {
      console.log(`❌ ${table.padEnd(25)} does NOT have scrape_5m_number`);
    }
  }

  console.log("\n✨ Expected result:");
  console.log("   ✅ scrape_runs should HAVE the column");
  console.log("   ❌ All other tables should NOT have the column\n");

  await pool.end();
}

verifyNormalization().catch((error) => {
  console.error("Error:", error);
  process.exit(1);
});
