import { readFile, readdir } from "fs/promises";
import pg from "pg";
import dotenv from "dotenv";
import path from "path";

const { Pool } = pg;

/**
 * Individual Migration Runner
 * Runs specific migration files with tracking
 *
 * Usage:
 *   node run-migration.js                          # Run all pending migrations
 *   node run-migration.js 008                      # Run specific migration
 *   node run-migration.js migrations/008_*.sql     # Run by filename
 */
async function runMigrations() {
  dotenv.config();

  const migrationFile = process.argv[2];

  console.log("🗄️  Migration Runner");
  console.log("================================");
  console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
  console.log(`Host: ${process.env.DB_HOST}`);
  console.log(`Database: ${process.env.DB_NAME}`);
  console.log("================================\n");

  // Validate environment variables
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

  if (process.env.DB_SSL === "true") {
    poolConfig.ssl = {
      rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
    };
    console.log("🔒 SSL enabled");
  }

  const pool = new Pool(poolConfig);

  try {
    console.log("🔌 Testing database connection...");
    const client = await pool.connect();
    console.log("✅ Connected to database\n");

    // Create migrations tracking table if not exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        version VARCHAR(255) UNIQUE NOT NULL,
        executed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Get list of migration files
    const migrationsDir = "migrations";
    const files = await readdir(migrationsDir);
    const migrationFiles = files.filter((f) => f.endsWith(".sql")).sort();

    if (migrationFiles.length === 0) {
      console.log("⚠️  No migration files found in /migrations");
      client.release();
      return;
    }

    // Get already executed migrations
    const result = await client.query(
      "SELECT version FROM schema_migrations ORDER BY version"
    );
    const executedMigrations = new Set(result.rows.map((r) => r.version));

    console.log("📋 Migration Status:");
    console.log("================================");

    let migrationsToRun = [];

    // Determine which migrations to run
    if (migrationFile) {
      // Run specific migration
      const targetFile = migrationFiles.find(
        (f) => f.includes(migrationFile) || f === migrationFile
      );

      if (!targetFile) {
        console.error(`❌ Migration file not found: ${migrationFile}`);
        console.log("\nAvailable migrations:");
        migrationFiles.forEach((f) => console.log(`   - ${f}`));
        process.exit(1);
      }

      migrationsToRun = [targetFile];
      console.log(`🎯 Running specific migration: ${targetFile}\n`);
    } else {
      // Run all pending migrations
      migrationsToRun = migrationFiles.filter(
        (f) => !executedMigrations.has(f)
      );

      console.log("All migrations:");
      migrationFiles.forEach((file) => {
        const status = executedMigrations.has(file)
          ? "✅ Applied"
          : "⏳ Pending";
        console.log(`   ${status}  ${file}`);
      });
      console.log("");

      if (migrationsToRun.length === 0) {
        console.log("✅ No pending migrations");
        client.release();
        return;
      }

      console.log(
        `📦 Running ${migrationsToRun.length} pending migration(s)...\n`
      );
    }

    // Execute migrations
    for (const file of migrationsToRun) {
      const version = file;
      const filePath = path.join(migrationsDir, file);

      console.log(`🚀 Applying: ${file}`);

      try {
        // Read migration file
        const sql = await readFile(filePath, "utf-8");

        // Begin transaction
        await client.query("BEGIN");

        // Execute migration
        await client.query(sql);

        // Record migration
        await client.query(
          "INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING",
          [version]
        );

        // Commit transaction
        await client.query("COMMIT");

        console.log(`   ✅ Success\n`);
      } catch (error) {
        // Rollback on error
        await client.query("ROLLBACK");
        console.error(`   ❌ Failed: ${error.message}\n`);

        // Continue with other migrations or fail
        if (process.argv.includes("--continue-on-error")) {
          console.log("   ⚠️  Continuing with next migration...\n");
        } else {
          throw error;
        }
      }
    }

    // Show final status
    console.log("================================");
    console.log("✅ Migration(s) completed successfully!");

    // Show updated status
    const finalResult = await client.query(
      "SELECT version, executed_at FROM schema_migrations ORDER BY executed_at DESC LIMIT 5"
    );

    if (finalResult.rows.length > 0) {
      console.log("\n📊 Recent migrations:");
      finalResult.rows.forEach((row) => {
        const time = new Date(row.executed_at).toLocaleString();
        console.log(`   - ${row.version} (${time})`);
      });
    }

    client.release();
  } catch (error) {
    console.error("\n❌ Migration failed:");
    console.error(error.message);

    if (error.code) {
      console.error(`Error code: ${error.code}`);
    }

    process.exit(1);
  } finally {
    await pool.end();
  }
}

// Run migrations
runMigrations();
