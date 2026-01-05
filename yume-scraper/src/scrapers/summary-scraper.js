import BaseScraper from "./base-scraper.js";

/**
 * Summary Scraper
 * Extends BaseScraper to implement summary data scraping (transaction, winlose, bonus)
 * Follows Liskov Substitution Principle - can be used anywhere BaseScraper is expected
 */
class SummaryScraper extends BaseScraper {
  /**
   * Get scraper name
   */
  getScraperName() {
    return "summary";
  }

  /**
   * Override authentication to navigate to dashboard with hash router
   */
  async authenticate() {
    await super.authenticate();

    // Navigate to dashboard for SPA initialization
    const baseUrl = this.page.url().split("/").slice(0, 3).join("/");
    const dashboardUrl = baseUrl + "/dashboard#";

    await this.logger.log(
      "🌐 Navigating to dashboard page with hash router..."
    );
    await this.page.goto(dashboardUrl, {
      waitUntil: "networkidle",
      timeout: 30000,
    });

    // Wait for the SPA to fully load
    await this.page.waitForTimeout(3000);
    await this.logger.success(`Dashboard page loaded: ${this.page.url()}`);
  }

  /**
   * Override CSRF extraction - summary uses different endpoints
   */
  async extractCsrf(options) {
    const baseUrl = this.config.loginUrl
      ? this.config.loginUrl.split("/").slice(0, 3).join("/")
      : null;
    return await this.csrfExtractor.extractToken(
      this.page,
      "/dashboard",
      baseUrl
    );
  }

  /**
   * Fetch summary data from multiple endpoints
   */
  async fetchData(token, options) {
    // Build API base URL
    const baseUrl = this.page.url().split("/").slice(0, 3).join("/");
    const apiBaseUrl = this.config.apiBaseUrl || `${baseUrl}/api/report`;
    await this.logger.log(`🌐 API Base URL: ${apiBaseUrl}`);

    // Define endpoints
    const endpoints = {
      transaction: `${apiBaseUrl}/summary-transaction`,
      winlose: `${apiBaseUrl}/summary-winlose`,
      bonus: `${apiBaseUrl}/summary-bonus`,
    };

    // Fetch from all endpoints in parallel
    await this.logger.log(
      "📡 Fetching data from all 3 endpoints in parallel..."
    );
    const results = await Promise.all([
      this.fetchSummaryEndpoint(endpoints.transaction, token, options),
      this.fetchSummaryEndpoint(endpoints.winlose, token, options),
      this.fetchSummaryEndpoint(endpoints.bonus, token, options),
    ]);

    return {
      transaction: results[0],
      winlose: results[1],
      bonus: results[2],
    };
  }

