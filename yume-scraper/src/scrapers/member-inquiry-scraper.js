import BaseScraper from "./base-scraper.js";
import { format } from "date-fns";

/**
 * Member Inquiry Scraper
 * Extends BaseScraper to implement member inquiry data tracking
 * Follows Liskov Substitution Principle - can be used anywhere BaseScraper is expected
 * 
 * Optimizations:
 * - Batch database inserts (100 records per transaction)
 * - Duplicate detection (stops when existing records found)
 * - Dynamic date range (current day)
 */
class MemberInquiryScraper extends BaseScraper {
  constructor(config, logger) {
    super(config, logger);
  }

  /**
   * Get scraper name
   */
  getScraperName() {
    return "member-inquiry";
  }

  /**
   * Get CSRF extraction path
   */
  getCsrfPath() {
    return "/member/enquiry";
  }

  /**
   * Get dynamic date range for current day
   */
  getDateRange() {
    const now = new Date();
    const createdFrom = format(now, "yyyy-MM-dd");
    const createdTo = format(now, "yyyy-MM-dd");
    return { createdFrom, createdTo };
  }

  /**
   * Fetch member inquiry data from API with pagination
   * Stops when existing records are found, collects all rows in memory
   */
  async fetchData(token, options) {
    await this.logger.log("📊 Fetching member inquiry data...");

    const apiUrl = "https://yume.nigaxo.com/member/data?mode=member";
    const limit = 100;
    const throttleMs = 100; // Delay between requests
    const maxRetries = 3;

    // Get dynamic date range
    const { createdFrom, createdTo } = this.getDateRange();
    await this.logger.log(`📅 Date range: ${createdFrom} to ${createdTo}`);

    // Get last 2 saved records from database to detect duplicates
    const lastSavedRecords = await this.getLastSavedRecords(2, createdFrom);
    await this.logger.log(
      `🔍 Last saved records: ${lastSavedRecords.length} records from database`
    );
    if (lastSavedRecords.length > 0) {
      await this.logger.log(
        `   Most recent: Account ID ${lastSavedRecords[0].account_id} (${lastSavedRecords[0].username}) registered at ${lastSavedRecords[0].register}`
      );
    }

    let allRows = [];
    let start = 0;
    let pageNumber = 1;
    let totalRecords = 0;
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
            fullname: "",
            agent: "",
            birthday: "",
            uid: "",
            "status[]": ["0", "1", "2", "3", "4"],
            channel: "",
            campaign: "",
            deposit: "",
            withdrawal: "",
            flag: "",
            religion: "",
            domains: "",
            currency: "",
            created_from: createdFrom,
            created_to: createdTo,
            limit: limit,
            start: start,
            sort: "",
            order: "",
            _token: currentToken,
          };

          const response = await this.page.evaluate(
            async ({ url, data }) => {
              const formData = new URLSearchParams();
              
              // Handle status[] array
              if (data["status[]"] && Array.isArray(data["status[]"])) {
                data["status[]"].forEach(status => {
                  formData.append("status[]", status);
                });
                delete data["status[]"];
              }
              
              // Add other fields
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
            await this.authenticator.login(this.page);
            await this.sessionManager.saveCookies(this.context);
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
          await this.authenticator.login(this.page);
          await this.sessionManager.saveCookies(this.context);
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

      // Check if current page has any existing records and collect only new ones
      if (lastSavedRecords.length > 0 && pageData.rows.length > 0) {
        // Create keys with normalized timestamps (account_id-timestamp)
        const existingKeys = lastSavedRecords.map((r) => {
          const timestamp = new Date(r.register).getTime();
          return `${r.account_id}-${timestamp}`;
        });
        
        // Collect rows until we hit an existing record
        for (const row of pageData.rows) {
          const timestamp = new Date(row.register).getTime();
          const key = `${row.account_id}-${timestamp}`;
          
          if (existingKeys.includes(key)) {
            await this.logger.log(
              `🎯 Found existing record (Account ID: ${row.account_id}) on page ${pageNumber}, stopping pagination`
            );
            foundExisting = true;
            break;
          }
          
          // This is a new record, add it
          allRows.push(row);
        }
        
        if (foundExisting) {
          break;
        }
      } else {
        // No existing records to compare, collect all rows from this page
        if (pageData.rows.length > 0) {
          allRows.push(...pageData.rows);
        }
      }

      // Check if we've reached the end
      if (pageData.rows.length < limit) {
        await this.logger.log("📍 Reached end of data");
        break;
      }

      // Move to next page
      start += limit;
      pageNumber++;

      // Throttle to avoid rate limiting (100ms delay)
      await this.page.waitForTimeout(throttleMs);
    }

    await this.logger.log(
      `✅ Pagination complete: ${allRows.length} records fetched from ${pageNumber} page(s)`
    );

    // Return all collected rows
    return {
      rows: allRows,
      total: totalRecords,
      pages_fetched: pageNumber,
      created_from: createdFrom,
      created_to: createdTo,
      lastSavedRecords: lastSavedRecords,
    };
  }

