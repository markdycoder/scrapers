import pkg from "pg";
const { Pool } = pkg;
import dotenv from "dotenv";
import { readFileSync } from "fs";

dotenv.config();

/**
 * PostgreSQL connection pool
 */
let pool = null;

/**
 * Initialize database connection pool
 */
export function initDatabase() {
  if (pool) return pool;

  // Check if database is configured
  if (!process.env.DB_HOST || !process.env.DB_NAME) {
    console.log("ℹ️  Database not configured, skipping DB integration");
    return null;
  }

  const env = process.env.NODE_ENV || "development";
  const config = {
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    max: parseInt(process.env.DB_MAX_CONNECTIONS) || 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  };

  // Add SSL configuration for production
  if (process.env.DB_SSL === "true") {
    config.ssl = {
      rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
    };

    // Add CA certificate if provided
    if (process.env.DB_SSL_CA_PATH) {
      try {
        config.ssl.ca = readFileSync(process.env.DB_SSL_CA_PATH).toString();
      } catch (error) {
        console.warn(
          `⚠️  Could not load SSL certificate from ${process.env.DB_SSL_CA_PATH}`
        );
      }
    }
  }

  pool = new Pool(config);

  // Handle pool errors
  pool.on("error", (err) => {
    console.error("❌ Unexpected database error:", err);
  });

  console.log(
    `✅ Database connection pool initialized (${env}: ${config.database}@${config.host})`
  );
  return pool;
}

/**
 * Test database connection
 */
export async function testConnection() {
  if (!pool) {
    throw new Error("Database pool not initialized");
  }

  try {
    const client = await pool.connect();
    const result = await client.query("SELECT NOW()");
    client.release();
    console.log("✅ Database connection successful:", result.rows[0].now);
    return true;
  } catch (error) {
    console.error("❌ Database connection failed:", error.message);
    throw error;
  }
}

/**
 * Extract plain text agent name from HTML account field
 */
function extractAgentName(accountHtml) {
  const match = accountHtml.match(/>([^<]+)<\/a>/);
  return match ? match[1].trim() : accountHtml.replace(/<[^>]*>/g, "").trim();
}

/**
 * Convert string numbers to proper numeric values
 */
function parseNumeric(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return value;
  const parsed = parseFloat(value);
  return isNaN(parsed) ? null : parsed;
}

/**
 * Save agent winloss data to database
 */
