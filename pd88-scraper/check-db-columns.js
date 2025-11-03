require("dotenv").config();
const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
});

(async () => {
  try {
    const client = await pool.connect();
    console.log("Connected to:", process.env.DB_HOST, "/", process.env.DB_NAME);

    const res = await client.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'scrape_runs' 
      ORDER BY ordinal_position
    `);

    console.log("\nColumns in scrape_runs table:");
    res.rows.forEach((r) => console.log("  -", r.column_name));

    client.release();
    pool.end();
  } catch (error) {
    console.error("Error:", error.message);
    pool.end();
    process.exit(1);
  }
})();