  /**
   * Process rows from a single page
   */
  processPageRows(rows, createdFrom, createdTo) {
    return rows
      .filter(row => row.register) // Skip records with null/undefined register
      .map((row) => {
        const memberId = this.extractMemberId(row.account);
        const username = this.extractUsername(row.account);
        const { ipAddress, city } = this.parseIp(row.ip);
        const statusText = this.extractStatusText(row.status);

        return {
          account_id: row.account_id,
          member_id: memberId,
          account: row.account,
          username: username,
          fullname: row.fullname,
          uid: row.uid,
          mobile: row.mobile,
          agent: row.agent || null,
          channel: row.channel,
          campaign: row.campaign,
          domains: row.domains,
          currency: row.currency,
          balance: parseFloat(row.balance) || 0,
          deposit_count: parseInt(row.depositCount) || 0,
          deposit_amount: parseFloat(row.depositAmount) || 0,
          withdraw_count: parseInt(row.withdrawCount) || 0,
          withdraw_amount: parseFloat(row.withdrawAmount) || 0,
          bonus: row.bonus,
          lastdeposit: row.lastdeposit || null,
          status: row.status,
          status_text: statusText,
          birthday: row.birthday,
          register: row.register,
          lastlogin: row.lastlogin,
          ip: row.ip,
          ip_address: ipAddress,
          city: city,
          created_from: createdFrom,
          created_to: createdTo,
          raw_data: row,
        };
      });
  }

  /**
   * Extract member ID from HTML account string
   * Pattern: href="...member/detail/41499..."
   */
  extractMemberId(htmlString) {
    if (!htmlString) return null;
    const match = htmlString.match(/member\/detail\/(\d+)/);
    return match ? parseInt(match[1]) : null;
  }

  /**
   * Extract username from HTML account string
   * Pattern: <a ...>hayley</a>
   */
  extractUsername(htmlString) {
    if (!htmlString) return "";
    const match = htmlString.match(/>([^<]+)<\/a>/);
    return match ? match[1].trim() : "";
  }

  /**
   * Parse IP string to extract IP address and city
   * Pattern: "119.95.166.5 [Manila]"
   */
  parseIp(ipString) {
    if (!ipString) {
      return { ipAddress: null, city: null };
    }

    const match = ipString.match(/^([^\s]+)\s+\[([^\]]+)\]/);
    if (match) {
      return {
        ipAddress: match[1],
        city: match[2],
      };
    }

