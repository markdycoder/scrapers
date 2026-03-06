import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Config from "../../src/config/config.js";

// Full set of MPR env vars for a configured state
const MPR_ENV = {
  DEFAULT_SITE: "mpr",
  MPR_LOGIN_URL: "https://mpr.example.com/login",
  MPR_LOGIN_USERNAME: "testuser",
  MPR_LOGIN_PASSWORD: "testpass",
  MPR_API_BASE_URL: "https://api.example.com",
  MPR_API_KEY: "testkey123",
  MPR_DB_HOST: "localhost",
  MPR_DB_PORT: "5432",
  MPR_DB_NAME: "testdb",
  MPR_DB_USER: "postgres",
  MPR_DB_PASSWORD: "secret",
  MPR_DB_SSL: "false",
  MPR_B2_UPLOAD_ENABLED: "true",
  MPR_B2_KEY_ID: "keyid_abc",
  MPR_B2_APPLICATION_KEY: "appkey_xyz",
  MPR_B2_BUCKET_NAME: "mybucket",
  MPR_B2_ENDPOINT: "s3.us-west-004.backblazeb2.com",
};

describe("Config", () => {
  let savedEnv;

  beforeEach(() => {
    savedEnv = { ...process.env };
    Object.assign(process.env, MPR_ENV);
  });

  afterEach(() => {
    // Remove keys we added; restore originals
    for (const key of Object.keys(MPR_ENV)) {
      if (key in savedEnv) {
        process.env[key] = savedEnv[key];
      } else {
        delete process.env[key];
      }
    }
  });

  // â”€â”€ constructor â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  describe("constructor", () => {
    it("loads site config using explicit site argument", () => {
      const cfg = new Config("mpr");
      expect(cfg.site).toBe("mpr");
      expect(cfg.loginUrl).toBe("https://mpr.example.com/login");
      expect(cfg.username).toBe("testuser");
      expect(cfg.password).toBe("testpass");
    });

    it("defaults to DEFAULT_SITE env var when no arg given", () => {
      process.env.DEFAULT_SITE = "mpr";
      const cfg = new Config();
      expect(cfg.site).toBe("mpr");
    });

    it("throws on an invalid site name", () => {
      expect(() => new Config("unknown")).toThrow("Invalid site: unknown");
    });

    it("accepts all valid site names", () => {
      for (const site of ["yume", "psm", "mpr"]) {
        // Only yume/psm won't have env vars; that's fine â€” no validate() called
        expect(() => new Config(site)).not.toThrow();
      }
    });

    it("maps database config with the correct prefix", () => {
      const cfg = new Config("mpr");
      expect(cfg.database.host).toBe("localhost");
      expect(cfg.database.port).toBe("5432");
      expect(cfg.database.name).toBe("testdb");
      expect(cfg.database.user).toBe("postgres");
      expect(cfg.database.password).toBe("secret");
      expect(cfg.database.ssl).toBe(false);
    });

    it("sets database.ssl to true when env var is 'true'", () => {
      process.env.MPR_DB_SSL = "true";
      const cfg = new Config("mpr");
      expect(cfg.database.ssl).toBe(true);
    });

    it("maps B2 config with the correct prefix", () => {
      const cfg = new Config("mpr");
      expect(cfg.b2.keyId).toBe("keyid_abc");
      expect(cfg.b2.applicationKey).toBe("appkey_xyz");
      expect(cfg.b2.bucketName).toBe("mybucket");
      expect(cfg.b2.endpoint).toBe("s3.us-west-004.backblazeb2.com");
    });

    it("maps proxy config from shared env vars", () => {
      process.env.PROXY_SERVER = "1.2.3.4:8080";
      process.env.PROXY_USERNAME = "proxyuser";
      process.env.PROXY_PASSWORD = "proxypass";
      const cfg = new Config("mpr");
      expect(cfg.proxy.server).toBe("http://1.2.3.4:8080");
      expect(cfg.proxy.username).toBe("proxyuser");
    });

    it("proxy.server is null when PROXY_SERVER not set", () => {
      delete process.env.PROXY_SERVER;
      const cfg = new Config("mpr");
      expect(cfg.proxy.server).toBeNull();
    });

    it("apiKey falls back to hardcoded default when not set", () => {
      delete process.env.MPR_API_KEY;
      const cfg = new Config("mpr");
      expect(cfg.apiKey).toBeTruthy();
    });
  });

  // â”€â”€ validate() â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  describe("validate()", () => {
    it("passes when loginUrl, username, and password are all set", () => {
      const cfg = new Config("mpr");
      expect(() => cfg.validate()).not.toThrow();
    });

    it("throws when loginUrl is missing", () => {
      delete process.env.MPR_LOGIN_URL;
      const cfg = new Config("mpr");
      expect(() => cfg.validate()).toThrow("Missing required configuration");
    });

    it("throws when username is missing", () => {
      delete process.env.MPR_LOGIN_USERNAME;
      const cfg = new Config("mpr");
      expect(() => cfg.validate()).toThrow("Missing required configuration");
    });

    it("throws when password is missing", () => {
      delete process.env.MPR_LOGIN_PASSWORD;
      const cfg = new Config("mpr");
      expect(() => cfg.validate()).toThrow("Missing required configuration");
    });

    it("error message lists all missing keys", () => {
      delete process.env.MPR_LOGIN_URL;
      delete process.env.MPR_LOGIN_USERNAME;
      const cfg = new Config("mpr");
      expect(() => cfg.validate()).toThrow("loginUrl");
    });
  });

  // â”€â”€ getSiteName() â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  describe("getSiteName()", () => {
    it("returns uppercase of site", () => {
      const cfg = new Config("mpr");
      expect(cfg.getSiteName()).toBe("MPR");
    });
  });

  // â”€â”€ isDatabaseConfigured() â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  describe("isDatabaseConfigured()", () => {
    it("returns true when host AND name are both set", () => {
      const cfg = new Config("mpr");
      expect(cfg.isDatabaseConfigured()).toBe(true);
    });

    it("returns false when db host is missing", () => {
      delete process.env.MPR_DB_HOST;
      const cfg = new Config("mpr");
      expect(cfg.isDatabaseConfigured()).toBe(false);
    });

    it("returns false when db name is missing", () => {
      delete process.env.MPR_DB_NAME;
      const cfg = new Config("mpr");
      expect(cfg.isDatabaseConfigured()).toBe(false);
    });
  });

  // â”€â”€ isB2Configured() â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  describe("isB2Configured()", () => {
    it("returns true when all required B2 fields are present", () => {
      const cfg = new Config("mpr");
      expect(cfg.isB2Configured()).toBe(true);
    });

    it("returns false when B2 is explicitly disabled", () => {
      process.env.MPR_B2_UPLOAD_ENABLED = "false";
      const cfg = new Config("mpr");
      expect(cfg.isB2Configured()).toBe(false);
    });

    it("returns false when keyId is missing", () => {
      delete process.env.MPR_B2_KEY_ID;
      const cfg = new Config("mpr");
      expect(cfg.isB2Configured()).toBe(false);
    });

    it("returns false when applicationKey is missing", () => {
      delete process.env.MPR_B2_APPLICATION_KEY;
      const cfg = new Config("mpr");
      expect(cfg.isB2Configured()).toBe(false);
    });

    it("returns false when endpoint is missing", () => {
      delete process.env.MPR_B2_ENDPOINT;
      const cfg = new Config("mpr");
      expect(cfg.isB2Configured()).toBe(false);
    });

    it("returns false when bucket name is missing", () => {
      delete process.env.MPR_B2_BUCKET_NAME;
      const cfg = new Config("mpr");
      expect(cfg.isB2Configured()).toBe(false);
    });
  });
});
