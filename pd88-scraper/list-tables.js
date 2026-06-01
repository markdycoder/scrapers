/**
 * List all tables in the database
 */

require("dotenv").config();
const { pool } = require("./src/config/database");

async function listTables() {
  console.log("=========================================");
  console.log("📊 Database Tables Inspector");
  console.log("=========================================\n");

  try {
    // Get all tables in public schema
    const tablesQuery = `
      SELECT 
        schemaname,
        tablename,
        tableowner
      FROM pg_tables 
      WHERE schemaname = 'public' 
      ORDER BY tablename;
    `;

    const result = await pool.query(tablesQuery);

    if (result.rows.length === 0) {
      console.log("❌ No tables found in 'public' schema!");
      console.log("\nThis might mean:");
      console.log("  1. Migrations haven't been run yet");
      console.log("  2. Tables are in a different schema");
      console.log("  3. Connected to wrong database\n");
      console.log("Try running: npm run db:migrate\n");
    } else {
      console.log(`✅ Found ${result.rows.length} tables:\n`);

      result.rows.forEach((row, index) => {
        console.log(`${index + 1}. ${row.tablename}`);
        console.log(`   Schema: ${row.schemaname}`);
        console.log(`   Owner: ${row.tableowner}\n`);
      });

      // Get row counts for each table
      console.log("=========================================");
      console.log("📈 Row Counts:");
      console.log("=========================================\n");

      for (const row of result.rows) {
        try {
          const countResult = await pool.query(
            `SELECT COUNT(*) FROM ${row.schemaname}.${row.tablename}`
          );
          const count = countResult.rows[0].count;
          console.log(`${row.tablename.padEnd(30)} ${count} rows`);
        } catch (error) {
          console.log(`${row.tablename.padEnd(30)} Error: ${error.message}`);
        }
      }

      console.log("\n=========================================");
      console.log("📍 DBeaver Connection Info:");
      console.log("=========================================");
      console.log(`Database: ${process.env.DB_NAME || "paldo888_scraper"}`);
      console.log(`Schema: public`);
      console.log(`Host: ${process.env.DB_HOST || "localhost"}`);
      console.log(`Port: ${process.env.DB_PORT || "5432"}`);
      console.log(`User: ${process.env.DB_USER || "postgres"}`);
      console.log("=========================================\n");
    }

    await pool.end();
    process.exit(0);
  } catch (error) {
    console.error("\n❌ Error:", error.message);
    console.error(error.stack);
    await pool.end();
    process.exit(1);
  }
}

listTables();
