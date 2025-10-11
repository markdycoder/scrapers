/**
 * Database Configuration
 * PostgreSQL connection pool setup using environment variables
 */

const { Pool } = require("pg");
const { logInfo, logError } = require("../utils/logger");

// Database configuration from environment variables
const dbConfig = {
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "5432"),
  database: process.env.DB_NAME || "paldo888_scraper",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD,
  // Connection pool settings
  max: parseInt(process.env.DB_POOL_MAX || "10"), // Maximum number of clients
  idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT || "30000"),
  connectionTimeoutMillis: parseInt(process.env.DB_CONNECT_TIMEOUT || "60000"), // Increased to 60s for cloud databases
  // SSL configuration for managed databases (Linode/Akamai, AWS RDS, etc.)
  ssl:
    process.env.DB_SSL === "true"
      ? {
          rejectUnauthorized:
            process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
        }
      : false,
};

// Create connection pool
const pool = new Pool(dbConfig);

// Handle pool errors
pool.on("error", (err, client) => {
  logError("Unexpected database pool error", err);
});

// Log successful connection
pool.on("connect", (client) => {
  logInfo("New database client connected to pool");
});

// Log client removal
pool.on("remove", (client) => {
  logInfo("Database client removed from pool");
});

/**
 * Test database connection
 * @returns {Promise<boolean>} True if connection successful
 */
async function testConnection() {
  try {
    const client = await pool.connect();
    const result = await client.query("SELECT NOW()");
    client.release();
    logInfo(
      `Database connection successful. Server time: ${result.rows[0].now}`
    );
    return true;
  } catch (error) {
    logError("Database connection failed", error);
    return false;
  }
}

/**
 * Execute a query
 * @param {string} text - SQL query text
 * @param {Array} params - Query parameters
 * @returns {Promise<Object>} Query result
 */
async function query(text, params) {
  const start = Date.now();
  try {
    const result = await pool.query(text, params);
    const duration = Date.now() - start;
    logInfo(`Executed query in ${duration}ms`);
    return result;
  } catch (error) {
    logError("Query execution failed", error);
    throw error;
  }
}

/**
 * Get a client from the pool for transactions
 * @returns {Promise<Object>} Database client
 */
async function getClient() {
  return await pool.connect();
}

/**
 * Close the database pool
 * @returns {Promise<void>}
 */
async function closePool() {
  await pool.end();
  logInfo("Database pool closed");
}

module.exports = {
  pool,
  query,
  getClient,
  testConnection,
  closePool,
  dbConfig: {
    host: dbConfig.host,
    port: dbConfig.port,
    database: dbConfig.database,
    user: dbConfig.user,
  },
};