    return { ipAddress: null, city: null };
  }

  /**
   * Extract status text from HTML badge
   * Pattern: <span class="badge badge-primary">Active</span>
   */
  extractStatusText(htmlString) {
    if (!htmlString) return null;
    const match = htmlString.match(/>([^<]+)<\/span>/);
    return match ? match[1].trim() : null;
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
        
        // Add all 30 values for this row
        rowPlaceholders.push(`$${paramIndex++}`); // account_id
        rowPlaceholders.push(`$${paramIndex++}`); // member_id
        rowPlaceholders.push(`$${paramIndex++}`); // account
        rowPlaceholders.push(`$${paramIndex++}`); // username
        rowPlaceholders.push(`$${paramIndex++}`); // fullname
        rowPlaceholders.push(`$${paramIndex++}`); // uid
        rowPlaceholders.push(`$${paramIndex++}`); // mobile
        rowPlaceholders.push(`$${paramIndex++}`); // agent
        rowPlaceholders.push(`$${paramIndex++}`); // channel
        rowPlaceholders.push(`$${paramIndex++}`); // campaign
        rowPlaceholders.push(`$${paramIndex++}`); // domains
        rowPlaceholders.push(`$${paramIndex++}`); // currency
        rowPlaceholders.push(`$${paramIndex++}`); // balance
        rowPlaceholders.push(`$${paramIndex++}`); // deposit_count
        rowPlaceholders.push(`$${paramIndex++}`); // deposit_amount
        rowPlaceholders.push(`$${paramIndex++}`); // withdraw_count
        rowPlaceholders.push(`$${paramIndex++}`); // withdraw_amount
        rowPlaceholders.push(`$${paramIndex++}`); // bonus
        rowPlaceholders.push(`$${paramIndex++}`); // lastdeposit
        rowPlaceholders.push(`$${paramIndex++}`); // status
        rowPlaceholders.push(`$${paramIndex++}`); // status_text
        rowPlaceholders.push(`$${paramIndex++}`); // birthday
        rowPlaceholders.push(`$${paramIndex++}`); // register
        rowPlaceholders.push(`$${paramIndex++}`); // lastlogin
        rowPlaceholders.push(`$${paramIndex++}`); // ip
        rowPlaceholders.push(`$${paramIndex++}`); // ip_address
        rowPlaceholders.push(`$${paramIndex++}`); // city
        rowPlaceholders.push(`$${paramIndex++}`); // created_from
        rowPlaceholders.push(`$${paramIndex++}`); // created_to
        rowPlaceholders.push(`$${paramIndex++}`); // raw_data
        
        placeholders.push(`(${rowPlaceholders.join(", ")}, CURRENT_TIMESTAMP)`);
        
        // Add actual values
        values.push(
          row.account_id,
          row.member_id,
          row.account,
          row.username,
          row.fullname,
          row.uid,
          row.mobile,
          row.agent,
          row.channel,
          row.campaign,
          row.domains,
          row.currency,
          row.balance,
          row.deposit_count,
          row.deposit_amount,
          row.withdraw_count,
          row.withdraw_amount,
          row.bonus,
          row.lastdeposit,
          row.status,
          row.status_text,
          row.birthday,
          row.register,
          row.lastlogin,
          row.ip,
          row.ip_address,
          row.city,
          row.created_from,
          row.created_to,
          JSON.stringify(row.raw_data)
        );
      });

      // Single batch upsert query
      const query = `
        INSERT INTO member_inquiry (
          account_id,
          member_id,
          account,
          username,
          fullname,
          uid,
          mobile,
          agent,
          channel,
          campaign,
          domains,
          currency,
          balance,
          deposit_count,
          deposit_amount,
          withdraw_count,
          withdraw_amount,
          bonus,
          lastdeposit,
          status,
          status_text,
          birthday,
          register,
          lastlogin,
          ip,
          ip_address,
          city,
          created_from,
          created_to,
          raw_data,
          scraped_at
        ) VALUES ${placeholders.join(", ")}
        ON CONFLICT (account_id, register, created_from) 
        DO UPDATE SET
          member_id = EXCLUDED.member_id,
          account = EXCLUDED.account,
          username = EXCLUDED.username,
          fullname = EXCLUDED.fullname,
          uid = EXCLUDED.uid,
          mobile = EXCLUDED.mobile,
          agent = EXCLUDED.agent,
          channel = EXCLUDED.channel,
          campaign = EXCLUDED.campaign,
          domains = EXCLUDED.domains,
          currency = EXCLUDED.currency,
          balance = EXCLUDED.balance,
          deposit_count = EXCLUDED.deposit_count,
          deposit_amount = EXCLUDED.deposit_amount,
          withdraw_count = EXCLUDED.withdraw_count,
          withdraw_amount = EXCLUDED.withdraw_amount,
          bonus = EXCLUDED.bonus,
          lastdeposit = EXCLUDED.lastdeposit,
          status = EXCLUDED.status,
          status_text = EXCLUDED.status_text,
          birthday = EXCLUDED.birthday,
          lastlogin = EXCLUDED.lastlogin,
          ip = EXCLUDED.ip,
          ip_address = EXCLUDED.ip_address,
          city = EXCLUDED.city,
          created_to = EXCLUDED.created_to,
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
          INSERT INTO member_inquiry (
            account_id,
            member_id,
            account,
            username,
            fullname,
            uid,
            mobile,
            agent,
            channel,
            campaign,
            domains,
            currency,
            balance,
            deposit_count,
            deposit_amount,
            withdraw_count,
            withdraw_amount,
            bonus,
            lastdeposit,
            status,
            status_text,
            birthday,
            register,
            lastlogin,
            ip,
            ip_address,
            city,
            created_from,
            created_to,
            raw_data,
            scraped_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
            $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
            $21, $22, $23, $24, $25, $26, $27, $28, $29, $30,
            CURRENT_TIMESTAMP
          )
          ON CONFLICT (account_id, register, created_from) 
          DO UPDATE SET
            member_id = EXCLUDED.member_id,
            account = EXCLUDED.account,
            username = EXCLUDED.username,
            fullname = EXCLUDED.fullname,
            uid = EXCLUDED.uid,
            mobile = EXCLUDED.mobile,
            agent = EXCLUDED.agent,
            channel = EXCLUDED.channel,
            campaign = EXCLUDED.campaign,
            domains = EXCLUDED.domains,
            currency = EXCLUDED.currency,
            balance = EXCLUDED.balance,
            deposit_count = EXCLUDED.deposit_count,
            deposit_amount = EXCLUDED.deposit_amount,
            withdraw_count = EXCLUDED.withdraw_count,
            withdraw_amount = EXCLUDED.withdraw_amount,
            bonus = EXCLUDED.bonus,
            lastdeposit = EXCLUDED.lastdeposit,
            status = EXCLUDED.status,
            status_text = EXCLUDED.status_text,
            birthday = EXCLUDED.birthday,
            lastlogin = EXCLUDED.lastlogin,
            ip = EXCLUDED.ip,
            ip_address = EXCLUDED.ip_address,
            city = EXCLUDED.city,
            created_to = EXCLUDED.created_to,
            raw_data = EXCLUDED.raw_data,
            scraped_at = CURRENT_TIMESTAMP;
        `;

        const values = [
          row.account_id,
          row.member_id,
          row.account,
          row.username,
          row.fullname,
          row.uid,
          row.mobile,
          row.agent,
          row.channel,
          row.campaign,
          row.domains,
          row.currency,
          row.balance,
          row.deposit_count,
          row.deposit_amount,
          row.withdraw_count,
          row.withdraw_amount,
          row.bonus,
          row.lastdeposit,
          row.status,
          row.status_text,
          row.birthday,
          row.register,
          row.lastlogin,
          row.ip,
          row.ip_address,
          row.city,
          row.created_from,
          row.created_to,
          JSON.stringify(row.raw_data),
        ];

        await this.databaseStorage.query(query, values);
        saved++;
      } catch (error) {
        await this.logger.warn(
          `Failed to save member inquiry ${row.account_id}: ${error.message}`
        );
      }
    }

    return saved;
  }

  /**
   * Get last N saved records from database for duplicate detection
   */
  async getLastSavedRecords(limit = 2, createdFrom) {
    if (!this.databaseStorage.isConfigured()) {
      return [];
    }

    try {
      const query = `
        SELECT account_id, username, register, scraped_at
        FROM member_inquiry
        WHERE created_from = $1
        ORDER BY scraped_at DESC, register DESC
        LIMIT $2
      `;

      const result = await this.databaseStorage.query(query, [createdFrom, limit]);
      
      // Log the actual records retrieved for debugging
      if (result.rows.length > 0) {
        await this.logger.log(
          `   Latest in DB: Account ID ${result.rows[0].account_id} (${result.rows[0].username}) scraped at ${result.rows[0].scraped_at}`
        );
      }
      
      return result.rows;
    } catch (error) {
      await this.logger.warn(
        `Failed to fetch last saved records: ${error.message}`
      );
      return [];
    }
  }

  /**
   * Process member inquiry data - transform raw rows
   */
  async processData(rawData, options) {
    await this.logger.log(
      `🔄 Processing ${rawData.rows.length} records from ${rawData.pages_fetched} pages`
    );

    // Process all rows (duplicates already filtered during fetch)
    const processedRows = this.processPageRows(
      rawData.rows,
      rawData.created_from,
      rawData.created_to
    );

    await this.logger.log(
      `   ✓ ${processedRows.length} new records to save`
    );

    // Capture page HTML for offline viewing
    const pageHtml = await this.capturePageHtml();

    await this.logger.log("✅ Data processing complete");

    return {
      rows: processedRows,
      summary: {
        total: rawData.total,
        pages_fetched: rawData.pages_fetched,
        new_records: processedRows.length,
        created_from: rawData.created_from,
        created_to: rawData.created_to,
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
   * Override saveOutputs to save files and upload to B2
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

    // Upload to B2 in batch
    if (files.length > 0 && this.b2Storage.isEnabled()) {
      await this.b2Storage.uploadBatch(files);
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
    } else if (key === "summary" || key === "rows") {
      // Save JSON (summary or full data)
      const filename = this.fileStorage.generateFilename(
        this.getScraperName(),
        "json"
      );
      const directory = this.fileStorage.getScraperDirectory(
        this.getScraperName(),
        options.interval,
        "json"
      );

      const result = await this.fileStorage.saveJson(
        data,
        filename,
        directory
      );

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
   * Save only new records to database
   */
  async saveToDatabase(processedData, options) {
    if (!processedData.rows || processedData.rows.length === 0) {
      await this.logger.log("💾 No new records to save to database");
      return;
    }

    const saved = await this.savePageToDatabaseBatch(processedData.rows);
    await this.logger.log(
      `💾 Database: ${saved} new records saved`
    );
  }
}

export default MemberInquiryScraper;
