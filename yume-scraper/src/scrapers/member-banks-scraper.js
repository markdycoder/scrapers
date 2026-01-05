import BaseScraper from "./base-scraper.js";
import { readFile, writeFile, unlink } from "fs/promises";
import { existsSync } from "fs";

/**
 * Member Banks Scraper
 * Extends BaseScraper to implement member bank accounts data scraping with pagination
 * Follows Liskov Substitution Principle - can be used anywhere BaseScraper is expected
 *
 * Optimizations:
 * - Batch database inserts (100 records per transaction)
 * - Checkpoint/resume system for crash recovery
 * - Async B2 uploads (non-blocking)
 */
class MemberBanksScraper extends BaseScraper {
  constructor(config, logger) {
    super(config, logger);
    this.checkpointFile = "member-banks-checkpoint.json";
    this.b2UploadQueue = [];
  }

  /**
   * Get scraper name
   */
  getScraperName() {
    return "member-banks";
  }

  /**
   * Get CSRF extraction path
   */
  getCsrfPath() {
    return "/member/banks";
  }

  /**
   * Load checkpoint if exists
   */
  async loadCheckpoint() {
    try {
      if (existsSync(this.checkpointFile)) {
        const data = await readFile(this.checkpointFile, "utf-8");
        const checkpoint = JSON.parse(data);
        const age = Date.now() - new Date(checkpoint.timestamp).getTime();

        // Only use checkpoint if less than 1 hour old
        if (age < 60 * 60 * 1000) {
          await this.logger.log(
            `📍 Found checkpoint: Resume from page ${checkpoint.page_number} (${checkpoint.records_saved} records saved)`
          );
          return checkpoint;
        } else {
          await this.logger.log(
            "⏰ Checkpoint expired (>1 hour), starting fresh"
          );
          await this.clearCheckpoint();
        }
      }
    } catch (error) {
      await this.logger.warn(`Failed to load checkpoint: ${error.message}`);
    }
    return null;
  }

  /**
   * Save checkpoint
   */
  async saveCheckpoint(pageNumber, start, totalSaved) {
    try {
      const checkpoint = {
        page_number: pageNumber,
        start: start,
        records_saved: totalSaved,
        timestamp: new Date().toISOString(),
      };
      await writeFile(this.checkpointFile, JSON.stringify(checkpoint, null, 2));
    } catch (error) {
      await this.logger.warn(`Failed to save checkpoint: ${error.message}`);
    }
  }

  /**
   * Clear checkpoint
   */
  async clearCheckpoint() {
    try {
      if (existsSync(this.checkpointFile)) {
        await unlink(this.checkpointFile);
        await this.logger.log("🗑️  Checkpoint cleared");
      }
    } catch (error) {
      // Ignore errors
    }
  }

