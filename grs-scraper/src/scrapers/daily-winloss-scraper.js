import BaseScraper from "./base-scraper.js";
import { format } from "date-fns";

/**
 * Daily Win/Loss Scraper
 * Extends BaseScraper to implement daily win/loss report scraping
 * Follows Liskov Substitution Principle - can be used anywhere BaseScraper is expected
 *
 * Characteristics:
 * - Always uses TODAY's date (dynamic date range)
 * - Single record response (no pagination)
 * - No duplicate detection needed (UPSERT by date)
 * - Lightweight and fast
 */
class DailyWinlossScraper extends BaseScraper {
  constructor(config, logger) {
    super(config, logger);
  }

  /**
   * Get scraper name
   */
  getScraperName() {
    return "daily-winloss";
  }

  /**
   * Get CSRF extraction path
   */
  getCsrfPath() {
    return "/report/daily-winloss";
  }

  /**
   * Get dynamic date range for current day
   */
  getDateRange() {
    const today = format(new Date(), "yyyy-MM-dd");
    return { dateFrom: today, dateTo: today };
  }

  /**
   * Fetch daily win/loss data from API
   * Simple single-request fetch (no pagination)
   */
  async fetchData(token, options) {
    await this.logger.log("📊 Fetching daily win/loss data...");

    // Use site-specific API URL
    const baseUrl = this.config.loginUrl.replace("/login", "");
    const apiUrl = `${baseUrl}/report/daily-winloss/data`;

    // Get today's date
    const { dateFrom, dateTo } = this.getDateRange();
    await this.logger.log(`📅 Date: ${dateFrom}`);

    const payload = {
      date_from: dateFrom,
      date_to: dateTo,
      limit: NaN,
      start: NaN,
      sort: "",
      order: "",
      _token: token,
    };

    try {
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
        { url: apiUrl, data: payload },
      );

      // Handle 401 - Authentication failed (session expired)
      if (response.status === 401) {
        await this.logger.warn(
          "⚠️  Authentication failed (401), session expired - re-authenticating...",
        );

        // Invalidate cached token to force fresh extraction
        this.csrfExtractor.invalidateToken(this.getCsrfPath());

        // Re-authenticate (this will refresh session cookies)
        await this.coordinatedLogin();
        const newToken = await this.csrfExtractor.extractToken(
          this.page,
          this.getCsrfPath(),
        );

        // Retry with new token and session
        payload._token = newToken;

        const retryResponse = await this.page.evaluate(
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
          { url: apiUrl, data: payload },
        );

        if (retryResponse.status !== 200) {
          throw new Error(
            `API request failed with status ${retryResponse.status} after re-authentication`,
          );
        }

        response.data = retryResponse.data;
      }
      // Handle 419 - Token expired
      else if (response.status === 419) {
        await this.logger.warn(
          "⚠️  CSRF token expired (419), refreshing token...",
        );

        // Invalidate cached token to force fresh extraction
        this.csrfExtractor.invalidateToken(this.getCsrfPath());

        // Reload the page to get a fresh token
        await this.logger.log("🔄 Reloading page to get fresh token...");
        await this.page.goto(
          `${this.config.loginUrl.replace("/login", "")}${this.getCsrfPath()}`,
          { waitUntil: "networkidle", timeout: 30000 },
        );
        await this.page.waitForTimeout(1000); // Wait for page to settle

        // For 419, we only need to refresh the token, not re-login
        const newToken = await this.csrfExtractor.extractToken(
          this.page,
          this.getCsrfPath(),
        );

        // Retry with new token
        payload._token = newToken;

        const retryResponse = await this.page.evaluate(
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
          { url: apiUrl, data: payload },
        );

        if (retryResponse.status !== 200) {
          throw new Error(
            `API request failed with status ${retryResponse.status} after token refresh`,
          );
        }

        response.data = retryResponse.data;
      } else if (response.status !== 200) {
        throw new Error(`API request failed with status ${response.status}`);
      }

      const data = response.data;

      await this.logger.log(
        `✅ Fetched ${data.rows.length} record(s) (total: ${data.total})`,
      );

      return {
        rows: data.rows,
        footer: data.footer,
        total: data.total,
        date_from: dateFrom,
        date_to: dateTo,
      };
    } catch (error) {
      await this.logger.error(`Failed to fetch data: ${error.message}`);
      throw error;
    }
  }

  /**
   * Process fetched data
   * Parse and structure the data for database insertion
   */
  async processData(rawData, options) {
    await this.logger.log(`🔄 Processing ${rawData.rows.length} record(s)...`);

    const processedRecords = [];

    for (const row of rawData.rows) {
      processedRecords.push({
        date: row.date,
        currency: row.currency,
        register: parseInt(row.register) || 0,
        active: parseInt(row.active) || 0,
        online: parseInt(row.online) || 0,
        deposit: parseFloat(row.deposit) || 0,
        withdraw: parseFloat(row.withdraw) || 0,
        bonus: parseFloat(row.bonus) || 0,
        turnover: parseFloat(row.turnover) || 0,
        winloss: parseFloat(row.winloss) || 0,
        ngr: parseFloat(row.ngr) || 0,
        turnover_demo: parseFloat(row.turnover_demo) || 0,
        winloss_demo: parseFloat(row.winloss_demo) || 0,
        status: row.status,
        firstdep: row.firstdep,
        raw_data: row,
      });
    }

    await this.logger.log(`✅ Processed ${processedRecords.length} record(s)`);

    return {
      records: processedRecords,
      footer: rawData.footer,
      summary: {
        date: rawData.date_from,
        total_records: processedRecords.length,
        register: processedRecords[0]?.register || 0,
        active: processedRecords[0]?.active || 0,
        online: processedRecords[0]?.online || 0,
        deposit: processedRecords[0]?.deposit || 0,
        withdraw: processedRecords[0]?.withdraw || 0,
        winloss: processedRecords[0]?.winloss || 0,
        ngr: processedRecords[0]?.ngr || 0,
      },
    };
  }

  /**
   * Save a single JSON file: daily-winloss-YYYY-MM-DD-HH-mm.json
   * Uploads to B2 if enabled.
   */
  async saveOutputs(processedData, options) {
    const interval = options.interval || "manual";
    const filename = this.fileStorage.generateFilename(this.getScraperName());
    const directory = this.fileStorage.getScraperDirectory(
      this.getScraperName(),
      interval,
    );
    const result = await this.fileStorage.saveJson(
      processedData,
      filename,
      directory,
    );
    // Upload to B2 asynchronously — does not block scraper or parallel orchestrator
    if (this.b2Storage.isEnabled()) {
      this.b2Storage
        .uploadBatch([
          {
            path: result.path,
            content: result.content,
            contentType: "application/json",
          },
        ])
        .catch((err) => this.logger.warn(`B2 upload error: ${err.message}`));
    }
  }

  /**
   * Save processed data to database
   * Uses UPSERT to handle duplicate dates
   */
  async saveToDatabase(processedData, options) {
    const records = processedData.records;

    if (records.length === 0) {
      await this.logger.warn("⚠️  No records to save");
      return 0;
    }

    await this.logger.log(
      `💾 Saving ${records.length} record(s) to database...`,
    );

    const tableName = "daily_winloss";

    try {
      let savedCount = 0;

      for (const record of records) {
        // INSERT new record each time (no UPSERT)
        const query = `
          INSERT INTO ${tableName} (
            date, currency, register, active, online,
            deposit, withdraw, bonus, turnover, winloss, ngr,
            turnover_demo, winloss_demo, status, firstdep, raw_data
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
          RETURNING id
        `;

        const values = [
          record.date,
          record.currency,
          record.register,
          record.active,
          record.online,
          record.deposit,
          record.withdraw,
          record.bonus,
          record.turnover,
          record.winloss,
          record.ngr,
          record.turnover_demo,
          record.winloss_demo,
          record.status,
          record.firstdep,
          JSON.stringify(record.raw_data),
        ];

        const result = await this.databaseStorage.query(query, values);

        if (result.rows.length > 0) {
          savedCount++;
        }
      }

      await this.logger.log(`✅ Saved ${savedCount} record(s) successfully`);

      return savedCount;
    } catch (error) {
      await this.logger.error(`Failed to save data: ${error.message}`);
      throw error;
    }
  }

  /**
   * Generate summary statistics
   */
  async generateSummary(processedData, savedCount, options) {
    const summary = processedData.summary;

    await this.logger.separator("📊 Daily Win/Loss Summary");
    await this.logger.log(`Date: ${summary.date}`);
    await this.logger.log(`Records: ${summary.total_records}`);
    await this.logger.log("");
    await this.logger.log("User Metrics:");
    await this.logger.log(`  Register: ${summary.register}`);
    await this.logger.log(`  Active: ${summary.active}`);
    await this.logger.log(`  Online: ${summary.online}`);
    await this.logger.log("");
    await this.logger.log("Financial Metrics:");
    await this.logger.log(`  Deposit: ${summary.deposit.toFixed(2)}`);
    await this.logger.log(`  Withdraw: ${summary.withdraw.toFixed(2)}`);
    await this.logger.log(`  Win/Loss: ${summary.winloss.toFixed(2)}`);
    await this.logger.log(`  NGR: ${summary.ngr.toFixed(2)}`);
    await this.logger.log("");
    await this.logger.log(`💾 Database: ${savedCount} record(s) saved`);
    await this.logger.separator();

    return summary;
  }
}

export default DailyWinlossScraper;