export async function saveAgentWinloss(data, dateFrom, dateTo) {
  if (!pool) {
    console.log("ℹ️  Database not configured, skipping save");
    return { saved: 0, summary: false };
  }

  const client = await pool.connect();
  let savedCount = 0;

  try {
    await client.query("BEGIN");

    // Insert individual agent records
    for (const row of data.rows) {
      const agentName = extractAgentName(row.account);

      const query = `
        INSERT INTO agent_winloss (
          agent_id, account, account_name, date_from, date_to,
          register, active, currency, adjustment, deposit, withdrawal,
          stake, validstake, winloss, pshare, gross, system_fee,
          referrer, fee, bonus, rebate, netpnl, rate, comm,
          upline_comm, subtotal, carryforward, agentrebate, up_rate,
          raw_data
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
          $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24,
          $25, $26, $27, $28, $29, $30
        )
        ON CONFLICT (agent_id, date_from, date_to, scraped_at)
        DO UPDATE SET
          account = EXCLUDED.account,
          account_name = EXCLUDED.account_name,
          register = EXCLUDED.register,
          active = EXCLUDED.active,
          currency = EXCLUDED.currency,
          adjustment = EXCLUDED.adjustment,
          deposit = EXCLUDED.deposit,
          withdrawal = EXCLUDED.withdrawal,
          stake = EXCLUDED.stake,
          validstake = EXCLUDED.validstake,
          winloss = EXCLUDED.winloss,
          pshare = EXCLUDED.pshare,
          gross = EXCLUDED.gross,
          system_fee = EXCLUDED.system_fee,
          referrer = EXCLUDED.referrer,
          fee = EXCLUDED.fee,
          bonus = EXCLUDED.bonus,
          rebate = EXCLUDED.rebate,
          netpnl = EXCLUDED.netpnl,
          rate = EXCLUDED.rate,
          comm = EXCLUDED.comm,
          upline_comm = EXCLUDED.upline_comm,
          subtotal = EXCLUDED.subtotal,
          carryforward = EXCLUDED.carryforward,
          agentrebate = EXCLUDED.agentrebate,
          up_rate = EXCLUDED.up_rate,
          raw_data = EXCLUDED.raw_data,
          updated_at = CURRENT_TIMESTAMP
      `;

      const values = [
        row.agent_id,
        row.account,
        agentName,
        dateFrom,
        dateTo,
        parseInt(row.register) || 0,
        row.active || 0,
        row.currency || "PHP",
        parseNumeric(row.adjustment),
        parseNumeric(row.deposit),
        parseNumeric(row.withdrawal),
        parseNumeric(row.stake),
        parseNumeric(row.validstake),
        parseNumeric(row.winloss),
        parseNumeric(row.pshare),
        parseNumeric(row.gross),
        parseNumeric(row.system_fee),
        parseNumeric(row.referrer),
        parseNumeric(row.fee),
        parseNumeric(row.bonus),
        parseNumeric(row.rebate),
        parseNumeric(row.netpnl),
        parseNumeric(row.rate),
        parseNumeric(row.comm),
        parseNumeric(row.upline_comm),
        parseNumeric(row.subtotal),
        parseNumeric(row.carryforward),
        parseNumeric(row.agentrebate),
        parseNumeric(row.up_rate),
        JSON.stringify(row),
      ];

      await client.query(query, values);
      savedCount++;
    }

    // Insert summary data if available
    let summaryInserted = false;
    if (data.footer && data.footer.length > 0) {
      const footer = data.footer[0];

      const summaryQuery = `
        INSERT INTO agent_winloss_summary (
          date_from, date_to, total_agents, register, active,
          adjustment, deposit, withdrawal, validstake, stake, winloss,
          gross, pshare, system_fee, referrer, fee, bonus, rebate,
          netpnl, comm, upline_comm, subtotal, carryforward, agentrebate,
          raw_data
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
          $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25
        )
        ON CONFLICT (date_from, date_to, scraped_at)
        DO UPDATE SET
          total_agents = EXCLUDED.total_agents,
          register = EXCLUDED.register,
          active = EXCLUDED.active,
          adjustment = EXCLUDED.adjustment,
          deposit = EXCLUDED.deposit,
          withdrawal = EXCLUDED.withdrawal,
          validstake = EXCLUDED.validstake,
          stake = EXCLUDED.stake,
          winloss = EXCLUDED.winloss,
          gross = EXCLUDED.gross,
          pshare = EXCLUDED.pshare,
          system_fee = EXCLUDED.system_fee,
          referrer = EXCLUDED.referrer,
          fee = EXCLUDED.fee,
          bonus = EXCLUDED.bonus,
          rebate = EXCLUDED.rebate,
          netpnl = EXCLUDED.netpnl,
          comm = EXCLUDED.comm,
          upline_comm = EXCLUDED.upline_comm,
          subtotal = EXCLUDED.subtotal,
          carryforward = EXCLUDED.carryforward,
          agentrebate = EXCLUDED.agentrebate,
          raw_data = EXCLUDED.raw_data
      `;

      const summaryValues = [
        dateFrom,
        dateTo,
        data.total || 0,
        parseNumeric(footer.register),
        parseNumeric(footer.active),
        parseNumeric(footer.adjustment),
        parseNumeric(footer.deposit),
        parseNumeric(footer.withdrawal),
        parseNumeric(footer.validstake),
        parseNumeric(footer.stake),
        parseNumeric(footer.winloss),
        parseNumeric(footer.gross),
        parseNumeric(footer.pshare),
        parseNumeric(footer.system_fee),
        parseNumeric(footer.referrer),
        parseNumeric(footer.fee),
        parseNumeric(footer.bonus),
        parseNumeric(footer.rebate),
        parseNumeric(footer.netpnl),
        parseNumeric(footer.comm),
        parseNumeric(footer.upline_comm),
        parseNumeric(footer.subtotal),
        parseNumeric(footer.carryforward),
        parseNumeric(footer.agentrebate),
        JSON.stringify(footer),
      ];

      await client.query(summaryQuery, summaryValues);
      summaryInserted = true;
    }

    await client.query("COMMIT");
    console.log(
      `💾 Saved ${savedCount} agent records to database${
        summaryInserted ? " (including summary)" : ""
      }`
    );

    return { saved: savedCount, summary: summaryInserted };
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("❌ Database save failed:", error.message);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get latest agent winloss data for a date range
 */
export async function getLatestAgentWinloss(dateFrom, dateTo) {
  if (!pool) {
    throw new Error("Database pool not initialized");
  }

  const query = `
    SELECT *
    FROM latest_agent_winloss
    WHERE date_from >= $1 AND date_to <= $2
    ORDER BY agent_id
  `;

  const result = await pool.query(query, [dateFrom, dateTo]);
  return result.rows;
}

/**
 * Get agent performance summary
 */
export async function getAgentSummary(agentId, dateFrom, dateTo) {
  if (!pool) {
    throw new Error("Database pool not initialized");
  }

  const query = `
    SELECT 
      agent_id,
      account_name,
      SUM(register) as total_register,
      AVG(active) as avg_active,
      SUM(deposit) as total_deposit,
      SUM(withdrawal) as total_withdrawal,
      SUM(validstake) as total_validstake,
      SUM(winloss) as total_winloss,
      SUM(netpnl) as total_netpnl,
      COUNT(*) as record_count
    FROM agent_winloss
    WHERE agent_id = $1
      AND date_from >= $2 
      AND date_to <= $3
    GROUP BY agent_id, account_name
  `;

  const result = await pool.query(query, [agentId, dateFrom, dateTo]);
  return result.rows[0];
}

/**
 * Close database connection pool
 */
export async function closeDatabase() {
  if (pool) {
    await pool.end();
    console.log("✅ Database connection pool closed");
    pool = null;
  }
}
