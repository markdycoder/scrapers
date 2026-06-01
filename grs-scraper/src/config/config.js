import dotenv from "dotenv";

dotenv.config();

/**
 * Configuration management
 * Follows Single Responsibility Principle - only handles configuration
 * Centralized configuration for all scrapers
 *
 * Multi-Site Support:
 * - Supports multiple sites (yume, psm, grs) with different URLs/credentials
 * - Site selected via constructor parameter or DEFAULT_SITE env var
 * - Each site has isolated authentication and API endpoints
 */
class Config {
  constructor(site = null) {
    this.env = process.env.NODE_ENV || "development";

    // Determine which site to use
    this.site = (site || process.env.DEFAULT_SITE || "yume").toLowerCase();

    // Validate site
    const validSites = ["yume", "psm", "grs"];
    if (!validSites.includes(this.site)) {
      throw new Error(
        `Invalid site: ${this.site}. Must be one of: ${validSites.join(", ")}`,
      );
    }

    // Load site-specific configuration
    const prefix = this.site.toUpperCase();
    this.loginUrl = process.env[`${prefix}_LOGIN_URL`];
    this.username = process.env[`${prefix}_LOGIN_USERNAME`];
    this.password = process.env[`${prefix}_LOGIN_PASSWORD`];

    // API configuration (site-specific)
    this.apiEndpoint = process.env[`${prefix}_API_ENDPOINT`];
    this.apiBaseUrl =
      process.env[`${prefix}_API_BASE_URL`] || process.env.API_BASE_URL || null;
    this.apiKey =
      process.env[`${prefix}_API_KEY`] || "ZwZykNvUs7q5rj4QTJjE5fCtYH38SF7j";

    // Proxy configuration (shared across all sites)
    this.proxy = {
      server: process.env.PROXY_SERVER
        ? `http://${process.env.PROXY_SERVER}`
        : null,
      username: process.env.PROXY_USERNAME,
      password: process.env.PROXY_PASSWORD,
    };

    // Database configuration (site-specific)
    this.database = {
      host: process.env[`${prefix}_DB_HOST`],
      port: process.env[`${prefix}_DB_PORT`] || 5432,
      name: process.env[`${prefix}_DB_NAME`],
      user: process.env[`${prefix}_DB_USER`],
      password: process.env[`${prefix}_DB_PASSWORD`],
      ssl: process.env[`${prefix}_DB_SSL`] === "true",
      maxConnections:
        parseInt(process.env[`${prefix}_DB_MAX_CONNECTIONS`]) || 10,
      sslCaPath: process.env[`${prefix}_DB_SSL_CA_PATH`],
    };

    // Backblaze B2 configuration (site-specific)
    this.b2 = {
      enabled: process.env[`${prefix}_B2_UPLOAD_ENABLED`] !== "false",
      keyId: process.env[`${prefix}_B2_KEY_ID`],
      applicationKey: process.env[`${prefix}_B2_APPLICATION_KEY`],
      bucketName: process.env[`${prefix}_B2_BUCKET_NAME`],
      endpoint: process.env[`${prefix}_B2_ENDPOINT`],
    };
  }

  /**
   * Validate required configuration
   */
  validate() {
    const required = ["loginUrl", "username", "password"];
    const missing = required.filter((key) => !this[key]);

    if (missing.length > 0) {
      throw new Error(
        `Missing required configuration for site '${this.site}': ${missing.join(
          ", ",
        )}. Please check your .env file.`,
      );
    }
  }

  /**
   * Get site name for logging/display
   */
  getSiteName() {
    return this.site.toUpperCase();
  }

  /**
   * Check if database is configured
   */
  isDatabaseConfigured() {
    return !!this.database.host && !!this.database.name;
  }

  /**
   * Check if B2 is configured
   */
  isB2Configured() {
    return (
      this.b2.enabled &&
      !!this.b2.keyId &&
      !!this.b2.applicationKey &&
      !!this.b2.endpoint &&
      !!this.b2.bucketName
    );
  }
}

export default Config;
