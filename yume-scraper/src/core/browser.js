import { chromium } from "playwright";

/**
 * Browser management utility
 * Follows Single Responsibility Principle - only handles browser lifecycle
 */
class BrowserManager {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
    this.browser = null;
    this.context = null;
  }

  /**
   * Launch browser with configured options
   */
  async launch() {
    await this.logger.log("🚀 Launching browser...");

    const launchOptions = {
      headless: true,
      args: [
        "--disable-blink-features=AutomationControlled",
        "--disable-features=IsolateOrigins,site-per-process",
        "--disable-site-isolation-trials",
        "--disable-web-security",
        "--disable-features=BlockInsecurePrivateNetworkRequests",
        "--disable-features=Autofill",
        "--disable-features=PasswordManager",
        "--disable-save-password-bubble",
        "--password-store=basic",
      ],
    };

    // Add proxy if configured
    if (this.config.proxy.server) {
      launchOptions.proxy = this.config.proxy;
      await this.logger.log(`🔀 Using proxy: ${this.config.proxy.server}`);
    }

    this.browser = await chromium.launch(launchOptions);
    this.context = await this.browser.newContext();

    // Set default timeout to 60 seconds for better reliability
    this.context.setDefaultTimeout(60000);
    this.context.setDefaultNavigationTimeout(60000);

    return this.context;
  }

  /**
   * Create new page
   */
  async newPage() {
    if (!this.context) {
      throw new Error("Browser context not initialized. Call launch() first.");
    }
    return await this.context.newPage();
  }

  /**
   * Get browser context
   */
  getContext() {
    return this.context;
  }

  /**
   * Close browser
   */
  async close() {
    if (this.context) {
      await this.context.close();
      this.context = null;
    }
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}

export default BrowserManager;
