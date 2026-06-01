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
            this.config.database.sslCaPath,
          ).toString();
        } catch (error) {
          this.logger.warn(
            `Could not load SSL certificate from ${this.config.database.sslCaPath}`,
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
      `Database connected: ${this.config.database.name}@${this.config.database.host}`,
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

  // ── Member Report Snapshot Pattern ──────────────────────────────────────────

  /**
   * Create a new snapshot row with status='writing'.
   * Returns the new snapshot id.
   */
  async createMemberReportSnapshot(site, reportDate) {
    const result = await this.query(
      `INSERT INTO member_report_snapshots (site, report_date, status)
       VALUES ($1, $2, 'writing')
       RETURNING id`,
      [site, reportDate],
    );
    return result.rows[0].id;
  }

  /**
   * Batch-insert member report records linked to a snapshot.
   * Inserts in chunks of batchSize to keep transactions small.
   */
  async saveMemberReportBatch(records, snapshotId, batchSize = 500) {
    if (!records.length) return;

    const columns = [
      "snapshot_id",
      "member_id",
      "username",
      "email",
      "vip_level",
      "currency",
      "date_from",
      "date_to",
      "deposit_count",
      "deposit_amount",
      "withdraw_count",
      "withdraw_amount",
      "bonus_count",
      "bonus_amount",
      "rebate_count",
      "rebate_amount",
      "vendor",
      "product",
      "stake",
      "winloss",
      "register",
      "lastlogin",
      "lastdeposit",
      "raw_member",
    ];

    for (let i = 0; i < records.length; i += batchSize) {
      const chunk = records.slice(i, i + batchSize);
      const values = [];
      const placeholders = chunk.map((row, idx) => {
        const base = idx * columns.length;
        values.push(
          snapshotId,
          row.member_id,
          row.username,
          row.email || null,
          row.vip_level || null,
          row.currency || "PHP",
          row.date_from,
          row.date_to,
          row.deposit_count || 0,
          row.deposit_amount || 0,
          row.withdraw_count || 0,
          row.withdraw_amount || 0,
          row.bonus_count || 0,
          row.bonus_amount || 0,
          row.rebate_count || 0,
          row.rebate_amount || 0,
          row.vendor || null,
          row.product || null,
          row.stake || 0,
          row.winloss || 0,
          row.register || null,
          row.lastlogin || null,
          row.lastdeposit || null,
          row.raw_member || null,
        );
        return `(${columns.map((_, c) => `$${base + c + 1}`).join(", ")})`;
      });

      const sql = `
        INSERT INTO member_report (${columns.join(", ")})
        VALUES ${placeholders.join(", ")}
        ON CONFLICT (member_id, snapshot_id) DO NOTHING`;

      await this.query(sql, values);
    }
  }

  /**
   * Mark a snapshot as complete and record how many rows were inserted.
   */
  async completeMemberReportSnapshot(snapshotId, recordCount) {
    await this.query(
      `UPDATE member_report_snapshots
          SET status = 'complete', record_count = $2
        WHERE id = $1`,
      [snapshotId, recordCount],
    );
  }

  /**
   * Prune old complete snapshots, keeping only the most recent `keepCount`.
   * Deleting a snapshot cascades to its member_report rows.
   */
  async pruneMemberReportSnapshots(site, reportDate, keepCount = 2) {
    await this.query(
      `DELETE FROM member_report_snapshots
        WHERE id IN (
          SELECT id FROM member_report_snapshots
           WHERE site = $1
             AND report_date = $2
             AND status = 'complete'
           ORDER BY scraped_at DESC
           OFFSET $3
        )`,
      [site, reportDate, keepCount],
    );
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
