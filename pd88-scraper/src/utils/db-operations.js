/**
 * Database Operations
 * Functions to insert scraped data into PostgreSQL database
 */

const { query, getClient } = require("../config/database");
const {
  parseMemberLink,
  parseMemberCountLink,
  parseGameName,
  parseDetailUrl,
  stripHtmlTags,
  parseCountAmount,
  parseDecimal,
  parseInteger,
  parseDateTime,
} = require("../utils/html-parser");
const { logInfo, logError } = require("../utils/logger");

/**
 * Insert a scrape run record
 * @param {Object} runData - Scrape run data
 * @returns {Promise<Object>} Inserted record
 */
async function insertScrapeRun(runData) {
  const {
    runId,
    scrapeType,
    scrapeDate,
    scrapeIntervalNumber = null,
    status = "pending",
    jsonFilename = null,
    pdfFilename = null,
    folderPath = null,
    b2Uploaded = false,
    b2Prefix = null,
    errorMessage = null,
    startedAt,
    completedAt = null,
  } = runData;

  const sql = `
    INSERT INTO scrape_runs (
      run_id, scrape_type, scrape_date, scrape_interval_number, status,
      json_filename, pdf_filename, folder_path,
      b2_uploaded, b2_prefix, error_message,
      started_at, completed_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    ON CONFLICT (run_id) DO UPDATE SET
      status = EXCLUDED.status,
      scrape_interval_number = EXCLUDED.scrape_interval_number,
      json_filename = EXCLUDED.json_filename,
      pdf_filename = EXCLUDED.pdf_filename,
      folder_path = EXCLUDED.folder_path,
      b2_uploaded = EXCLUDED.b2_uploaded,
      b2_prefix = EXCLUDED.b2_prefix,
      error_message = EXCLUDED.error_message,
      completed_at = EXCLUDED.completed_at,
      updated_at = CURRENT_TIMESTAMP
    RETURNING *
  `;

  const values = [
    runId,
    scrapeType,
    scrapeDate,
    scrapeIntervalNumber,
    status,
    jsonFilename,
    pdfFilename,
    folderPath,
    b2Uploaded,
    b2Prefix,
    errorMessage,
    startedAt,
    completedAt,
  ];

  try {
    const result = await query(sql, values);
    logInfo(`Inserted/Updated scrape_run: ${runId}`);
    return result.rows[0];
  } catch (error) {
    logError(`Failed to insert scrape_run: ${runId}`, error);
    throw error;
  }
}

/**
 * Update scrape run status
 * @param {string} runId - Run ID
 * @param {string} status - New status
 * @param {string} errorMessage - Optional error message
 * @returns {Promise<Object>} Updated record
 */
async function updateScrapeRunStatus(runId, status, errorMessage = null) {
  const sql = `
    UPDATE scrape_runs 
    SET status = $1, 
        error_message = $2,
        completed_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
    WHERE run_id = $3
    RETURNING *
  `;

  try {
    const result = await query(sql, [status, errorMessage, runId]);
    logInfo(`Updated scrape_run status: ${runId} -> ${status}`);
    return result.rows[0];
  } catch (error) {
    logError(`Failed to update scrape_run status: ${runId}`, error);
    throw error;
  }
}

/**
 * Insert summary transaction records
 * @param {string} runId - Scrape run ID
 * @param {string} scrapeDate - Date being scraped
 * @param {Array} rows - Transaction rows from API response
 * @returns {Promise<number>} Number of records inserted
 */
