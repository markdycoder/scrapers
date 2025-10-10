/**
 * List all PostgreSQL databases
 * Helps verify which databases exist in PostgreSQL
 */

require("dotenv").config();
const { Pool } = require("pg");

// Connect to postgres database to list all databases
const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "5432"),
  database: "postgres", // Connect to default database
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD,
});

async function listDatabases() {
  console.log("=========================================");
  console.log("🗄️  PostgreSQL Databases List");
  console.log("=========================================\n");

  try {
    // Get list of all databases
    const result = await pool.query(`
      SELECT 
        datname as database_name,
        pg_size_pretty(pg_database_size(datname)) as size,
        datcollate as collation,
        (SELECT count(*) 
         FROM pg_stat_database 
         WHERE datname = d.datname) as connections
      FROM pg_database d
      WHERE datistemplate = false
      ORDER BY datname;
    `);

    console.log(`Found ${result.rows.length} databases:\n`);

    result.rows.forEach((db, index) => {
      const highlight =
        db.database_name === "paldo888_scraper" ? " ✅ YOUR DATABASE!" : "";
      console.log(`${index + 1}. ${db.database_name}${highlight}`);
      console.log(`   Size: ${db.size}`);
      console.log(`   Connections: ${db.connections}\n`);
    });

    // Check if our database exists
    const ourDb = result.rows.find(
      (db) => db.database_name === "paldo888_scraper"
    );

    if (ourDb) {
      console.log("=========================================");
      console.log("✅ SUCCESS: paldo888_scraper database exists!");
      console.log("=========================================\n");
      console.log("DBeaver Connection Settings:");
      console.log("  Host: localhost");
      console.log("  Port: 5432");
      console.log("  Database: paldo888_scraper  ← USE THIS EXACT NAME!");
      console.log("  Username: postgres");
      console.log(
        `  Password: ${process.env.DB_PASSWORD || "(from .env file)"}\n`
      );
    } else {
      console.log("=========================================");
      console.log("❌ ERROR: paldo888_scraper database NOT found!");
      console.log("=========================================\n");
      console.log("Run this to create it:");
      console.log("  npm run db:create\n");
    }

    await pool.end();
    process.exit(0);
  } catch (error) {
    console.error("\n❌ Error:", error.message);
    console.error("\nPossible issues:");
    console.error("  1. PostgreSQL is not running");
    console.error("  2. Wrong password in .env file");
    console.error("  3. Cannot connect to PostgreSQL\n");

    await pool.end();
    process.exit(1);
  }
}

listDatabases();