  /**
   * Fetch member banks data from API with pagination
   * Implements smart pagination with immediate database saves
   */
  async fetchData(token, options) {
    await this.logger.log(
      "📊 Fetching member banks data with incremental saves..."
    );

    const apiUrl = "https://yume.nigaxo.com/member/banks";
    const limit = 100;
    const throttleMs = 100; // Delay between requests
    const maxRetries = 3;

    // Try to load checkpoint
    const checkpoint = await this.loadCheckpoint();

    let start = checkpoint ? checkpoint.start : 0;
    let pageNumber = checkpoint ? checkpoint.page_number : 1;
    let totalSaved = checkpoint ? checkpoint.records_saved : 0;
    let totalRecords = 0;

    if (checkpoint) {
      await this.logger.log(
        `🔄 Resuming from page ${pageNumber} (start=${start})`
      );
    }

    // Get last 2 saved records from database to detect duplicates
    const lastSavedRecords = await this.getLastSavedRecords(2);
    await this.logger.log(
      `🔍 Last saved records: ${lastSavedRecords.length} records`
    );
    if (lastSavedRecords.length > 0) {
      await this.logger.log(
        `   Most recent: ID ${lastSavedRecords[0].bank_id} - ${lastSavedRecords[0].username}`
      );
    }

    let foundExisting = false;
    let currentToken = token;

    while (!foundExisting) {
      let retryCount = 0;
      let pageData = null;

      // Retry loop for this page
      while (retryCount < maxRetries) {
        try {
          // Refresh CSRF token every 50 pages to prevent expiration
          if (pageNumber > 1 && pageNumber % 50 === 1) {
            await this.logger.log("🔄 Refreshing CSRF token...");
            currentToken = await this.csrfExtractor.extractToken(
              this.page,
              this.getCsrfPath()
            );
          }

          await this.logger.log(
            `📄 Fetching page ${pageNumber} (start=${start}, limit=${limit})...`
          );

          const payload = {
            username: "",
            account_no: "",
            account_name: "",
            status: "",
            banned: "",
            limit: limit,
            start: start,
            sort: "",
            order: "",
            _token: currentToken,
          };

          const response = await this.page.evaluate(
            async ({ url, data }) => {
              const formData = new URLSearchParams();
              for (const [key, value] of Object.entries(data)) {
                formData.append(key, value);
              }

              const res = await fetch(url, {
                method: "POST",
                headers: {
                  "Content-Type":
                    "application/x-www-form-urlencoded; charset=UTF-8",
                  "X-Requested-With": "XMLHttpRequest",
                },
                body: formData.toString(),
              });

              return {
                status: res.status,
                data: res.ok ? await res.json() : null,
              };
            },
            { url: apiUrl, data: payload }
          );

          // Handle 419 - Token expired
          if (response.status === 419) {
            await this.logger.warn(
              "⚠️  CSRF token expired (419), re-authenticating..."
            );

            // Invalidate cached token to force fresh extraction
            this.csrfExtractor.invalidateToken(this.getCsrfPath());

            await this.coordinatedLogin();
            currentToken = await this.csrfExtractor.extractToken(
              this.page,
              this.getCsrfPath()
            );
            retryCount++;
            continue;
          }

          // Handle other errors
          if (response.status !== 200) {
            throw new Error(
              `API request failed with status ${response.status}`
            );
          }

          // Success - got page data
          pageData = response.data;
          break; // Exit retry loop
        } catch (error) {
          retryCount++;
          await this.logger.warn(
            `⚠️  Page ${pageNumber} attempt ${retryCount}/${maxRetries} failed: ${error.message}`
          );

          if (retryCount >= maxRetries) {
            throw new Error(
              `Failed to fetch page ${pageNumber} after ${maxRetries} attempts: ${error.message}`
            );
          }

          // Re-authenticate before retry
          await this.logger.log("🔐 Re-authenticating before retry...");

          // Invalidate cached token to force fresh extraction
          this.csrfExtractor.invalidateToken(this.getCsrfPath());

          await this.coordinatedLogin();
          currentToken = await this.csrfExtractor.extractToken(
            this.page,
            this.getCsrfPath()
          );

          // Wait before retry
          await this.page.waitForTimeout(1000);
        }
      }

      if (!pageData) {
        throw new Error(`Failed to fetch page ${pageNumber}`);
      }

      totalRecords = pageData.total;

      await this.logger.log(
        `   ✓ Page ${pageNumber}: ${pageData.rows.length} records (total: ${totalRecords})`
      );

      // Check if current page has any existing records
      if (lastSavedRecords.length > 0 && pageData.rows.length > 0) {
        const existingIds = lastSavedRecords.map((r) => r.bank_id);
        const matchingRecords = pageData.rows.filter((row) =>
          existingIds.includes(row.id)
        );

        if (matchingRecords.length > 0) {
          await this.logger.log(
            `🎯 Found ${matchingRecords.length} existing records on page ${pageNumber}`
          );
          foundExisting = true;
        }
      }

      // Process and save this page immediately to database (batch insert)
      if (pageData.rows.length > 0) {
        const processedRows = this.processPageRows(pageData.rows);
        const saved = await this.savePageToDatabaseBatch(processedRows);
        totalSaved += saved;
        await this.logger.log(
          `   💾 Saved ${saved} records from page ${pageNumber} (${totalSaved} total)`
        );

        // Save checkpoint after each successful page
        await this.saveCheckpoint(pageNumber + 1, start + limit, totalSaved);
      }

      // Check if we've reached the end
      if (pageData.rows.length < limit || totalSaved >= totalRecords) {
        await this.logger.log("📍 Reached end of data");
        break;
      }

      // Stop if existing records found
      if (foundExisting) {
        break;
      }

      // Move to next page
      start += limit;
      pageNumber++;

      // Throttle to avoid rate limiting (100ms delay)
      await this.page.waitForTimeout(throttleMs);
    }

    // Clear checkpoint on successful completion
    await this.clearCheckpoint();

    await this.logger.log(
      `✅ Pagination complete: ${totalSaved} records saved across ${pageNumber} page(s)`
    );

    // Wait for any pending B2 uploads to complete
    if (this.b2UploadQueue.length > 0) {
      await this.logger.log(
        `⏳ Waiting for ${this.b2UploadQueue.length} B2 uploads...`
      );
      await Promise.all(this.b2UploadQueue);
      await this.logger.log("✅ All B2 uploads completed");
    }

    await this.logger.log(
      `✅ Pagination complete: ${totalSaved} records saved across ${pageNumber} page(s)`
    );

    // Return summary (no rows in memory, already saved to DB)
    return {
      total: totalRecords,
      pages_fetched: pageNumber,
      records_saved: totalSaved,
    };
  }

