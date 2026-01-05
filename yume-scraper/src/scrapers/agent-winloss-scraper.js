import BaseScraper from "./base-scraper.js";

/**
 * Agent Winloss Scraper
 * Extends BaseScraper to implement agent performance data scraping
 * Follows Liskov Substitution Principle - can be used anywhere BaseScraper is expected
 */
class AgentWinlossScraper extends BaseScraper {
  /**
   * Get scraper name
   */
  getScraperName() {
    return "agent-winloss";
  }

  /**
   * Get CSRF extraction path
   */
  getCsrfPath() {
    return "/agent/winloss-new";
  }

  /**
   * Fetch agent winloss data from API with retry logic for expired tokens
   */
  async fetchData(token, options) {
    await this.logger.log(
      `📊 Fetching agent winloss data from ${options.dateFrom} to ${options.dateTo}...`
    );

    // Ensure API endpoint ends with /data
    let apiUrl =
      this.config.apiEndpoint ||
      "https://yume.nigaxo.com/agent/winloss-new/data";
    if (!apiUrl.endsWith("/data")) {
      apiUrl += "/data";
    }

    const maxRetries = 3;
    let currentToken = token;
    let retryCount = 0;

    while (retryCount < maxRetries) {
      const payload = {
        agent: "",
        date_from: options.dateFrom,
        date_to: options.dateTo,
        limit: NaN,
        start: NaN,
        sort: "",
        order: "",
        _token: currentToken,
      };

      await this.logger.log(`🌐 Making API request to: ${apiUrl}`);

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
          { url: apiUrl, data: payload }
        );

        // Handle 419 - Token expired
        if (response.status === 419) {
          await this.logger.warn(
            `⚠️  CSRF token expired (419), re-authenticating... (attempt ${
              retryCount + 1
            }/${maxRetries})`
          );
          
          // Invalidate cached token to force fresh extraction
          this.csrfExtractor.invalidateToken(this.getCsrfPath());
          
          await this.coordinatedLogin();
          currentToken = await this.csrfExtractor.extractToken(
            this.page,
            this.getCsrfPath()
          );

          // Exponential backoff: 1s, 2s, 4s
          const backoffDelay = Math.pow(2, retryCount) * 1000;
          await this.page.waitForTimeout(backoffDelay);

          retryCount++;
          continue;
        }

        // Handle other errors
        if (response.status !== 200) {
          throw new Error(`API request failed with status ${response.status}`);
        }

        // Success
        await this.logger.log(
          `✅ Received ${response.data.total} agent records`
        );
        await this.logger.log(`📈 Total agents: ${response.data.rows.length}`);

        return response.data;
      } catch (error) {
        retryCount++;
        await this.logger.warn(
          `⚠️  Request attempt ${retryCount}/${maxRetries} failed: ${error.message}`
        );

        if (retryCount >= maxRetries) {
          throw new Error(
            `Failed to fetch agent winloss data after ${maxRetries} attempts: ${error.message}`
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

        // Exponential backoff: 1s, 2s, 4s
        const backoffDelay = Math.pow(2, retryCount - 1) * 1000;
        await this.page.waitForTimeout(backoffDelay);
      }
    }

    throw new Error(
      `Failed to fetch agent winloss data after ${maxRetries} attempts`
    );
  }

  /**
   * Process agent winloss data
   */
  async processData(rawData, options) {
    // Get row count for HTML capture
    const rowCount = await this.page.evaluate(() => {
      return document.querySelectorAll(
        ".datagrid-view2 .datagrid-body tr.datagrid-row"
      ).length;
    });
    await this.logger.log(`📊 Found ${rowCount} rows in table`);

    // Capture page HTML
    const pageHtml = await this.capturePageHtml();

    return {
      json: {
        metadata: {
          scraped_at: new Date().toISOString(),
          date_from: options.dateFrom,
          date_to: options.dateTo,
          interval: options.interval,
        },
        data: rawData,
      },
      html: pageHtml,
    };
  }

