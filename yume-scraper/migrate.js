import { readFile } from "fs/promises";
import pg from "pg";
import dotenv from "dotenv";

const { Pool } = pg;

/**
 * Database Migration Script
 * Applies schema.sql to the configured database
 */
async function migrate() {
  // Load environment variables
  dotenv.config();

  console.log("🗄️  Database Migration Script");
  console.log("================================");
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
    max: 1, // Only need 1 connection for migration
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

    // Check if tables already exist
    console.log("🔍 Checking existing schema...");
    const existingTables = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
        AND table_type = 'BASE TABLE'
        AND table_name IN ('agent_winloss', 'agent_winloss_summary')
      ORDER BY table_name;
    `);

    if (existingTables.rows.length > 0) {
      console.log("⚠️  Tables already exist:");
      existingTables.rows.forEach((row) => {
        console.log(`   - ${row.table_name}`);
      });
      console.log("\n💡 Schema is already applied. No migration needed.");
      console.log(
        "   To recreate tables, drop them first or use --force flag\n"
      );
    } else {
      // Read schema file
      console.log("📄 Reading schema.sql...");
      const schema = await readFile("schema.sql", "utf-8");
      console.log("✅ Schema file loaded\n");

      // Execute migration
      console.log("🚀 Applying migration...");
      await client.query(schema);
      console.log("✅ Migration completed successfully!\n");
    }

    // Verify tables created
    console.log("🔍 Verifying tables...");
    const result = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
        AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `);

    console.log("📊 Tables in database:");
    result.rows.forEach((row) => {
      console.log(`   ✓ ${row.table_name}`);
    });

    // Check views
    const viewsResult = await client.query(`
      SELECT table_name 
      FROM information_schema.views 
      WHERE table_schema = 'public'
      ORDER BY table_name;
    `);

    if (viewsResult.rows.length > 0) {
      console.log("\n👁️  Views in database:");
      viewsResult.rows.forEach((row) => {
        console.log(`   ✓ ${row.table_name}`);
      });
    }

    client.release();
    console.log("\n✅ Migration successful!");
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
    } else if (error.code === "3D000") {
      console.error("\n💡 Troubleshooting:");
      console.error("   - Database does not exist, create it first");
    } else if (error.code === "42P07" || error.code === "42710") {
      console.error("\n💡 Troubleshooting:");
      console.error("   - Tables/objects already exist");
      console.error(
        "   - Run 'node migrate.js' again (it will skip if exists)"
      );
    }

    process.exit(1);
  } finally {
    await pool.end();
  }
}

// Run migration
migrate();
