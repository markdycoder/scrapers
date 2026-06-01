import BaseScraper from "./base-scraper.js";
import { format } from "date-fns";

/**
 * Member Report Scraper
 * Extends BaseScraper to implement /report/member/data scraping
 * Follows Liskov Substitution Principle - can be used anywhere BaseScraper is expected
 *
 * Features:
 * - Full pagination (100 records per page)
 * - Always scrapes current day (date_from = date_to = today)
 * - JSON output only (no HTML); B2 upload is fire-and-forget (async, non-blocking)
 * - Parses HTML member links to extract member_id and username
 * - Parses deposit/withdraw strings into count + amount
 */
class MemberReportScraper extends BaseScraper {
  /**
   * Get scraper name
   */
  getScraperName() {
    return "member-report";
  }

  /**
   * Get CSRF extraction path
   */
  getCsrfPath() {
    return "/report/member";
  }

  /**
   * Valid sort column mappings (friendly name → API field name)
   */
  static SORT_MAP = {
    deposit_amount: "deposit_amount",
    withdrawal_amount: "withdrawal_amount",
    stake: "stake",
    winloss: "winloss",
    register: "register",
    lastlogin: "lastlogin",
    lastdeposit: "lastdeposit",
  };

  /**
   * Override parseArguments to add --sort and --order flags
   * Usage:
   *   --sort=deposit_amount   Sort by deposit amount (desc by default)
   *   --sort=withdrawal_amount
   *   --order=asc|desc        Sort direction (default: desc)
   */
  parseArguments() {
    const base = super.parseArguments();
    const args = process.argv.slice(2);

    const sortRaw = args.find((a) => a.startsWith("--sort="))?.split("=")[1];
    const order =
      args.find((a) => a.startsWith("--order="))?.split("=")[1] || "desc";

    const validOrders = ["asc", "desc"];
    if (!validOrders.includes(order)) {
      throw new Error(
        `Invalid --order value: '${order}'. Must be asc or desc.`,
      );
    }

    let sort = "";
    if (sortRaw) {
      const mapped = MemberReportScraper.SORT_MAP[sortRaw];
      if (!mapped) {
        const valid = Object.keys(MemberReportScraper.SORT_MAP).join(", ");
        throw new Error(
          `Invalid --sort value: '${sortRaw}'. Valid options: ${valid}`,
        );
      }
      sort = mapped;
    }

    return { ...base, sort, order };
  }

  /**
   * Get dynamic date range for current day
   */
  getDateRange() {
    const now = new Date();
    return {
      dateFrom: format(now, "yyyy-MM-dd"),
      dateTo: format(now, "yyyy-MM-dd"),
    };
  }

  /**
   * Fetch all member report data with full pagination
   */
  async fetchData(token, options) {
    await this.logger.log("📊 Fetching member report data...");

    // Build API URL from site's base URL
    const baseUrl = this.config.loginUrl.split("/").slice(0, 3).join("/");
    const apiUrl = `${baseUrl}/report/member/data`;
    await this.logger.log(`🌐 API URL: ${apiUrl}`);

    const limit = 200;
    const throttleMs = 100;
    const maxRetries = 3;

    const { dateFrom, dateTo } = this.getDateRange();
    await this.logger.log(`📅 Date range: ${dateFrom} to ${dateTo}`);

    const sort = options.sort || "";
    const order = options.order || "desc";
    if (sort) {
      await this.logger.log(`🔃 Sort: ${sort} ${order}`);
    }

    let start = 0;
    let pageNumber = 1;
    let totalRecords = 0;
    let allRows = [];
    let footer = [];
    let currentToken = token;

    while (true) {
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
              this.getCsrfPath(),
            );
          }

          await this.logger.log(
            `📄 Fetching page ${pageNumber} (start=${start}, limit=${limit})...`,
          );

          const payload = {
            username: "",
            vendor: "",
            product: "",
            status: "",
            deposit: "",
            withdrawal: "",
            date_from: dateFrom,
            date_to: dateTo,
            limit: limit,
            start: start,
            sort: sort,
            order: order,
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
            { url: apiUrl, data: payload },
          );

