import { format } from "date-fns";
import BrowserManager from "../core/browser.js";
import SessionManager from "../core/session.js";
import Authenticator from "../core/auth.js";
import CsrfExtractor from "../core/csrf.js";
import LockManager from "../core/lock-manager.js";
import FileStorage from "../storage/file-storage.js";
import B2Storage from "../storage/b2-storage.js";
import DatabaseStorage from "../storage/database-storage.js";

/**
 * Base Scraper Class
 * Follows Template Method Pattern - defines the skeleton of scraping algorithm
 * Follows Open/Closed Principle - open for extension, closed for modification
 *
 * All scrapers should extend this class and implement:
 * - getScraperName()
 * - fetchData()
 * - processData()
 * - saveToDatabase() (optional)
 */
class BaseScraper {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
    this.startTime = Date.now();

    // Initialize utilities
    this.browserManager = new BrowserManager(config, logger);
    this.sessionManager = new SessionManager(logger, config?.site || "yume");
    this.authenticator = new Authenticator(config, logger);
    this.csrfExtractor = new CsrfExtractor(logger);
    this.lockManager = new LockManager(logger);

    // Initialize storage
    this.fileStorage = new FileStorage(logger);
    this.b2Storage = new B2Storage(config, logger);
    this.databaseStorage = new DatabaseStorage(config, logger);