  /**
   * Process rows from a single page
   */
  processPageRows(rows) {
    return rows.map((row) => {
      const accountNoPlain = this.extractPlainAccountNo(row.account_no);
      return {
        ...row,
        account_no_plain: accountNoPlain,
      };
    });
  }

  /**
   * Save a page of data to database using batch insert (OPTIMIZED)
   * Single transaction with all records - 10-20x faster than individual inserts
   * Returns count of records saved
   */
  async savePageToDatabaseBatch(processedRows) {
    if (!this.databaseStorage.isConfigured()) {
      await this.logger.warn(
        "Database not configured, skipping page save to DB"
      );
      return 0;
    }

    if (processedRows.length === 0) {
      return 0;
    }

    try {
      // Build VALUES clause with all rows in a single query
      const values = [];
      const placeholders = [];
      let paramIndex = 1;

      processedRows.forEach((row, idx) => {
        const rowPlaceholders = [];

        // Add all 13 values for this row
        rowPlaceholders.push(`$${paramIndex++}`); // bank_id
        rowPlaceholders.push(`$${paramIndex++}`); // username
        rowPlaceholders.push(`$${paramIndex++}`); // account_no
        rowPlaceholders.push(`$${paramIndex++}`); // account_no_plain
        rowPlaceholders.push(`$${paramIndex++}`); // account_name
        rowPlaceholders.push(`$${paramIndex++}`); // bank
        rowPlaceholders.push(`$${paramIndex++}`); // bsb
        rowPlaceholders.push(`$${paramIndex++}`); // pay_id
        rowPlaceholders.push(`$${paramIndex++}`); // qr
        rowPlaceholders.push(`$${paramIndex++}`); // status
        rowPlaceholders.push(`$${paramIndex++}`); // created_at
        rowPlaceholders.push(`$${paramIndex++}`); // updated_at
        rowPlaceholders.push(`$${paramIndex++}`); // raw_data

        placeholders.push(`(${rowPlaceholders.join(", ")}, CURRENT_TIMESTAMP)`);

        // Add actual values
        values.push(
          row.id, // bank_id
          row.username,
          row.account_no,
          row.account_no_plain,
          row.account_name,
          row.bank,
          row.bsb || null,
          row.pay_id || null,
          row.qr || null,
          row.status,
          row.created_at || null,
          row.updated_at || null,
          JSON.stringify(row) // raw_data
        );
      });

      // Single batch upsert query
      const query = `
        INSERT INTO member_banks (
          bank_id,
          username,
          account_no,
          account_no_plain,
          account_name,
          bank,
          bsb,
          pay_id,
          qr,
          status,
          created_at,
          updated_at,
          raw_data,
          scraped_at
        ) VALUES ${placeholders.join(", ")}
        ON CONFLICT (bank_id) 
        DO UPDATE SET
          username = EXCLUDED.username,
          account_no = EXCLUDED.account_no,
          account_no_plain = EXCLUDED.account_no_plain,
          account_name = EXCLUDED.account_name,
          bank = EXCLUDED.bank,
          bsb = EXCLUDED.bsb,
          pay_id = EXCLUDED.pay_id,
          qr = EXCLUDED.qr,
          status = EXCLUDED.status,
          updated_at = EXCLUDED.updated_at,
          last_updated_at = CURRENT_TIMESTAMP,
          raw_data = EXCLUDED.raw_data,
          scraped_at = CURRENT_TIMESTAMP
        WHERE member_banks.updated_at < EXCLUDED.updated_at
          OR member_banks.updated_at IS NULL;
      `;

      const result = await this.databaseStorage.query(query, values);
      return processedRows.length; // Return count of processed rows
    } catch (error) {
      await this.logger.error(
        `Batch insert failed: ${error.message}, falling back to individual inserts`
      );

      // Fallback to individual inserts if batch fails
      return await this.savePageToDatabaseIndividual(processedRows);
    }
  }

