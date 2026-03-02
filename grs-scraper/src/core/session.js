import { writeFile, readFile, unlink } from "fs/promises";
import { existsSync, readFileSync } from "fs";

/**
 * Session management utility
 * Follows Single Responsibility Principle - only handles session cookies
 *
 * Multi-Site Support:
 * - Each site has separate session cookie files
 * - Cookie files are site-specific to prevent cross-site contamination
 */
class SessionManager {
  constructor(logger, site = "yume", cookieFile = null) {
    this.logger = logger;
    this.site = site;
    this.cookieFile = cookieFile || `session-cookies-${site}.json`;
    this.sessionInfoFile = `session-info-${site}.json`;
    this.sessionTimeout = 30 * 60 * 1000; // 30 minutes in milliseconds
  }

  /**
   * Save session cookies to file with metadata
   */
  async saveCookies(context) {
    try {
      const cookies = await context.cookies();
      const sessionInfo = {
        savedAt: new Date().toISOString(),
        timestamp: Date.now(),
        cookieCount: cookies.length,
      };

      await writeFile(this.cookieFile, JSON.stringify(cookies, null, 2));
      await writeFile(
        this.sessionInfoFile,
        JSON.stringify(sessionInfo, null, 2),
      );

      await this.logger.log(
        `💾 Session saved: ${cookies.length} cookies stored at ${sessionInfo.savedAt}`,
      );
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
        await this.logger.log(`ℹ️  No saved session cookies found`);
        return false;
      }

      const cookiesJson = await readFile(this.cookieFile, "utf-8");
      const cookies = JSON.parse(cookiesJson);

      if (!cookies || cookies.length === 0) {
        await this.logger.warn("⚠️  Saved cookies file is empty");
        return false;
      }

      await context.addCookies(cookies);
      await this.logger.log(`✅ Loaded ${cookies.length} session cookies`);
      return true;
    } catch (e) {
      await this.logger.warn(`Failed to load cookies: ${e.message}`);
      return false;
    }
  }

  /**
   * Check if saved session is still valid based on age
   * @returns {boolean} True if session exists and is not expired
   */
  isSessionValid() {
    try {
      if (!existsSync(this.sessionInfoFile)) {
        return false;
      }

      const sessionInfo = JSON.parse(
        readFileSync(this.sessionInfoFile, "utf8"),
      );
      const now = Date.now();
      const age = now - sessionInfo.timestamp;

      if (age > this.sessionTimeout) {
        return false;
      }

      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Get session age in minutes
   * @returns {number} Age in minutes
   */
  getSessionAge() {
    try {
      if (!existsSync(this.sessionInfoFile)) {
        return 999;
      }

      const sessionInfo = JSON.parse(
        readFileSync(this.sessionInfoFile, "utf8"),
      );
      const now = Date.now();
      const ageMs = now - sessionInfo.timestamp;
      return Math.floor(ageMs / 60000);
    } catch (error) {
      return 999;
    }
  }

  /**
   * Verify session by checking if we're logged in
   */
  async verifySession(page, testUrl) {
    try {
      await this.logger.log(
        "🔍 Verifying session by navigating to protected page...",
      );
      await page.goto(testUrl, { waitUntil: "networkidle", timeout: 10000 });

      const currentUrl = page.url();

      // Check if we're still on a protected page (not redirected to login)
      if (currentUrl.includes("/login")) {
        await this.logger.log("❌ Session invalid - redirected to login page");
        return false;
      }

      await this.logger.log("✅ Session is valid - on protected page");
      return true;
    } catch (error) {
      await this.logger.warn(`Session verification failed: ${error.message}`);
      return false;
    }
  }

  /**
   * Clear saved session files
   */
  async clearSession() {
    try {
      if (existsSync(this.cookieFile)) {
        await unlink(this.cookieFile);
        await this.logger.log("🗑️  Cleared cookies file");
      }
      if (existsSync(this.sessionInfoFile)) {
        await unlink(this.sessionInfoFile);
        await this.logger.log("🗑️  Cleared session info file");
      }
      return true;
    } catch (error) {
      await this.logger.error(`Failed to clear session: ${error.message}`);
      return false;
    }
  }
}

export default SessionManager;
