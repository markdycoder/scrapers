import { initDatabase, testConnection, closeDatabase } from "./database.js";

console.log("🔍 Testing database connection...\n");

try {
  // Initialize database pool
  const pool = initDatabase();

  if (!pool) {
    console.log("❌ Database not configured in .env file");
    process.exit(1);
  }

  // Test connection
  await testConnection();

  console.log("\n✅ All database tests passed!");
} catch (error) {
  console.error("\n❌ Database connection failed:", error.message);
  process.exit(1);
} finally {
  await closeDatabase();
}
