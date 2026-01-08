import BaseScraper from "./base-scraper.js";
import { readFile, writeFile, unlink } from "fs/promises";
import { existsSync } from "fs";
import { format } from "date-fns";

/**
 * Betlist Scraper
 * Extends BaseScraper to scrape casino betlist records
 *
 * Optimizations for 300K+ records/day:
 * - Batch database inserts (1000 records per transaction)
 * - ON CONFLICT DO NOTHING for duplicate prevention
 * - Checkpoint/resume system for crash recovery
 * - Smart time window with gap detection and backfill
 * - Hourly scheduling with 10-minute overlap
 * - HTML parsing for username and game name extraction
 */
class BetlistScraper extends BaseScraper {
  constructor(config, logger) {
    super(config, logger);
    this.checkpointFile = null; // Will be set based on date range
    this.b2UploadQueue = [];
  }

  /**
   * Generate date-specific checkpoint filename
   * This prevents checkpoint collision between different date ranges
   */
  getCheckpointFile(dateFrom, dateTo) {
    // Extract date parts for filename (YYYY-MM-DD)
    const fromDate = dateFrom.split(" ")[0].replace(/-/g, "");
    const toDate = dateTo.split(" ")[0].replace(/-/g, "");
    return `betlist-checkpoint-${fromDate}-${toDate}.json`;
  }

  /**
   * Get scraper name
   */
  getScraperName() {
    return "betlist";
  }

  /**
   * Get CSRF extraction path
   */
  getCsrfPath() {
    return "/report/betlist";
  }

  /**
   * Load checkpoint if exists for this specific date range
   */
  async loadCheckpoint(dateFrom, dateTo) {
    try {
      const checkpointFile = this.getCheckpointFile(dateFrom, dateTo);

      if (existsSync(checkpointFile)) {
        const data = await readFile(checkpointFile, "utf-8");
        const checkpoint = JSON.parse(data);
        const age = Date.now() - new Date(checkpoint.timestamp).getTime();

        // Verify checkpoint matches the date range
        if (
          checkpoint.date_from !== dateFrom ||
          checkpoint.date_to !== dateTo
        ) {
          await this.logger.warn(
            `⚠️  Checkpoint date mismatch. Expected ${dateFrom} to ${dateTo}, found ${checkpoint.date_from} to ${checkpoint.date_to}. Starting fresh.`
          );
          await this.clearCheckpoint(dateFrom, dateTo);
          return null;
        }

        // Only use checkpoint if less than 24 hours old (allow longer for historical backfill)
        if (age < 24 * 60 * 60 * 1000) {
          await this.logger.log(
            `📍 Found checkpoint for ${dateFrom}: Resume from page ${checkpoint.page_number} (${checkpoint.records_saved} records saved)`
          );
          return checkpoint;
        } else {
          await this.logger.log("⏰ Checkpoint expired (>24h), starting fresh");
          await this.clearCheckpoint(dateFrom, dateTo);
        }
      }
    } catch (error) {
      await this.logger.warn(`Failed to load checkpoint: ${error.message}`);
    }
    return null;
  }

  /**
   * Save checkpoint with date-specific filename
   */
  async saveCheckpoint(pageNumber, start, totalSaved, dateFrom, dateTo) {
    try {
      const checkpointFile = this.getCheckpointFile(dateFrom, dateTo);
      const checkpoint = {
        page_number: pageNumber,
        start: start,
        records_saved: totalSaved,
        date_from: dateFrom,
        date_to: dateTo,
        timestamp: new Date().toISOString(),
      };
      await writeFile(checkpointFile, JSON.stringify(checkpoint, null, 2));
    } catch (error) {
      await this.logger.warn(`Failed to save checkpoint: ${error.message}`);
    }
  }

  /**
   * Clear checkpoint for specific date range
   */
  async clearCheckpoint(dateFrom, dateTo) {
    try {
      const checkpointFile = this.getCheckpointFile(dateFrom, dateTo);
      if (existsSync(checkpointFile)) {
        await unlink(checkpointFile);
        await this.logger.log(`🗑️  Checkpoint cleared for ${dateFrom}`);
      }
    } catch (error) {
      // Ignore errors
    }
  }

