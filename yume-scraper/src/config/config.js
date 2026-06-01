import dotenv from "dotenv";

dotenv.config();

/**
 * Configuration management
 * Follows Single Responsibility Principle - only handles configuration
 * Centralized configuration for all scrapers
 */
class Config {
  constructor() {
    this.env = process.env.NODE_ENV || "development";
    this.site = "yume";

    // Site configuration
    this.loginUrl = process.env.YUME_LOGIN_URL || process.env.LOGIN_URL;
    this.username =
      process.env.YUME_LOGIN_USERNAME || process.env.LOGIN_USERNAME;
    this.password =
      process.env.YUME_LOGIN_PASSWORD || process.env.LOGIN_PASSWORD;

    // API configuration
    this.apiEndpoint =
      process.env.YUME_API_ENDPOINT || process.env.API_ENDPOINT;
    this.apiBaseUrl =
      process.env.YUME_API_BASE_URL || process.env.API_BASE_URL || null;
    this.apiKey =
      process.env.YUME_API_KEY ||
      process.env.API_KEY ||
      "ZwZykNvUs7q5rj4QTJjE5fCtYH38SF7j";

    // Proxy configuration
    this.proxy = {
      server: process.env.PROXY_SERVER
        ? `http://${process.env.PROXY_SERVER}`
        : null,
      username: process.env.PROXY_USERNAME,
      password: process.env.PROXY_PASSWORD,
    };

    // Database configuration
    this.database = {
      host: process.env.YUME_DB_HOST || process.env.DB_HOST,
      port: process.env.YUME_DB_PORT || process.env.DB_PORT || 5432,
      name: process.env.YUME_DB_NAME || process.env.DB_NAME,
      user: process.env.YUME_DB_USER || process.env.DB_USER,
      password: process.env.YUME_DB_PASSWORD || process.env.DB_PASSWORD,
      ssl: (process.env.YUME_DB_SSL || process.env.DB_SSL) === "true",
      maxConnections:
        parseInt(
          process.env.YUME_DB_MAX_CONNECTIONS || process.env.DB_MAX_CONNECTIONS,
        ) || 10,
      sslCaPath: process.env.YUME_DB_SSL_CA_PATH || process.env.DB_SSL_CA_PATH,
    };

    // Backblaze B2 configuration
    this.b2 = {
      enabled:
        (process.env.YUME_B2_UPLOAD_ENABLED ||
          process.env.B2_UPLOAD_ENABLED) !== "false",
      keyId: process.env.YUME_B2_KEY_ID || process.env.B2_KEY_ID,
      applicationKey:
        process.env.YUME_B2_APPLICATION_KEY || process.env.B2_APPLICATION_KEY,
      bucketName: process.env.YUME_B2_BUCKET_NAME || process.env.B2_BUCKET_NAME,
      endpoint: process.env.YUME_B2_ENDPOINT || process.env.B2_ENDPOINT,
    };

    // Output configuration
    this.output = {
      saveHtml: process.env.SAVE_HTML !== "false",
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
        `Missing required configuration: ${missing.join(
          ", ",
        )}. Please check your .env file.`,
      );
    }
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

  /**
   * Check if HTML output is enabled
   */
  isHtmlOutputEnabled() {
    return this.output.saveHtml;
  }
}

export default Config;
