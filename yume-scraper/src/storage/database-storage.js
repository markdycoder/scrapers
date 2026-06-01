import pkg from "pg";
const { Pool } = pkg;
import { readFileSync } from "fs";

/**
 * Database storage utility
 * Follows Single Responsibility Principle - only handles database operations
 * Follows Open/Closed Principle - easy to extend with new save methods
 */
class DatabaseStorage {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
    this.pool = null;

    if (this.config.isDatabaseConfigured()) {
      this.initPool();
    }
  }

  /**
   * Initialize database connection pool
   */
  initPool() {
    const dbConfig = {
      host: this.config.database.host,
      port: this.config.database.port,
      database: this.config.database.name,
      user: this.config.database.user,
      password: this.config.database.password,
      max: this.config.database.maxConnections || 5, // Reduced from 10 to 5
      idleTimeoutMillis: 60000, // Increased from 30s to 60s for reuse
      connectionTimeoutMillis: 10000,
    };

    // Add SSL configuration if enabled
    if (this.config.database.ssl) {
      dbConfig.ssl = {
        rejectUnauthorized: false,
      };

      // Add CA certificate if provided
      if (this.config.database.sslCaPath) {
        try {
          dbConfig.ssl.ca = readFileSync(
            this.config.database.sslCaPath
          ).toString();
        } catch (error) {
          this.logger.warn(
            `Could not load SSL certificate from ${this.config.database.sslCaPath}`
          );
        }
      }
    }

    this.pool = new Pool(dbConfig);

    // Handle pool errors
    this.pool.on("error", (err) => {
      this.logger.error(`Unexpected database error: ${err.message}`);
    });
  }

  /**
   * Check if database is configured
   */
  isConfigured() {
    return this.pool !== null;
  }

  /**
   * Test database connection
   */
  async testConnection() {
    if (!this.isConfigured()) {
      throw new Error("Database not configured");
    }

    const client = await this.pool.connect();
    const result = await client.query("SELECT NOW()");
    client.release();
    await this.logger.success(
      `Database connected: ${this.config.database.name}@${this.config.database.host}`
    );
    return result.rows[0].now;
  }

  /**
   * Close database connection pool
   */
  async close() {
    if (this.pool) {
      await this.pool.end();
      await this.logger.log("✅ Database connection pool closed");
      this.pool = null;
    }
  }

  /**
   * Execute a query
   */
  async query(sql, params = []) {
    if (!this.isConfigured()) {
      throw new Error("Database not configured");
    }

    const client = await this.pool.connect();
    try {
      const result = await client.query(sql, params);
      return result;
    } finally {
      client.release();
    }
  }

  /**
   * Execute multiple queries in a transaction
   */
  async transaction(queries) {
    if (!this.isConfigured()) {
      throw new Error("Database not configured");
    }

    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");

      const results = [];
      for (const { sql, params } of queries) {
        const result = await client.query(sql, params);
        results.push(result);
      }

      await client.query("COMMIT");
      return results;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Parse numeric value safely
   */
  parseNumeric(value) {
    if (value === null || value === undefined) return null;
    if (typeof value === "number") return value;
    const parsed = parseFloat(value);
    return isNaN(parsed) ? null : parsed;
  }

  /**
   * Extract plain text from HTML
   */
  extractText(html) {
    const match = html.match(/>([^<]+)<\/a>/);
    return match ? match[1].trim() : html.replace(/<[^>]*>/g, "").trim();
  }
}

export default DatabaseStorage;