async function insertSummaryTransactions(runId, scrapeDate, rows) {
  if (!rows || rows.length === 0) {
    return 0;
  }

  const client = await getClient();

  try {
    await client.query("BEGIN");

    let count = 0;
    for (const row of rows) {
      // Skip the "Total" footer row
      if (row.type === "Total") {
        continue;
      }

      const sql = `
        INSERT INTO summary_transaction (
          scrape_run_id, scrape_date, transaction_type,
          member_count, transaction_count, amount, fee
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      `;

      const values = [
        runId,
        scrapeDate,
        row.type,
        row.count || "-", // Can be "-" for non-member types
        parseInteger(row.transaction),
        parseDecimal(row.amount),
        parseDecimal(row.fee),
      ];

      await client.query(sql, values);
      count++;
    }

    await client.query("COMMIT");
    logInfo(`Inserted ${count} summary_transaction records for run ${runId}`);
    return count;
  } catch (error) {
    await client.query("ROLLBACK");
    logError("Failed to insert summary_transaction records", error);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Insert summary bonus records
 * @param {string} runId - Scrape run ID
 * @param {string} scrapeDate - Date being scraped
 * @param {Array} rows - Bonus rows from API response
 * @returns {Promise<number>} Number of records inserted
 */
async function insertSummaryBonus(runId, scrapeDate, rows) {
  if (!rows || rows.length === 0) {
    return 0;
  }

  const client = await getClient();

  try {
    await client.query("BEGIN");

    let count = 0;
    for (const row of rows) {
      // Skip the "Total" footer row
      if (row.code === "Total") {
        continue;
      }

      const sql = `
        INSERT INTO summary_bonus (
          scrape_run_id, scrape_date, bonus_code,
          apply_count, approved_count, continue_count, amount
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      `;

      const values = [
        runId,
        scrapeDate,
        row.code,
        parseInteger(row.apply),
        parseInteger(row.approved),
        parseInteger(row.continue),
        parseDecimal(row.amount),
      ];

      await client.query(sql, values);
      count++;
    }

    await client.query("COMMIT");
    logInfo(`Inserted ${count} summary_bonus records for run ${runId}`);
    return count;
  } catch (error) {
    await client.query("ROLLBACK");
    logError("Failed to insert summary_bonus records", error);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Insert summary winlose records
 * @param {string} runId - Scrape run ID
 * @param {string} scrapeDate - Date being scraped
 * @param {Array} rows - Winlose rows from API response
 * @returns {Promise<number>} Number of records inserted
 */
async function insertSummaryWinlose(runId, scrapeDate, rows) {
  if (!rows || rows.length === 0) {
    return 0;
  }

  const client = await getClient();

  try {
    await client.query("BEGIN");

    let count = 0;
    for (const row of rows) {
      // Skip the "Total" footer row
      if (row.product === "Total") {
        continue;
      }

      // Parse member count and URL from HTML link
      const memberData = parseMemberCountLink(row.member);

      const sql = `
        INSERT INTO summary_winlose (
          scrape_run_id, scrape_date, product,
          member_count, member_url, wager_count,
          stake, valid_amount, winloss, pshare, pwin, margin
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      `;

      const values = [
        runId,
        scrapeDate,
        row.product,
        memberData.count,
        memberData.url,
        parseInteger(row.wager),
        parseDecimal(row.stake),
        parseDecimal(row.valid_amount),
        parseDecimal(row.winloss),
        parseDecimal(row.pshare),
        parseDecimal(row.pwin),
        parseDecimal(row.margin),
      ];

      await client.query(sql, values);
      count++;
    }

    await client.query("COMMIT");
    logInfo(`Inserted ${count} summary_winlose records for run ${runId}`);
    return count;
  } catch (error) {
    await client.query("ROLLBACK");
    logError("Failed to insert summary_winlose records", error);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Insert member records
 * @param {string} runId - Scrape run ID
 * @param {string} scrapeDate - Date being scraped
 * @param {Array} rows - Member rows from API response
 * @returns {Promise<number>} Number of records inserted
 */
async function insertMembers(runId, scrapeDate, rows) {
  if (!rows || rows.length === 0) {
    return 0;
  }

  const client = await getClient();

  try {
    await client.query("BEGIN");

    let count = 0;
    for (const row of rows) {
      // Parse member info from HTML link
      const memberData = parseMemberLink(row.member);

      // Parse transaction counts and amounts
      const deposit = parseCountAmount(row.deposit);
      const withdraw = parseCountAmount(row.withdraw);
      const bonus = parseCountAmount(row.bonus);
      const rebate = parseCountAmount(row.rebate);

      const sql = `
        INSERT INTO members (
          scrape_run_id, scrape_date,
          username, member_id, member_url, email, currency,
          deposit_count, deposit_amount,
          withdraw_count, withdraw_amount,
          bonus_count, bonus_amount,
          rebate_count, rebate_amount,
          vendor, product, stake, winloss,
          register_date, last_login, last_deposit
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)
      `;

      const values = [
        runId,
        scrapeDate,
        memberData.username,
        memberData.memberId,
        memberData.url,
        row.email || null,
        row.currency,
        deposit.count,
        deposit.amount,
        withdraw.count,
        withdraw.amount,
        bonus.count,
        bonus.amount,
        rebate.count,
        rebate.amount,
        row.vendor,
        row.product,
        parseDecimal(row.stake),
        parseDecimal(row.winloss),
        parseDateTime(row.register),
        parseDateTime(row.last_login),
        row.last_deposit,
      ];

      await client.query(sql, values);
      count++;
    }

    await client.query("COMMIT");
    logInfo(`Inserted ${count} members records for run ${runId}`);
    return count;
  } catch (error) {
    await client.query("ROLLBACK");
    logError("Failed to insert members records", error);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Insert betlist records
 * @param {string} runId - Scrape run ID
 * @param {string} scrapeDate - Date being scraped
 * @param {Array} rows - Betlist rows from API response
 * @returns {Promise<number>} Number of records inserted
 */
async function insertBetlist(runId, scrapeDate, rows) {
  if (!rows || rows.length === 0) {
    return { inserted: 0, skipped: 0 };
  }

  const client = await getClient();

  try {
    await client.query("BEGIN");

    let insertedCount = 0;
    let skippedCount = 0;

    for (const row of rows) {
      // Parse member info from HTML link
      const memberData = parseMemberLink(row.member);

      // Parse game name from detail field
      const gameName = parseGameName(row.detail);

      // Parse detail URL if it's a link
      const detailUrl = parseDetailUrl(row.detail);

      // Clean the result field (remove HTML tags)
      const result = stripHtmlTags(row.result);

      const sql = `
        INSERT INTO betlist (
          scrape_run_id, scrape_date,
          reference_number, vendor, provider, product,
          member_username, member_id, member_url,
          bet_datetime, game_name, detail_text, detail_url,
          result, stake, winloss, valid_amount, pshare, pwin
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
        ON CONFLICT (bet_datetime, reference_number, member_username) DO NOTHING
        RETURNING id
      `;

      const values = [
        runId,
        scrapeDate,
        row.refno,
        row.vendor,
        row.provider,
        row.product,
        memberData.username,
        memberData.memberId,
        memberData.url,
        parseDateTime(row.datetime),
        gameName,
        row.detail,
        detailUrl,
        result,
        parseDecimal(row.stake),
        parseDecimal(row.winloss),
        parseDecimal(row.valid), // Fixed: API returns "valid" not "valid_amount"
        parseDecimal(row.pshare),
        parseDecimal(row.pwin),
      ];

      const insertResult = await client.query(sql, values);

      // Check if row was inserted (RETURNING will be empty if skipped due to conflict)
      if (insertResult.rowCount > 0) {
        insertedCount++;
      } else {
        skippedCount++;
      }
    }

    await client.query("COMMIT");

    logInfo(
      `Betlist for run ${runId}: ✅ Inserted ${insertedCount} new records, ℹ️  Skipped ${skippedCount} duplicates`
    );

    return { inserted: insertedCount, skipped: skippedCount };
  } catch (error) {
    await client.query("ROLLBACK");
    logError("Failed to insert betlist records", error);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Insert credit statement records
 * @param {string} runId - Scrape run ID
 * @param {string} scrapeDate - Date being scraped
 * @param {Array} rows - Credit statement rows from API response
 * @returns {Promise<number>} Number of records inserted
 */
async function insertCreditStatements(runId, scrapeDate, rows) {
  if (!rows || rows.length === 0) {
    return { inserted: 0, skipped: 0 };
  }

  const client = await getClient();

  try {
    await client.query("BEGIN");

    let insertedCount = 0;
    let skippedCount = 0;
    for (const row of rows) {
      // Parse member info from HTML account field
      // Example: <a href="#" onclick="parent.addPanel('Member > HHHtest', 'https://pd888.nigaxo.com/member/detail/45', '#menu-member')">HHHtest</a>
      const memberData = parseMemberLink(row.account || "");

      // Parse transaction date (format: "2025/10/09 17:46:11")
      const transactionDate = parseDateTime(row.date);

      // Check if is_rollback contains icon-cancel (indicates can be rolled back)
      const isRollback = row.is_rollback
        ? row.is_rollback.includes("icon-cancel")
        : false;

      const sql = `
        INSERT INTO credit_statements (
          scrape_run_id, scrape_date,
          transaction_date, transaction_type, agent,
          member_username, member_id, member_url, account_html,
          credit, debit, balance,
          remark, ledger_type, bank_account, operated_by,
          is_rollback, is_rollback_html
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
        ON CONFLICT ON CONSTRAINT unique_credit_statement_transaction DO NOTHING
        RETURNING id
      `;

      const values = [
        runId,
        scrapeDate,
        transactionDate,
        row.type || null,
        row.agent || null,
        memberData.username,
        memberData.memberId,
        memberData.url,
        row.account || null,
        parseDecimal(row.credit),
        parseDecimal(row.debit),
        parseDecimal(row.balance),
        row.remark || null,
        row.ledger_type || null,
        row.bank_account || null,
        row.operatedby || null,
        isRollback,
        row.is_rollback || null,
      ];

      const insertResult = await client.query(sql, values);

      if (insertResult.rowCount > 0) {
        insertedCount++;
      } else {
        skippedCount++;
      }
    }

    await client.query("COMMIT");
    logInfo(
      `Credit statements for run ${runId}: ✅ Inserted ${insertedCount} new records, ℹ️  Skipped ${skippedCount} duplicates`
    );
    return { inserted: insertedCount, skipped: skippedCount };
  } catch (error) {
    await client.query("ROLLBACK");
    logError("Failed to insert credit statement records", error);
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  insertScrapeRun,
  updateScrapeRunStatus,
  insertSummaryTransactions,
  insertSummaryBonus,
  insertSummaryWinlose,
  insertMembers,
  insertBetlist,
  insertCreditStatements,
};