  /**
   * Fetch data from a single summary endpoint with retry logic
   */
  async fetchSummaryEndpoint(
    endpoint,
    token,
    options,
    retryCount = 0,
    maxRetries = 3
  ) {
    const payload = {
      website: 0,
      currency: "PHP",
      date_from: options.dateFrom,
      date_to: options.dateTo,
      sort: "",
      order: "",
      _token: token,
    };

    await this.logger.log(`📊 Fetching: ${endpoint}`);

    try {
      const response = await this.context.request.post(endpoint, {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "X-Requested-With": "XMLHttpRequest",
          "X-Api-Key": this.config.apiKey,
        },
        form: payload,
      });

      // Handle 419 - Token expired
      if (response.status() === 419) {
        if (retryCount < maxRetries) {
          await this.logger.warn(
            `⚠️  CSRF token expired (419) for ${endpoint}, re-authenticating... (attempt ${
              retryCount + 1
            }/${maxRetries})`
          );

          // Invalidate cached token to force fresh extraction
          this.csrfExtractor.invalidateToken("/dashboard");

          await this.coordinatedLogin();
          const newToken = await this.csrfExtractor.extractToken(
            this.page,
            "/dashboard"
          );

          // Exponential backoff: 1s, 2s, 4s
          const backoffDelay = Math.pow(2, retryCount) * 1000;
          await this.page.waitForTimeout(backoffDelay);

          return await this.fetchSummaryEndpoint(
            endpoint,
            newToken,
            options,
            retryCount + 1,
            maxRetries
          );
        } else {
          throw new Error(
            `CSRF token expired after ${maxRetries} retry attempts`
          );
        }
      }

      if (response.status() === 403) {
        throw new Error(`API returned status 403 for ${endpoint}`);
      }

      if (!response.ok()) {
        throw new Error(`API request failed with status ${response.status()}`);
      }

      const data = await response.json();
      await this.logger.success(`Data received from ${endpoint}`);

      return data;
    } catch (error) {
      if (retryCount < maxRetries && error.message.includes("status")) {
        await this.logger.warn(
          `⚠️  Request to ${endpoint} failed (attempt ${
            retryCount + 1
          }/${maxRetries}): ${error.message}`
        );

        // Re-authenticate before retry
        await this.logger.log("🔐 Re-authenticating before retry...");

        // Invalidate cached token to force fresh extraction
        this.csrfExtractor.invalidateToken("/dashboard");

        await this.coordinatedLogin();
        const newToken = await this.csrfExtractor.extractToken(
          this.page,
          "/dashboard"
        );

        // Exponential backoff: 1s, 2s, 4s
        const backoffDelay = Math.pow(2, retryCount) * 1000;
        await this.page.waitForTimeout(backoffDelay);

        return await this.fetchSummaryEndpoint(
          endpoint,
          newToken,
          options,
          retryCount + 1,
          maxRetries
        );
      }

      throw error;
    }
  }

  /**
   * Process summary data
   */
  async processData(rawData, options) {
    // Helper to find transaction data by type
    const findTransaction = (type) => {
      const row = rawData.transaction?.rows?.find((r) => r.type === type);
      return row || { member: 0, count: 0, amount: 0, fee: 0 };
    };

    // Extract data from transaction and winlose
    const registerData = findTransaction("Register");
    const memberData = findTransaction("Member");
    const depositData = findTransaction("Deposit");
    const withdrawalData = findTransaction("Withdrawal");
    const bonusData = findTransaction("Bonus");
    const adjustmentData = findTransaction("Adjustment");

    const winloseFooter = rawData.winlose?.footer?.[0] || {};

    // Create combined/flattened data structure
    const combined = {
      metadata: {
        scraped_at: new Date().toISOString(),
        date_from: options.dateFrom,
        date_to: options.dateTo,
      },
      data: {
        winloss: winloseFooter.winloss || 0,
        valid: winloseFooter.valid || 0,
        register: registerData.count || 0,
        onlineMember: 0, // Zero for now. TODO: need to find source from another endpoint
        activePlayer: winloseFooter.member || 0,
        memberCount: memberData.count || 0,
        deposit: {
          member: depositData.member || 0,
          count: depositData.count || 0,
          amount: parseFloat(depositData.amount) || 0,
        },
        withdraw: {
          member: withdrawalData.member || 0,
          count: withdrawalData.count || 0,
          amount: parseFloat(withdrawalData.amount) || 0,
        },
        bonus: {
          member: bonusData.member || 0,
          count: bonusData.count || 0,
          amount: parseFloat(bonusData.amount) || 0,
        },
        adjustment: {
          member: adjustmentData.member || 0,
          count: adjustmentData.count || 0,
          amount: parseFloat(adjustmentData.amount) || 0,
        },
      },
    };

    // Capture page HTML
    const pageHtml = await this.capturePageHtml();

    return {
      transaction: rawData.transaction,
      winlose: rawData.winlose,
      bonus: rawData.bonus,
      combined: combined,
      html: pageHtml,
    };
  }

  /**
   * Capture and fix page HTML for offline viewing
   */
  async capturePageHtml() {
    await this.logger.log("📸 Capturing page HTML...");

    // Navigate to the actual summary report page
    const baseUrl = this.page.url().split("/").slice(0, 3).join("/");
    const summaryUrl = `${baseUrl}/report/summary-new`;

    await this.logger.log(
      `🌐 Navigating to summary report page: ${summaryUrl}`
    );
    await this.page.goto(summaryUrl, {
      waitUntil: "networkidle",
      timeout: 30000,
    });

    // Wait for the data table to load
    await this.logger.log("⏳ Waiting for data table to load...");
    await this.page.waitForTimeout(5000); // Wait for Ajax/data to load

    // Capture the HTML
    const html = await this.page.content();

    // Inject CSS and JavaScript to fix offline rendering issues
    const fixedHtml = html.replace(
      "</head>",
      `<style>
      /* Fix body and main containers */
      body { overflow-y: auto !important; overflow-x: hidden !important; }
      .panel-body { overflow: visible !important; }
      
      /* Fix datagrid containers */
      .datagrid-wrap { height: auto !important; }
      .datagrid-view { height: auto !important; }
      
      /* Fix datagrid body to show all rows */
      .datagrid-body { 
        margin-top: 0 !important; 
        height: auto !important;
        overflow: visible !important;
        max-height: none !important;
      }
      .datagrid-body-inner { 
        margin-top: 0 !important;
        height: auto !important;
        overflow: visible !important;
      }
      
      /* Ensure rows are visible */
      .datagrid-row { 
        display: table-row !important; 
        visibility: visible !important;
        height: auto !important;
      }
      
      /* Fix table layout for alignment */
      .datagrid-htable, .datagrid-btable, .datagrid-ftable { 
        table-layout: fixed !important;
        width: 100% !important;
      }
      
      /* Remove fixed positioning on views */
      .datagrid-view1, .datagrid-view2 {
        position: relative !important;
        top: 0 !important;
      }
    </style>
    <script>
      // Disable automatic data loading for offline viewing
      window.addEventListener('DOMContentLoaded', function() {
        // Override jQuery ajax to prevent reloading
        if (window.jQuery) {
          const originalAjax = jQuery.ajax;
          jQuery.ajax = function(settings) {
            console.log('AJAX call blocked for offline viewing:', settings.url);
            if (settings.error) {
              settings.error({}, 'error', 'Offline mode - using static data');
            }
            return { done: function() { return this; }, fail: function() { return this; } };
          };
        }
        
        // Prevent datagrid from auto-loading
        if (window.jQuery && jQuery.fn.datagrid) {
          const originalDatagrid = jQuery.fn.datagrid;
          jQuery.fn.datagrid = function(method) {
            if (method === 'load' || method === 'reload' || method === 'loadData') {
              console.log('Datagrid reload blocked for offline viewing');
              return this;
            }
            return originalDatagrid.apply(this, arguments);
          };
        }
      });
    </script>
  </head>`
    );

    await this.logger.success("Page HTML captured with data table");
    return fixedHtml;
  }

  /**
   * Save data files with organized structure (interval-based like agent-winloss)
   */
  async saveDataFile(key, data, options) {
    const scraperName = this.getScraperName();
    const interval = options.interval || "manual";

    if (key === "html") {
      const filename = this.fileStorage.generateFilename(scraperName, "html");
      const directory = this.fileStorage.getScraperDirectory(
        scraperName,
        interval,
        "html"
      );
      const result = await this.fileStorage.saveHtml(data, filename, directory);

      return {
        path: result.path,
        content: result.content,
        contentType: "text/html",
      };
    } else {
      // JSON files (transaction, winlose, bonus, combined)
      const filename = this.fileStorage.generateFilename(key, "json");
      const directory = this.fileStorage.getScraperDirectory(
        scraperName,
        interval,
        "json"
      );
      const result = await this.fileStorage.saveJson(data, filename, directory);

      return {
        path: result.path,
        content: result.content,
        contentType: "application/json",
      };
    }
  }

  /**
   * Save to database
   */
  async saveToDatabase(processedData, options) {
    if (!this.databaseStorage.isConfigured()) {
      return;
    }

    const combined = processedData.combined;
    const { dateFrom, dateTo } = options;

    const query = `
      INSERT INTO summary (
        date_from, date_to, winloss, valid, register, onlineMember,
        activePlayer, memberCount, depositMember, depositCount, depositAmount,
        withdrawMember, withdrawCount, withdrawAmount, bonusMember, bonusCount,
        bonusAmount, adjustmentMember, adjustmentCount, adjustmentAmount, raw_data
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
        $14, $15, $16, $17, $18, $19, $20, $21
      )
      ON CONFLICT (date_from, date_to, scraped_at)
      DO UPDATE SET
        winloss = EXCLUDED.winloss,
        valid = EXCLUDED.valid,
        register = EXCLUDED.register,
        onlineMember = EXCLUDED.onlineMember,
        activePlayer = EXCLUDED.activePlayer,
        memberCount = EXCLUDED.memberCount,
        depositMember = EXCLUDED.depositMember,
        depositCount = EXCLUDED.depositCount,
        depositAmount = EXCLUDED.depositAmount,
        withdrawMember = EXCLUDED.withdrawMember,
        withdrawCount = EXCLUDED.withdrawCount,
        withdrawAmount = EXCLUDED.withdrawAmount,
        bonusMember = EXCLUDED.bonusMember,
        bonusCount = EXCLUDED.bonusCount,
        bonusAmount = EXCLUDED.bonusAmount,
        adjustmentMember = EXCLUDED.adjustmentMember,
        adjustmentCount = EXCLUDED.adjustmentCount,
        adjustmentAmount = EXCLUDED.adjustmentAmount,
        raw_data = EXCLUDED.raw_data,
        updated_at = CURRENT_TIMESTAMP
    `;

    const values = [
      dateFrom,
      dateTo,
      this.databaseStorage.parseNumeric(combined.data.winloss),
      this.databaseStorage.parseNumeric(combined.data.valid),
      combined.data.register,
      combined.data.onlineMember,
      combined.data.activePlayer,
      combined.data.memberCount,
      combined.data.deposit.member,
      combined.data.deposit.count,
      this.databaseStorage.parseNumeric(combined.data.deposit.amount),
      combined.data.withdraw.member,
      combined.data.withdraw.count,
      this.databaseStorage.parseNumeric(combined.data.withdraw.amount),
      combined.data.bonus.member,
      combined.data.bonus.count,
      this.databaseStorage.parseNumeric(combined.data.bonus.amount),
      combined.data.adjustment.member,
      combined.data.adjustment.count,
      this.databaseStorage.parseNumeric(combined.data.adjustment.amount),
      JSON.stringify(combined.data),
    ];

    await this.databaseStorage.query(query, values);
    await this.logger.log(`💾 Database: Summary record saved`);
  }
}

export default SummaryScraper;