    // State
    this.page = null;
    this.context = null;
    this.processId = `${this.getScraperName()}-${process.pid}`;
  }

  /**
   * Template method - defines the overall scraping flow
   * Final method - should not be overridden
   */
  async run(options = {}) {
    try {
      await this.logger.separator(`Starting ${this.getScraperName()} Scraper`);

      // Validate configuration
      this.config.validate();

      // Test database connection if configured
      if (this.databaseStorage.isConfigured()) {
        await this.databaseStorage.testConnection();
      }

      // Initialize browser
      await this.init();

      // Authenticate
      await this.authenticate();

      // Extract CSRF token if needed
      const token = await this.extractCsrf(options);

      // Fetch data
      const rawData = await this.fetchData(token, options);

      // Process data
      const processedData = await this.processData(rawData, options);

      // Save outputs
      await this.saveOutputs(processedData, options);

      // Save to database if implemented
      if (this.saveToDatabase) {
        try {
          await this.saveToDatabase(processedData, options);
        } catch (error) {
          await this.logger.warn(`Database save failed: ${error.message}`);
        }
      }

      await this.logCompletion();
      await this.logger.separator("Scraper completed successfully");

      return { success: true, data: processedData };
    } catch (error) {
      await this.handleError(error);
      return { success: false, error: error.message };
    } finally {
      await this.cleanup();
    }
  }

  /**
   * Parallel execution mode - uses shared browser/context
   * Skips browser launch and authentication (already done by parallel manager)
   */
  async runParallel(options = {}) {
    const {
      browser,
      context,
      page,
      sharedSession,
      abortSignal,
      ...restOptions
    } = options;

    try {
      // Use provided browser/context/page instead of creating new ones
      this.context = context;
      this.page = page;

      // Check abort signal before starting
      if (abortSignal && abortSignal.aborted) {
        return { success: false, error: "Aborted before execution" };
      }

      // Skip authentication (already done by parallel manager)
      await this.logger.log(`🔐 Using shared login session (parallel mode)`);

      // Extract CSRF token if needed
      const token = await this.extractCsrf(restOptions);

      // Check abort signal before fetching data
      if (abortSignal && abortSignal.aborted) {
        return { success: false, error: "Aborted before data fetch" };
      }

      // Fetch data
      const rawData = await this.fetchData(token, restOptions);

      // Check abort signal before processing data
      if (abortSignal && abortSignal.aborted) {
        return { success: false, error: "Aborted before data processing" };
      }

      // Process data
      const processedData = await this.processData(rawData, restOptions);

      // Save outputs
      await this.saveOutputs(processedData, restOptions);

      // Save to database if implemented
      if (this.saveToDatabase) {
        try {
          await this.databaseStorage.testConnection();
          await this.saveToDatabase(processedData, restOptions);
        } catch (error) {
          await this.logger.warn(`Database save failed: ${error.message}`);
        }
      }

      await this.logCompletion();

      return { success: true, data: processedData };
    } catch (error) {
      await this.handleError(error);
      return { success: false, error: error.message };
    } finally {
      // Close page (but not browser/context - managed by parallel manager)
      if (this.page && !this.page.isClosed()) {
        await this.page.close().catch(() => {});
      }

      // Close database connection
      await this.databaseStorage.close();

      // Note: Lock is NOT released here in parallel mode
      // The parallel-scraper.js manages authentication lock centrally
    }
  }

  /**
   * Initialize browser and authenticate
   */
  async init() {
    this.context = await this.browserManager.launch();
    this.page = await this.browserManager.newPage();
  }

  /**
   * Authenticate user
   */
  async authenticate() {
    // Try to load existing session
    const cookiesLoaded = await this.sessionManager.loadCookies(this.context);

    // Check if session is still valid
    let sessionValid = false;
    if (cookiesLoaded) {
      sessionValid = await this.sessionManager.isSessionValid(
        this.page,
        this.config.loginUrl,
      );
    }

    // Perform login if session is not valid
    if (!sessionValid) {
      await this.coordinatedLogin();
    }
  }

  /**
   * Coordinated login with lock to prevent multiple simultaneous logins
   * Prevents CPU spikes when multiple scrapers try to re-authenticate at once
   */
  async coordinatedLogin() {
    // Check if another process is already authenticating
    if (await this.lockManager.isLocked()) {
      await this.logger.log(
        "⏳ Another scraper is authenticating, waiting for completion...",
      );

      // Wait for lock to be released
      await this.lockManager.waitForLock(this.processId);
      await this.lockManager.releaseLock(this.processId);

      // Try to load freshly saved cookies
      const cookiesLoaded = await this.sessionManager.loadCookies(this.context);
      if (cookiesLoaded) {
        const sessionValid = await this.sessionManager.isSessionValid(
          this.page,
          this.config.loginUrl,
        );
        if (sessionValid) {
          await this.logger.log(
            "✓ Used session from concurrent authentication",
          );
          return;
        }
      }
    }

    // Acquire lock before authenticating
    await this.lockManager.waitForLock(this.processId);

    try {
      await this.logger.log("🔐 Starting authentication (lock acquired)");
      await this.authenticator.login(this.page);
      await this.sessionManager.saveCookies(this.context);
      await this.logger.log("✓ Authentication complete, session saved");
    } finally {
      // Always release lock
      await this.lockManager.releaseLock(this.processId);
    }
  }

  /**
   * Extract CSRF token - can be overridden by child classes
   */
  async extractCsrf(options) {
    const targetPath = this.getCsrfPath ? this.getCsrfPath() : "/";
    // Pass baseUrl from config if available (needed for parallel mode)
    const baseUrl = this.config.loginUrl
      ? this.config.loginUrl.split("/").slice(0, 3).join("/")
      : null;
    return await this.csrfExtractor.extractToken(
      this.page,
      targetPath,
      baseUrl,
    );
  }

  /**
   * Save outputs to file and B2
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

    // Upload to B2 asynchronously (fire-and-forget — does not block scraper or parallel orchestrator)
    if (files.length > 0 && this.b2Storage.isEnabled()) {
      this.b2Storage
        .uploadBatch(files)
        .catch((err) => this.logger.warn(`B2 upload error: ${err.message}`));
    }
  }

  /**
   * Save individual data file - can be overridden
   */
  async saveDataFile(key, data, options) {
    const filename = this.fileStorage.generateFilename(key);
    const directory = this.fileStorage.getScraperDirectory(
      this.getScraperName(),
      options.interval,
    );

    const result = await this.fileStorage.saveJson(data, filename, directory);

    return {
      path: result.path,
      content: result.content,
      contentType: "application/json",
    };
  }

  /**
   * Log completion with timing
   */
  async logCompletion() {
    const elapsedTime = ((Date.now() - this.startTime) / 1000).toFixed(2);
    await this.logger.log(`⏱️  Total execution time: ${elapsedTime} seconds`);
  }

  /**
   * Handle errors
   */
  async handleError(error) {
    const elapsedTime = ((Date.now() - this.startTime) / 1000).toFixed(2);
    await this.logger.log(`⏱️  Total execution time: ${elapsedTime} seconds`);
    await this.logger.error(`${error.message}`);
    console.error(error);
  }

  /**
   * Cleanup resources
   */
  async cleanup() {
    // Release lock if we still hold it
    await this.lockManager.releaseLock(this.processId);

    await this.browserManager.close();
    await this.databaseStorage.close();
  }

  /**
   * Parse command-line arguments
   */
  parseArguments() {
    const args = process.argv.slice(2);
    const dateFrom = args
      .find((arg) => arg.startsWith("--date-from="))
      ?.split("=")[1];
    const dateTo = args
      .find((arg) => arg.startsWith("--date-to="))
      ?.split("=")[1];
    const interval = args
      .find((arg) => arg.startsWith("--interval="))
      ?.split("=")[1];
    const site = args.find((arg) => arg.startsWith("--site="))?.split("=")[1];

    const defaultDate = format(new Date(), "yyyy-MM-dd");

    return {
      dateFrom: dateFrom || defaultDate,
      dateTo: dateTo || defaultDate,
      interval: interval || "manual",
      site: site || null, // null will use DEFAULT_SITE from .env
    };
  }

  // ============================================
  // Abstract methods - must be implemented by child classes
  // ============================================

  /**
   * Get scraper name (e.g., "agent-winloss", "summary")
   * @returns {string}
   */
  getScraperName() {
    throw new Error("getScraperName() must be implemented by child class");
  }

  /**
   * Fetch data from API
   * @param {string} token - CSRF token
   * @param {object} options - Scraper options
   * @returns {Promise<any>}
   */
  async fetchData(token, options) {
    throw new Error("fetchData() must be implemented by child class");
  }

  /**
   * Process fetched data
   * @param {any} rawData - Raw data from API
   * @param {object} options - Scraper options
   * @returns {Promise<object>}
   */
  async processData(rawData, options) {
    throw new Error("processData() must be implemented by child class");
  }

  /**
   * Optional: Save to database
   * @param {object} processedData - Processed data
   * @param {object} options - Scraper options
   * @returns {Promise<void>}
   */
  // async saveToDatabase(processedData, options) {
  //   // Optional - implement in child class if needed
  // }
}

export default BaseScraper;