  /**
   * Fallback: Save records individually (legacy method)
   */
  async savePageToDatabaseIndividual(processedRows) {
    if (!this.databaseStorage.isConfigured()) {
      await this.logger.warn(
        "Database not configured, skipping page save to DB"
      );
      return 0;
    }

    let inserted = 0;
    let updated = 0;

    for (const row of processedRows) {
      try {
        const query = `
          INSERT INTO member_banks (
            bank_id,
            username,
            account_no,
            account_no_plain,
            account_name,
            bank,
            bsb,
            pay_id,
            qr,
            status,
            created_at,
            updated_at,
            scraped_at,
            raw_data
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, CURRENT_TIMESTAMP, $13
          )
          ON CONFLICT (bank_id) 
          DO UPDATE SET
            username = EXCLUDED.username,
            account_no = EXCLUDED.account_no,
            account_no_plain = EXCLUDED.account_no_plain,
            account_name = EXCLUDED.account_name,
            bank = EXCLUDED.bank,
            bsb = EXCLUDED.bsb,
            pay_id = EXCLUDED.pay_id,
            qr = EXCLUDED.qr,
            status = EXCLUDED.status,
            updated_at = EXCLUDED.updated_at,
            last_updated_at = CURRENT_TIMESTAMP,
            raw_data = EXCLUDED.raw_data
          WHERE member_banks.updated_at < EXCLUDED.updated_at
          RETURNING (xmax = 0) AS inserted;
        `;

        const values = [
          row.id,
          row.username,
          row.account_no,
          row.account_no_plain,
          row.account_name,
          row.bank,
          row.bsb || null,
          row.pay_id || null,
          row.qr || null,
          row.status,
          row.created_at || null,
          row.updated_at || null,
          JSON.stringify(row),
        ];

        const result = await this.databaseStorage.query(query, values);

        if (result.rows.length > 0 && result.rows[0].inserted) {
          inserted++;
        } else if (result.rows.length > 0) {
          updated++;
        }
      } catch (error) {
        await this.logger.warn(
          `Failed to save bank record ${row.id}: ${error.message}`
        );
      }
    }

    return inserted + updated;
  }

  /**
   * Get last N saved records from database
   */
  async getLastSavedRecords(limit = 2) {
    if (!this.databaseStorage.isConfigured()) {
      return [];
    }

    try {
      const query = `
        SELECT bank_id, username, account_name, created_at
        FROM member_banks
        ORDER BY bank_id DESC
        LIMIT $1
      `;

      const result = await this.databaseStorage.query(query, [limit]);
      return result.rows;
    } catch (error) {
      await this.logger.warn(
        `Failed to fetch last saved records: ${error.message}`
      );
      return [];
    }
  }