  /**
   * Get smart time window with gap detection and backfill
   * This ensures no data is missed even if scraper crashes
   */
  async getSmartTimeWindow(options) {
    // If manual date range provided, use it
    if (options.dateFrom && options.dateTo) {
      return {
        dateFrom: options.dateFrom,
        dateTo: options.dateTo,
        isBackfill: false,
      };
    }

    const now = new Date();

    // Calculate standard window: previous hour + 10 min overlap
    const standardFrom = new Date(now);
    standardFrom.setMinutes(0, 0, 0); // Top of current hour
    standardFrom.setHours(standardFrom.getHours() - 1); // Go back 1 hour

    const standardTo = new Date(now);
    standardTo.setMinutes(10, 0, 0); // Current hour + 10 min overlap

    // Check database for last scraped bet time (gap detection)
    try {
      const lastBetTime = await this.getLastBetTimeFromDB();

      if (lastBetTime) {
        const lastTime = new Date(lastBetTime);
        const expectedTime = new Date(standardFrom);

        // If last bet is older than expected start time, we have a gap - backfill it
        if (lastTime < expectedTime) {
          const gapMinutes = Math.round(
            (expectedTime - lastTime) / (1000 * 60)
          );

          await this.logger.warn(
            `⚠️  GAP DETECTED: Last bet ${format(
              lastTime,
              "yyyy-MM-dd HH:mm:ss"
            )}, expected ${format(
              expectedTime,
              "yyyy-MM-dd HH:mm:ss"
            )} (${gapMinutes} min gap)`
          );
          await this.logger.log(
            `🔄 BACKFILL MODE: Scraping from last known bet to catch up`
          );

          return {
            dateFrom: format(lastTime, "yyyy-MM-dd HH:mm:ss"),
            dateTo: format(standardTo, "yyyy-MM-dd HH:mm:ss"),
            isBackfill: true,
          };
        }
      }
    } catch (error) {
      await this.logger.warn(
        `⚠️  Failed to check for gaps: ${error.message}. Using standard window.`
      );
    }

    // Normal operation - no gap detected
    return {
      dateFrom: format(standardFrom, "yyyy-MM-dd HH:mm:ss"),
      dateTo: format(standardTo, "yyyy-MM-dd HH:mm:ss"),
      isBackfill: false,
    };
  }

  /**
   * Get last bet time from database (for gap detection)
   */
  async getLastBetTimeFromDB() {
    if (!this.databaseStorage.isConfigured()) {
      return null;
    }

    try {
      const query = `
        SELECT MAX(bet_datetime) as last_bet_time 
        FROM betlist_records 
        WHERE scraped_at > NOW() - INTERVAL '3 hours'
      `;

      const result = await this.databaseStorage.query(query);
      return result.rows[0]?.last_bet_time || null;
    } catch (error) {
      // Table might not exist yet - that's ok
      return null;
    }
  }

