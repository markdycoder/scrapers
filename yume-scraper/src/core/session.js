import { writeFile, readFile } from "fs/promises";
import { existsSync } from "fs";

/**
 * Session management utility
 * Follows Single Responsibility Principle - only handles session cookies
 */
class SessionManager {
  constructor(logger, cookieFile = "session-cookies.json") {
    this.logger = logger;
    this.cookieFile = cookieFile;
  }

  /**
   * Save session cookies to file
   */
  async saveCookies(context) {
    try {
      const cookies = await context.cookies();
      await writeFile(this.cookieFile, JSON.stringify(cookies, null, 2));
      await this.logger.log(`🍪 Session cookies saved to ${this.cookieFile}`);
      return true;
    } catch (e) {
      await this.logger.warn(`Failed to save cookies: ${e.message}`);
      return false;
    }
  }

  /**
   * Load session cookies from file
   */
  async loadCookies(context) {
    try {
      if (!existsSync(this.cookieFile)) {
        await this.logger.info(`No saved session cookies found`);
        return false;
      }

      const cookiesJson = await readFile(this.cookieFile, "utf-8");
      const cookies = JSON.parse(cookiesJson);
      await context.addCookies(cookies);
      await this.logger.log(`🍪 Loaded ${cookies.length} session cookies`);
      return true;
    } catch (e) {
      await this.logger.warn(`Failed to load cookies: ${e.message}`);
      return false;
    }
  }

  /**
   * Check if session is still valid by navigating to dashboard
   */
  async isSessionValid(page, loginUrl) {
    try {
      await this.logger.log("🔍 Validating existing session...");
      const dashboardUrl = loginUrl.replace("/login", "/dashboard");
      await page.goto(dashboardUrl, {
        waitUntil: "domcontentloaded",
        timeout: 15000,
      });

      await page.waitForTimeout(1000);

      const currentUrl = page.url();
      const isValid = !currentUrl.includes("/login");

      if (isValid) {
        await this.logger.success("Session is still valid, skipping login");
      } else {
        await this.logger.warn("Session expired, need to login");
      }

      return isValid;
    } catch (e) {
      await this.logger.warn(`Session validation failed: ${e.message}`);
      return false;
    }
  }
}

export default SessionManager;
