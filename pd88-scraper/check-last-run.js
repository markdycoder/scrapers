const { pool } = require("./src/config/database");

async function checkLastRun() {
  try {
    const result = await pool.query(`
      SELECT run_id, scrape_type, status, scrape_interval_number, started_at, completed_at 
      FROM scrape_runs 
      WHERE scrape_interval_number = 341 AND scrape_date = '2025-11-02' 
      ORDER BY scrape_type
    `);

    console.log("\n📊 Scrape Run Records for Interval 341 (21:41):");
    console.log("=".repeat(80));

    if (result.rows.length === 0) {
      console.log("No records found");
    } else {
      result.rows.forEach((row) => {
        console.log(`\n${row.scrape_type.toUpperCase()}`);
        console.log(`  Run ID: ${row.run_id}`);
        console.log(`  Status: ${row.status}`);
        console.log(`  Interval: ${row.scrape_interval_number}`);
        console.log(`  Started: ${row.started_at}`);
        console.log(`  Completed: ${row.completed_at}`);
      });
    }

    console.log("\n" + "=".repeat(80));
    await pool.end();
  } catch (error) {
    console.error("Error:", error.message);
    await pool.end();
    process.exit(1);
  }
}

checkLastRun();