  /**
   * Capture and fix page HTML for offline viewing
   */
  async capturePageHtml() {
    await this.logger.log("📸 Capturing page HTML...");

    const html = await this.page.content();

    // Inject CSS to fix offline rendering issues
    const fixedHtml = html.replace(
      "</head>",
      `<style>
      body { overflow: auto !important; }
      .datagrid-body { margin-top: 0 !important; overflow: auto !important; }
      .datagrid-body-inner { margin-top: 0 !important; overflow: auto !important; }
      .datagrid-btable { margin-top: 0 !important; }
      .datagrid-row { display: table-row !important; visibility: visible !important; }
      .datagrid-view { overflow: auto !important; }
      .datagrid-view1 { overflow: auto !important; top: 9rem !important; }
      .datagrid-view2 { overflow: auto !important; top: 9rem !important; }
      .datagrid-footer { overflow: auto !important; }
      .panel-body { overflow: auto !important; }
    </style>
  </head>`
    );

    await this.logger.success("Page HTML captured");
    return fixedHtml;
  }

  /**
   * Save data files with organized structure
   */
  async saveDataFile(key, data, options) {
    const scraperName = this.getScraperName();
    const interval = options.interval || "manual";

    if (key === "json") {
      const filename = this.fileStorage.generateFilename(scraperName, "json");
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
    } else if (key === "html") {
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
    }
  }

  /**
   * Save to database
   */
  async saveToDatabase(processedData, options) {
    if (!this.databaseStorage.isConfigured()) {
      return;
    }

    const data = processedData.json.data;
    const { dateFrom, dateTo } = options;

    const client = await this.databaseStorage.pool.connect();
    let savedCount = 0;

    try {
      await client.query("BEGIN");

      // Insert individual agent records
      for (const row of data.rows) {
        const agentName = this.databaseStorage.extractText(row.account);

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
          this.databaseStorage.parseNumeric(row.adjustment),
          this.databaseStorage.parseNumeric(row.deposit),
          this.databaseStorage.parseNumeric(row.withdrawal),
          this.databaseStorage.parseNumeric(row.stake),
          this.databaseStorage.parseNumeric(row.validstake),
          this.databaseStorage.parseNumeric(row.winloss),
          this.databaseStorage.parseNumeric(row.pshare),
          this.databaseStorage.parseNumeric(row.gross),
          this.databaseStorage.parseNumeric(row.system_fee),
          this.databaseStorage.parseNumeric(row.referrer),
          this.databaseStorage.parseNumeric(row.fee),
          this.databaseStorage.parseNumeric(row.bonus),
          this.databaseStorage.parseNumeric(row.rebate),
          this.databaseStorage.parseNumeric(row.netpnl),
          this.databaseStorage.parseNumeric(row.rate),
          this.databaseStorage.parseNumeric(row.comm),
          this.databaseStorage.parseNumeric(row.upline_comm),
          this.databaseStorage.parseNumeric(row.subtotal),
          this.databaseStorage.parseNumeric(row.carryforward),
          this.databaseStorage.parseNumeric(row.agentrebate),
          this.databaseStorage.parseNumeric(row.up_rate),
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
          this.databaseStorage.parseNumeric(footer.register),
          this.databaseStorage.parseNumeric(footer.active),
          this.databaseStorage.parseNumeric(footer.adjustment),
          this.databaseStorage.parseNumeric(footer.deposit),
          this.databaseStorage.parseNumeric(footer.withdrawal),
          this.databaseStorage.parseNumeric(footer.validstake),
          this.databaseStorage.parseNumeric(footer.stake),
          this.databaseStorage.parseNumeric(footer.winloss),
          this.databaseStorage.parseNumeric(footer.gross),
          this.databaseStorage.parseNumeric(footer.pshare),
          this.databaseStorage.parseNumeric(footer.system_fee),
          this.databaseStorage.parseNumeric(footer.referrer),
          this.databaseStorage.parseNumeric(footer.fee),
          this.databaseStorage.parseNumeric(footer.bonus),
          this.databaseStorage.parseNumeric(footer.rebate),
          this.databaseStorage.parseNumeric(footer.netpnl),
          this.databaseStorage.parseNumeric(footer.comm),
          this.databaseStorage.parseNumeric(footer.upline_comm),
          this.databaseStorage.parseNumeric(footer.subtotal),
          this.databaseStorage.parseNumeric(footer.carryforward),
          this.databaseStorage.parseNumeric(footer.agentrebate),
          JSON.stringify(footer),
        ];

        await client.query(summaryQuery, summaryValues);
        summaryInserted = true;
      }

      await client.query("COMMIT");
      await this.logger.log(
        `💾 Database: ${savedCount} records saved${
          summaryInserted ? " (+ summary)" : ""
        }`
      );
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}

export default AgentWinlossScraper;