  /**
   * Process member banks data (now just captures HTML since DB saves are done during fetch)
   */
  async processData(rawData, options) {
    await this.logger.log(
      `🔄 Processing summary: ${rawData.records_saved} records saved from ${rawData.pages_fetched} pages`
    );

    // Capture page HTML for offline viewing
    const pageHtml = await this.capturePageHtml();

    await this.logger.log("✅ Data processing complete");

    return {
      summary: {
        total: rawData.total,
        pages_fetched: rawData.pages_fetched,
        records_saved: rawData.records_saved,
      },
      html: pageHtml,
    };
  }

  /**
   * Extract plain account number from HTML string
   */
  extractPlainAccountNo(htmlString) {
    // Pattern: <a href="#" onclick="...">ACCOUNT_NUMBER</a>
    const match = htmlString.match(/>([^<]+)</);
    return match ? match[1].trim() : htmlString;
  }

  /**
   * Capture page HTML for offline viewing
   */
  async capturePageHtml() {
    const html = await this.page.content();
    await this.logger.log("📸 Page HTML captured");
    return html;
  }

  /**
   * Override saveOutputs to use async B2 uploads (non-blocking)
   */
  async saveOutputs(processedData, options) {
    const files = [];

    // Save files based on processed data structure
    for (const [key, data] of Object.entries(processedData)) {
      const result = await this.saveDataFile(key, data, options);
      if (result) {
        files.push(result);
      }
    }

    // Queue B2 uploads asynchronously (don't wait)
    if (files.length > 0 && this.b2Storage.isEnabled()) {
      await this.logger.log(
        `📤 Queueing ${files.length} files for B2 upload...`
      );

      // Upload in background without blocking
      const uploadPromise = this.b2Storage.uploadBatch(files).catch((error) => {
        this.logger.warn(`B2 upload failed: ${error.message}`);
      });

      // Store promise to wait for it at the end
      this.b2UploadQueue.push(uploadPromise);
    }
  }

  /**
   * Save data files with enhanced HTML
   */
  async saveDataFile(key, data, options) {
    if (key === "html") {
      // Save HTML with CSS fixes
      const filename = this.fileStorage.generateFilename(
        this.getScraperName(),
        "html"
      );
      const directory = this.fileStorage.getScraperDirectory(
        this.getScraperName(),
        options.interval,
        "html"
      );

      // Inject CSS fixes for offline viewing
      const fixedHtml = this.injectCssFixes(data);

      const result = await this.fileStorage.saveHtml(
        fixedHtml,
        filename,
        directory
      );

      return {
        path: result.path,
        content: result.content,
        contentType: "text/html",
      };
    } else if (key === "summary") {
      // Save JSON summary
      const filename = this.fileStorage.generateFilename(
        this.getScraperName(),
        "json"
      );
      const directory = this.fileStorage.getScraperDirectory(
        this.getScraperName(),
        options.interval,
        "json"
      );

      const result = await this.fileStorage.saveJson(data, filename, directory);

      return {
        path: result.path,
        content: result.content,
        contentType: "application/json",
      };
    }

    return null;
  }

  /**
   * Inject CSS fixes for offline HTML viewing
   */
  injectCssFixes(pageHtml) {
    return pageHtml.replace(
      "</head>",
      `<style>
  body { overflow: auto !important; }
  .datagrid-body { margin-top: 0 !important; overflow: auto !important; }
  .datagrid-view1 { overflow: auto !important; top: 9rem !important; }
  .datagrid-view2 { overflow: auto !important; top: 9rem !important; }
  .datagrid-header { position: relative !important; }
  .datagrid-header-inner { margin-left: 0 !important; }
</style>
</head>`
    );
  }

  /**
   * Override saveToDatabase - already saved during fetchData
   * This is called by BaseScraper but we've already saved incrementally
   */
  async saveToDatabase(processedData, options) {
    await this.logger.log(
      "✓ Database saves completed during pagination (incremental saves)"
    );
    // No-op: Data was already saved page-by-page during fetchData
  }
}

export default MemberBanksScraper;