          // Handle 419 - Token expired
          if (response.status === 419) {
            await this.logger.warn(
              "⚠️  CSRF token expired (419), re-authenticating...",
            );
            this.csrfExtractor.invalidateToken(this.getCsrfPath());
            await this.coordinatedLogin();
            currentToken = await this.csrfExtractor.extractToken(
              this.page,
              this.getCsrfPath(),
            );
            retryCount++;
            continue;
          }

          if (response.status !== 200) {
            throw new Error(
              `API request failed with status ${response.status}`,
            );
          }

          pageData = response.data;
          break; // Exit retry loop on success
        } catch (error) {
          retryCount++;
          await this.logger.warn(
            `⚠️  Page ${pageNumber} attempt ${retryCount}/${maxRetries} failed: ${error.message}`,
          );

          if (retryCount >= maxRetries) {
            throw new Error(
              `Failed to fetch page ${pageNumber} after ${maxRetries} attempts: ${error.message}`,
            );
          }

          await this.logger.log("🔐 Re-authenticating before retry...");
          this.csrfExtractor.invalidateToken(this.getCsrfPath());
          await this.coordinatedLogin();
          currentToken = await this.csrfExtractor.extractToken(
            this.page,
            this.getCsrfPath(),
          );
          await this.page.waitForTimeout(1000);
        }
      }

      if (!pageData) {
        throw new Error(`Failed to fetch page ${pageNumber}`);
      }

      totalRecords = pageData.total;
      footer = pageData.footer || [];

      await this.logger.log(
        `   ✓ Page ${pageNumber}: ${pageData.rows.length} records (total: ${totalRecords})`,
      );

      allRows = allRows.concat(pageData.rows);

      // Check if we've reached the end
      if (pageData.rows.length < limit || allRows.length >= totalRecords) {
        await this.logger.log("📍 Reached end of data");
        break;
      }

      start += limit;
      pageNumber++;

      // Throttle to avoid rate limiting
      await this.page.waitForTimeout(throttleMs);
    }

    await this.logger.log(
      `✅ Pagination complete: ${allRows.length} total records fetched across ${pageNumber} page(s)`,
    );

    return {
      rows: allRows,
      footer,
      total: totalRecords,
      dateFrom,
      dateTo,
      sort,
      order,
    };
  }

  /**
   * Process raw data - parse HTML fields and normalize numeric strings
   */
  async processData(rawData, options) {
    await this.logger.log(
      `🔄 Processing ${rawData.rows.length} member records...`,
    );

    const processedRows = rawData.rows.map((row) => {
      const memberId = this.extractMemberId(row.member);
      const username = this.extractUsername(row.member);
      const deposit = this.parseFundingField(row.deposit);
      const withdraw = this.parseFundingField(row.withdraw);
      const bonus = this.parseFundingField(row.bonus);
      const rebate = this.parseFundingField(row.rebate);

      return {
        member_id: memberId,
        username,
        email: row.email || null,
        vip_level: row.vip_level || null,
        currency: row.currency,
        deposit_count: deposit.count,
        deposit_amount: deposit.amount,
        withdraw_count: withdraw.count,
        withdraw_amount: withdraw.amount,
        bonus_count: bonus.count,
        bonus_amount: bonus.amount,
        rebate_count: rebate.count,
        rebate_amount: rebate.amount,
        vendor: row.vendor,
        product: row.product,
        stake: parseFloat(row.stake) || 0,
        winloss: parseFloat(row.winloss) || 0,
        register: row.register || null,
        lastlogin: row.lastlogin || null,
        lastdeposit: row.lastdeposit || null,
        raw_member: row.member,
      };
    });

    await this.logger.log(`✅ Processed ${processedRows.length} records`);

    return {
      "member-report": {
        date_from: rawData.dateFrom,
        date_to: rawData.dateTo,
        sort_by: rawData.sort || null,
        sort_order: rawData.order || null,
        total: rawData.total,
        records_fetched: processedRows.length,
        records: processedRows,
        footer: rawData.footer,
      },
    };
  }

  /**
   * Override saveOutputs - JSON only, fire-and-forget B2 upload
   */
  async saveOutputs(processedData, options) {
    const files = [];
    for (const [key, data] of Object.entries(processedData)) {
      const result = await this.saveDataFile(key, data, options);
      if (result) files.push(result);
    }
    // Upload to B2 asynchronously — does not block snapshot write or parallel orchestrator
    if (files.length > 0 && this.b2Storage.isEnabled()) {
      this.b2Storage
        .uploadBatch(files)
        .catch((err) => this.logger.warn(`B2 upload error: ${err.message}`));
    }
  }

  /**
   * Persist member report records using the snapshot pattern.
   *
   * Flow:
   *   1. Create snapshot row (status='writing')  ← API ignores this
   *   2. Batch-insert all member rows linked to snapshot_id
   *   3. Mark snapshot 'complete'                ← API now serves this
   *   4. Prune snapshots beyond the 2 most recent complete ones
   */
  async saveToDatabase(processedData, options) {
    if (!this.databaseStorage.isConfigured()) {
      await this.logger.warn("⚠️  Database not configured, skipping DB save");
      return;
    }

    const data = processedData["member-report"];
    if (!data || !data.records || !data.records.length) {
      await this.logger.warn("⚠️  No records to save to database");
      return;
    }

    const { records, date_from, date_to } = data;
    const site = this.config.site;

    await this.logger.log(
      `💾 Saving ${records.length} records to DB (site=${site}, date=${date_from})`,
    );

    // Attach date fields to every record for the batch insert
    const rows = records.map((r) => ({ ...r, date_from, date_to }));

    let snapshotId;
    try {
      // Step 1 – open snapshot
      snapshotId = await this.databaseStorage.createMemberReportSnapshot(
        site,
        date_from,
      );
      await this.logger.log(`   📸 Snapshot #${snapshotId} created (writing)`);

      // Step 2 – insert rows in batches of 500
      await this.databaseStorage.saveMemberReportBatch(rows, snapshotId);

      // Step 3 – mark complete
      await this.databaseStorage.completeMemberReportSnapshot(
        snapshotId,
        rows.length,
      );
      await this.logger.log(
        `   ✅ Snapshot #${snapshotId} complete (${rows.length} rows)`,
      );

      // Step 4 – prune old snapshots (keep last 2)
      await this.databaseStorage.pruneMemberReportSnapshots(site, date_from, 2);
      await this.logger.log(`   🧹 Old snapshots pruned (kept last 2)`);
    } catch (error) {
      // If anything goes wrong after snapshot creation, mark it failed
      // so the API never serves partial data.
      if (snapshotId) {
        try {
          await this.databaseStorage.query(
            `UPDATE member_report_snapshots SET status = 'failed' WHERE id = $1`,
            [snapshotId],
          );
        } catch (_) {
          // best-effort
        }
      }
      throw error;
    }
  }

  // ============================================
  // Helper / parsing utilities
  // ============================================

  /**
   * Extract member ID from HTML anchor string
   * Pattern: href="...member/detail/9828..."
   */
  extractMemberId(htmlString) {
    if (!htmlString) return null;
    const match = htmlString.match(/\/member\/detail\/(\d+)/);
    return match ? parseInt(match[1]) : null;
  }

  /**
   * Extract username from HTML anchor string
   * Pattern: <a ...>Username</a>
   */
  extractUsername(htmlString) {
    if (!htmlString) return "";
    const match = htmlString.match(/>([^<]+)<\/a>/);
    return match ? match[1].trim() : "";
  }

  /**
   * Parse funding field string into count and amount
   * Pattern: "2 / 200.00" or "2 / -6,200.00"
   */
  parseFundingField(str) {
    if (!str) return { count: 0, amount: 0 };
    const parts = str.split("/").map((s) => s.trim());
    if (parts.length < 2) return { count: 0, amount: 0 };
    const count = parseInt(parts[0]) || 0;
    const amount = parseFloat(parts[1].replace(/,/g, "")) || 0;
    return { count, amount };
  }
}

export default MemberReportScraper;
