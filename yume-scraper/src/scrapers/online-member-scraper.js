import BaseScraper from "./base-scraper.js";
import { readFile, writeFile, unlink } from "fs/promises";
import { existsSync } from "fs";
import { format } from "date-fns";

/**
 * Online Member Scraper
 * Extends BaseScraper to implement online member activity tracking
 * Follows Liskov Substitution Principle - can be used anywhere BaseScraper is expected
 *
 * Optimizations:
 * - Batch database inserts (100 records per transaction)
 * - Checkpoint/resume system for crash recovery
 * - Async B2 uploads (non-blocking)
 * - Dynamic date range (current day 00:00:00 to 23:59:59)
 */
class OnlineMemberScraper extends BaseScraper {
  constructor(config, logger) {
    super(config, logger);
    this.checkpointFile = "online-member-checkpoint.json";
    this.b2UploadQueue = [];
  }

  /**
   * Get scraper name
   */
  getScraperName() {
    return "online-member";
  }

  /**
   * Get CSRF extraction path
   */
  getCsrfPath() {
    return "/member/online";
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

        // Only use checkpoint if less than 1 hour old and same date
        const checkpointDate = format(
          new Date(checkpoint.date_from),
          "yyyy-MM-dd"
        );
        const currentDate = format(new Date(), "yyyy-MM-dd");

        if (age < 60 * 60 * 1000 && checkpointDate === currentDate) {
          await this.logger.log(
            `📍 Found checkpoint: Resume from page ${checkpoint.page_number} (${checkpoint.records_saved} records saved)`
          );
          return checkpoint;
        } else {
          await this.logger.log(
            "⏰ Checkpoint expired or date changed, starting fresh"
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
  async saveCheckpoint(pageNumber, start, totalSaved, dateFrom, dateTo) {
    try {
      const checkpoint = {
        page_number: pageNumber,
        start: start,
        records_saved: totalSaved,
        date_from: dateFrom,
        date_to: dateTo,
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
   * Get dynamic date range for current day
   */
  getDateRange() {
    const now = new Date();
    const dateFrom = format(now, "yyyy-MM-dd") + " 00:00:00";
    const dateTo = format(now, "yyyy-MM-dd") + " 23:59:59";
    return { dateFrom, dateTo };
  }

  /**
   * Fetch online member data from API with pagination
   * Implements smart pagination with immediate database saves
   */
  async fetchData(token, options) {
    await this.logger.log(
      "📊 Fetching online member data with incremental saves..."
    );

    const apiUrl = "https://yume.nigaxo.com/member/online/data";
    const limit = 100;
    const throttleMs = 100; // Delay between requests
    const maxRetries = 3;

    // Get dynamic date range
    const { dateFrom, dateTo } = this.getDateRange();
    await this.logger.log(`📅 Date range: ${dateFrom} to ${dateTo}`);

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
    const lastSavedRecords = await this.getLastSavedRecords(2, dateFrom);
    await this.logger.log(
      `🔍 Last saved records: ${lastSavedRecords.length} records`
    );
    if (lastSavedRecords.length > 0) {
      await this.logger.log(
        `   Most recent: ID ${lastSavedRecords[0].member_id} - ${lastSavedRecords[0].username} at ${lastSavedRecords[0].loginat}`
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
            created_from: dateFrom,
            created_to: dateTo,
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
        const existingKeys = lastSavedRecords.map(
          (r) => `${r.member_id}-${r.loginat}`
        );
        const matchingRecords = pageData.rows.filter((row) => {
          const memberId = this.extractMemberId(row.account);
          const key = `${memberId}-${row.loginat}`;
          return existingKeys.includes(key);
        });

        if (matchingRecords.length > 0) {
          await this.logger.log(
            `🎯 Found ${matchingRecords.length} existing records on page ${pageNumber}`
          );
          foundExisting = true;
        }
      }

      // Process and save this page immediately to database (batch insert)
      if (pageData.rows.length > 0) {
        const processedRows = this.processPageRows(
          pageData.rows,
          dateFrom,
          dateTo
        );
        const saved = await this.savePageToDatabaseBatch(processedRows);
        totalSaved += saved;
        await this.logger.log(
          `   💾 Saved ${saved} records from page ${pageNumber} (${totalSaved} total)`
        );

        // Save checkpoint after each successful page
        await this.saveCheckpoint(
          pageNumber + 1,
          start + limit,
          totalSaved,
          dateFrom,
          dateTo
        );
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

    // Return summary (no rows in memory, already saved to DB)
    return {
      total: totalRecords,
      pages_fetched: pageNumber,
      records_saved: totalSaved,
      date_from: dateFrom,
      date_to: dateTo,
    };
  }

  /**
   * Process rows from a single page
   */
  processPageRows(rows, dateFrom, dateTo) {
    return rows.map((row) => {
      const memberId = this.extractMemberId(row.account);
      const username = this.extractUsername(row.account);
      const { ipAddress, city } = this.parseLocation(row.location);
      const count = this.extractCount(row.count);

      return {
        member_id: memberId,
        account: row.account,
        username: username,
        fullname: row.fullname,
        loginat: row.loginat,
        location: row.location,
        ip_address: ipAddress,
        city: city,
        device: row.device,
        count: count,
        count_html: row.count,
        date_from: dateFrom,
        date_to: dateTo,
        raw_data: row,
      };
    });
  }

  /**
   * Extract member ID from HTML account string
   * Pattern: href="...member/detail/41499..."
   */
  extractMemberId(htmlString) {
    const match = htmlString.match(/member\/detail\/(\d+)/);
    return match ? parseInt(match[1]) : null;
  }

  /**
   * Extract username from HTML account string
   * Pattern: <a ...>hayley</a>
   */
  extractUsername(htmlString) {
    const match = htmlString.match(/>([^<]+)<\/a>/);
    return match ? match[1].trim() : "";
  }

  /**
   * Parse location string to extract IP and city
   * Pattern: "143.44.146.22 [Olongapo City]"
   */
  parseLocation(locationString) {
    if (!locationString) {
      return { ipAddress: null, city: null };
    }

    const match = locationString.match(/^([^\s]+)\s+\[([^\]]+)\]/);
    if (match) {
      return {
        ipAddress: match[1],
        city: match[2],
      };
    }

    return { ipAddress: null, city: null };
  }

  /**
   * Extract count from HTML string
   * Pattern: <a ...>20</a>
   */
  extractCount(htmlString) {
    const match = htmlString.match(/>(\d+)<\/a>/);
    return match ? parseInt(match[1]) : 0;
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

      processedRows.forEach((row) => {
        const rowPlaceholders = [];

        // Add all 15 values for this row
        rowPlaceholders.push(`$${paramIndex++}`); // member_id
        rowPlaceholders.push(`$${paramIndex++}`); // account
        rowPlaceholders.push(`$${paramIndex++}`); // username
        rowPlaceholders.push(`$${paramIndex++}`); // fullname
        rowPlaceholders.push(`$${paramIndex++}`); // loginat
        rowPlaceholders.push(`$${paramIndex++}`); // location
        rowPlaceholders.push(`$${paramIndex++}`); // ip_address
        rowPlaceholders.push(`$${paramIndex++}`); // city
        rowPlaceholders.push(`$${paramIndex++}`); // device
        rowPlaceholders.push(`$${paramIndex++}`); // count
        rowPlaceholders.push(`$${paramIndex++}`); // count_html
        rowPlaceholders.push(`$${paramIndex++}`); // date_from
        rowPlaceholders.push(`$${paramIndex++}`); // date_to
        rowPlaceholders.push(`$${paramIndex++}`); // raw_data

        placeholders.push(
          `(${rowPlaceholders.join(
            ", "
          )}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
        );

        // Add actual values
        values.push(
          row.member_id,
          row.account,
          row.username,
          row.fullname,
          row.loginat,
          row.location,
          row.ip_address,
          row.city,
          row.device,
          row.count,
          row.count_html,
          row.date_from,
          row.date_to,
          JSON.stringify(row.raw_data)
        );
      });

      // Single batch upsert query
      const query = `
        INSERT INTO online_members (
          member_id,
          account,
          username,
          fullname,
          loginat,
          location,
          ip_address,
          city,
          device,
          count,
          count_html,
          date_from,
          date_to,
          raw_data,
          scraped_at,
          last_updated_at
        ) VALUES ${placeholders.join(", ")}
        ON CONFLICT (member_id, loginat, date_from) 
        DO UPDATE SET
          account = EXCLUDED.account,
          username = EXCLUDED.username,
          fullname = EXCLUDED.fullname,
          location = EXCLUDED.location,
          ip_address = EXCLUDED.ip_address,
          city = EXCLUDED.city,
          device = EXCLUDED.device,
          count = EXCLUDED.count,
          count_html = EXCLUDED.count_html,
          date_to = EXCLUDED.date_to,
          last_updated_at = CURRENT_TIMESTAMP,
          raw_data = EXCLUDED.raw_data,
          scraped_at = CURRENT_TIMESTAMP;
      `;

      await this.databaseStorage.query(query, values);
      return processedRows.length;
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
    let saved = 0;

    for (const row of processedRows) {
      try {
        const query = `
          INSERT INTO online_members (
            member_id,
            account,
            username,
            fullname,
            loginat,
            location,
            ip_address,
            city,
            device,
            count,
            count_html,
            date_from,
            date_to,
            raw_data,
            scraped_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, CURRENT_TIMESTAMP
          )
          ON CONFLICT (member_id, loginat, date_from) 
          DO UPDATE SET
            account = EXCLUDED.account,
            username = EXCLUDED.username,
            fullname = EXCLUDED.fullname,
            location = EXCLUDED.location,
            ip_address = EXCLUDED.ip_address,
            city = EXCLUDED.city,
            device = EXCLUDED.device,
            count = EXCLUDED.count,
            count_html = EXCLUDED.count_html,
            date_to = EXCLUDED.date_to,
            last_updated_at = CURRENT_TIMESTAMP,
            raw_data = EXCLUDED.raw_data,
            scraped_at = CURRENT_TIMESTAMP;
        `;

        const values = [
          row.member_id,
          row.account,
          row.username,
          row.fullname,
          row.loginat,
          row.location,
          row.ip_address,
          row.city,
          row.device,
          row.count,
          row.count_html,
          row.date_from,
          row.date_to,
          JSON.stringify(row.raw_data),
        ];

        await this.databaseStorage.query(query, values);
        saved++;
      } catch (error) {
        await this.logger.warn(
          `Failed to save online member ${row.member_id}: ${error.message}`
        );
      }
    }

    return saved;
  }

  /**
   * Get last N saved records from database for duplicate detection
   */
  async getLastSavedRecords(limit = 2, dateFrom) {
    if (!this.databaseStorage.isConfigured()) {
      return [];
    }

    try {
      const query = `
        SELECT member_id, username, loginat
        FROM online_members
        WHERE date_from = $1
        ORDER BY loginat DESC
        LIMIT $2
      `;

      const result = await this.databaseStorage.query(query, [dateFrom, limit]);
      return result.rows;
    } catch (error) {
      await this.logger.warn(
        `Failed to fetch last saved records: ${error.message}`
      );
      return [];
    }
  }

  /**
   * Process online member data (captures HTML since DB saves are done during fetch)
   */
  async processData(rawData, options) {
    await this.logger.log(
      `🔄 Processing summary: ${rawData.records_saved} records saved from ${rawData.pages_fetched} pages`
    );
    await this.logger.log(
      `📅 Date range: ${rawData.date_from} to ${rawData.date_to}`
    );

    // Capture page HTML for offline viewing
    const pageHtml = await this.capturePageHtml();

    await this.logger.log("✅ Data processing complete");

    return {
      summary: {
        total: rawData.total,
        pages_fetched: rawData.pages_fetched,
        records_saved: rawData.records_saved,
        date_from: rawData.date_from,
        date_to: rawData.date_to,
      },
      html: pageHtml,
    };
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

export default OnlineMemberScraper;