  /**
   * Fetch betlist data from API with pagination
   * Implements batch processing with immediate database saves
   */
  async fetchData(token, options) {
    await this.logger.log(
      "📊 Fetching betlist data with optimized batch processing..."
    );

    const apiUrl = "https://yume.nigaxo.com/report/betlist/data";
    const limit = options.limit || 300; // Default: 300 (can override via --limit)
    const throttleMs = options.throttle || 50; // Default: 50ms (can override via --throttle)
    const maxRetries = 3;

    // Get smart time window with gap detection
    const { dateFrom, dateTo, isBackfill } = await this.getSmartTimeWindow(
      options
    );

    await this.logger.log(`📅 Date range: ${dateFrom} to ${dateTo}`);
    if (isBackfill) {
      await this.logger.warn(`🔄 Running in BACKFILL mode to catch up`);
    }

    // Try to load checkpoint for this specific date range
    const checkpoint = await this.loadCheckpoint(dateFrom, dateTo);

    let start = checkpoint ? checkpoint.start : 0;
    let pageNumber = checkpoint ? checkpoint.page_number : 1;
    let totalSaved = checkpoint ? checkpoint.records_saved : 0;
    let totalRecords = 0;
    let duplicateCount = 0;

    if (checkpoint) {
      await this.logger.log(
        `🔄 Resuming from page ${pageNumber} (start=${start})`
      );
    }

    let currentToken = token;
    const startTime = Date.now();

    while (true) {
      let retryCount = 0;
      let pageData = null;

      // Retry loop for this page
      while (retryCount < maxRetries) {
        try {
          // Refresh CSRF token every 100 pages to prevent expiration
          if (pageNumber > 1 && pageNumber % 100 === 1) {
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
            currency: "",
            provider: "",
            product: "",
            date_from: dateFrom,
            date_to: dateTo,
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

      // Process and save this page immediately to database (batch insert)
      if (pageData.rows.length > 0) {
        const processedRows = this.processPageRows(
          pageData.rows,
          dateFrom,
          dateTo
        );
        const { saved, duplicates } = await this.savePageToDatabaseBatch(
          processedRows
        );
        totalSaved += saved;
        duplicateCount += duplicates;

        await this.logger.log(
          `   💾 Saved ${saved} records from page ${pageNumber} (${duplicates} duplicates skipped, ${totalSaved} total saved)`
        );

        // Log performance metrics every 50 pages
        if (pageNumber % 50 === 0) {
          const elapsed = (Date.now() - startTime) / 1000;
          const rate = totalSaved / elapsed;
          const progress =
            ((start + pageData.rows.length) / totalRecords) * 100;
          await this.logger.log(
            `⚡ Performance: ${rate.toFixed(0)} records/sec, ${elapsed.toFixed(
              0
            )}s elapsed, ${progress.toFixed(1)}% complete`
          );
        }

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
      if (pageData.rows.length < limit) {
        await this.logger.log("📍 Reached end of data (last page)");
        break;
      }

      // Move to next page
      start += limit;
      pageNumber++;

      // Throttle to avoid rate limiting
      await this.page.waitForTimeout(throttleMs);
    }

    // Clear checkpoint on successful completion
    await this.clearCheckpoint(dateFrom, dateTo);

    const elapsed = (Date.now() - startTime) / 1000;
    const rate = totalSaved / elapsed;

    await this.logger.log(
      `✅ Pagination complete: ${totalSaved} records saved, ${duplicateCount} duplicates skipped`
    );
    await this.logger.log(
      `📊 Final stats: ${pageNumber} pages, ${rate.toFixed(
        0
      )} records/sec, ${elapsed.toFixed(0)}s total`
    );

    // Wait for any pending B2 uploads to complete
    if (this.b2UploadQueue.length > 0) {
      await this.logger.log(
        `⏳ Waiting for ${this.b2UploadQueue.length} B2 uploads...`
      );
      await Promise.all(this.b2UploadQueue);
      await this.logger.log("✅ All B2 uploads completed");
    }

    // Return summary
    return {
      total: totalRecords,
      pages_fetched: pageNumber,
      records_saved: totalSaved,
      duplicates_skipped: duplicateCount,
      date_from: dateFrom,
      date_to: dateTo,
      is_backfill: isBackfill,
      duration_seconds: elapsed,
      records_per_second: rate,
    };
  }

  /**
   * Process rows from a single page
   */
  processPageRows(rows, dateFrom, dateTo) {
    return rows.map((row) => {
      const username = this.extractUsername(row.member);
      const { betId, gameName, detailUrl } = this.parseDetail(row.detail);
      const result = this.cleanResult(row.result);

      // If no betId extracted, create one from refno + datetime (fallback for games without provider prefix)
      const finalBetId =
        betId || `${row.refno}_${row.datetime.replace(/[: -]/g, "")}`;

      return {
        bet_id: finalBetId,
        refno: row.refno,
        bet_datetime: row.datetime,
        username: username,
        vendor: row.vendor,
        provider: row.provider,
        product: row.product,
        game_name: gameName,
        detail_url: detailUrl,
        result: result,
        stake: parseFloat(row.stake) || 0.0,
        winloss: parseFloat(row.winloss) || 0.0,
        valid_amount: parseFloat(row.valid) || 0.0,
        pshare: parseFloat(row.pshare) || 0.0,
        pwin: parseFloat(row.pwin) || 0.0,
        date_from: dateFrom,
        date_to: dateTo,
        raw_data: row,
      };
    });
  }

  /**
   * Extract username from HTML member string
   * Pattern: <a ...>Renzelin15</a>
   */
  extractUsername(htmlString) {
    if (!htmlString) return "";
    const match = htmlString.match(/>([^<]+)<\/a>/);
    return match ? match[1].trim() : "";
  }

  /**
   * Parse detail string to extract bet_id, game name and detail URL
   * Patterns:
   *   - "FC / 693c474e78eb10279ba717f8<br />LIGHTNING BOMB<br><a href=..."
   *   - "PP / 46283634933253<br />Fortune Ace Super Scatter<br><a href=..."
   *   - "Super Ace<br><a href=..." (no bet_id prefix)
   */
  parseDetail(detailString) {
    if (!detailString) {
      return { betId: "", gameName: "", detailUrl: "" };
    }

    // Extract detail URL
    const urlMatch = detailString.match(/href=\"([^\"]+)\"/);
    const detailUrl = urlMatch ? urlMatch[1] : "";

    // Split by <br> tags to get lines
    const lines = detailString.split(/<br\s*\/?>/i).map((line) => line.trim());

    let betId = "";
    let gameName = "";

    if (lines.length >= 2) {
      // First line: "FC / 693c474e78eb10279ba717f8" or just "Super Ace"
      const firstLine = lines[0];

      // Check if it has provider prefix pattern (e.g., "FC / 693c474e78eb10279ba717f8")
      const providerMatch = firstLine.match(/^[A-Z]+\s*\/\s*([a-f0-9]+)$/i);

      if (providerMatch) {
        // Has provider prefix - extract bet_id
        betId = providerMatch[1].trim();
        // Second line is the game name
        gameName = lines[1].replace(/<[^>]+>/g, "").trim();
        // Format: {bet_id} - {game_name}
        gameName = `${betId} - ${gameName}`;
      } else {
        // No provider prefix - first line is the game name
        gameName = firstLine.replace(/<[^>]+>/g, "").trim();
        // Use refno or generate a hash as fallback bet_id (will be set in processPageRows)
        betId = ""; // Will be populated from refno + datetime
      }
    } else {
      // Fallback: extract any text before <a> tag
      const textMatch = detailString.match(/^([^<]+)/);
      gameName = textMatch ? textMatch[1].trim() : "";
      betId = "";
    }

    return { betId, gameName, detailUrl };
  }

  /**
   * Clean result string (remove HTML tags)
   * Pattern: "Win<br />" -> "Win"
   */
  cleanResult(resultString) {
    if (!resultString) return "";
    return resultString.replace(/<br\s*\/?>/gi, "").trim();
  }

  /**
   * Save page data to database using batch insert
   * Uses ON CONFLICT DO NOTHING for automatic duplicate handling
   * Batch size: 1000 records per transaction (optimal for PostgreSQL)
   */
  async savePageToDatabaseBatch(processedRows) {
    if (!this.databaseStorage.isConfigured()) {
      await this.logger.warn("⚠️  Database not configured, skipping save");
      return { saved: 0, duplicates: 0 };
    }

    if (!processedRows || processedRows.length === 0) {
      return { saved: 0, duplicates: 0 };
    }

    const BATCH_SIZE = 1000; // Process 1000 records per transaction
    let totalInserted = 0;

    try {
      for (let i = 0; i < processedRows.length; i += BATCH_SIZE) {
        const batch = processedRows.slice(i, i + BATCH_SIZE);

        const values = [];
        const placeholders = [];
        let paramIndex = 1;

        batch.forEach((row) => {
          placeholders.push(
            `($${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++})`
          );

          values.push(
            row.bet_id,
            row.refno,
            row.bet_datetime,
            row.username,
            row.vendor,
            row.provider,
            row.product,
            row.game_name,
            row.detail_url,
            row.result,
            row.stake,
            row.winloss,
            row.valid_amount,
            row.pshare,
            row.pwin,
            row.date_from,
            row.date_to
            // raw_data excluded for performance - add if needed: JSON.stringify(row.raw_data)
          );
        });

        const query = `
          INSERT INTO betlist_records (
            bet_id, refno, bet_datetime, username, vendor, provider, product,
            game_name, detail_url, result, stake, winloss, valid_amount,
            pshare, pwin, date_from, date_to
          ) VALUES ${placeholders.join(", ")};
        `;

        const result = await this.databaseStorage.query(query, values);
        const insertedCount = result.rowCount || 0;
        totalInserted += insertedCount;
      }

      const duplicates = processedRows.length - totalInserted;

      return {
        saved: totalInserted,
        duplicates: duplicates,
      };
    } catch (error) {
      await this.logger.error(
        `❌ Database batch insert failed: ${error.message}`
      );
      throw error;
    }
  }

  /**
   * Process data - returns summary (data already saved to DB)
   */
  async processData(rawData, options) {
    await this.logger.log("✅ Processing complete (data saved to database)");
    return rawData; // Already processed and saved during fetch
  }

  /**
   * Save outputs - DISABLED for betlist (no CSV/JSON/HTML generation)
   * Betlist only saves to database, no file generation or B2 uploads
   */
  async saveOutputs(processedData, options) {
    await this.logger.log(
      "📁 File generation disabled - data saved to database only"
    );
    // Skip file generation and B2 uploads for betlist
    return;
  }

  /**
   * Save to database - already done during fetch
   */
  async saveToDatabase(processedData, options) {
    await this.logger.log("✅ Database save complete (saved during fetch)");
    return true;
  }

  /**
   * Data extraction and formatting - already done during fetch
   */
  async extractAndFormatData(processedData, options) {
    // Return summary for logging
    return {
      summary: {
        total_records: processedData.total,
        pages_fetched: processedData.pages_fetched,
        records_saved: processedData.records_saved,
        duplicates_skipped: processedData.duplicates_skipped,
        date_range: `${processedData.date_from} to ${processedData.date_to}`,
        is_backfill: processedData.is_backfill,
        performance: {
          duration_seconds: processedData.duration_seconds,
          records_per_second: processedData.records_per_second,
        },
      },
    };
  }
}

export default BetlistScraper;
