import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeConfig, makeLogger } from "./_helpers.js";
import {
  DAILY_WINLOSS_RAW_DATA,
  DAILY_WINLOSS_RAW_DATA_EMPTY,
} from "../../fixtures/index.js";

// ── Mock all heavy dependencies ────────────────────────────────────────────
vi.mock("../../../src/core/browser.js", () => ({
  default: vi.fn().mockImplementation(() => ({
    launch: vi.fn().mockResolvedValue({}),
    newPage: vi.fn().mockResolvedValue({}),
    close: vi.fn().mockResolvedValue(undefined),
  })),
}));
vi.mock("../../../src/core/session.js", () => ({
  default: vi.fn().mockImplementation(() => ({
    loadCookies: vi.fn().mockResolvedValue(false),
    saveCookies: vi.fn().mockResolvedValue(undefined),
    isSessionValid: vi.fn().mockResolvedValue(false),
  })),
}));
vi.mock("../../../src/core/auth.js", () => ({
  default: vi.fn().mockImplementation(() => ({
    login: vi.fn().mockResolvedValue(undefined),
  })),
}));
vi.mock("../../../src/core/csrf.js", () => ({
  default: vi.fn().mockImplementation(() => ({
    extractToken: vi.fn().mockResolvedValue("mock-csrf-token"),
    invalidateToken: vi.fn(),
    getCachedToken: vi.fn().mockReturnValue(null),
  })),
}));
vi.mock("../../../src/core/lock-manager.js", () => ({
  default: vi.fn().mockImplementation(() => ({
    isLocked: vi.fn().mockResolvedValue(false),
    waitForLock: vi.fn().mockResolvedValue(true),
    releaseLock: vi.fn().mockResolvedValue(undefined),
    acquireLock: vi.fn().mockResolvedValue(true),
  })),
}));
vi.mock("../../../src/storage/file-storage.js", () => ({
  default: vi.fn().mockImplementation(() => ({
    generateFilename: vi.fn().mockReturnValue("daily-winloss-test.json"),
    getScraperDirectory: vi.fn().mockReturnValue("output/test"),
    saveJson: vi.fn().mockResolvedValue({
      path: "output/test/daily-winloss-test.json",
      content: "{}",
    }),
  })),
}));
vi.mock("../../../src/storage/b2-storage.js", () => ({
  default: vi.fn().mockImplementation(() => ({
    isEnabled: vi.fn().mockReturnValue(false),
    uploadBatch: vi.fn().mockResolvedValue({ success: 0, failed: 0 }),
  })),
}));
vi.mock("../../../src/storage/database-storage.js", () => ({
  default: vi.fn().mockImplementation(() => ({
    isConfigured: vi.fn().mockReturnValue(false),
    testConnection: vi.fn().mockResolvedValue(new Date()),
    close: vi.fn().mockResolvedValue(undefined),
    query: vi.fn().mockResolvedValue({ rows: [] }),
  })),
}));

import DailyWinlossScraper from "../../../src/scrapers/daily-winloss-scraper.js";

describe("DailyWinlossScraper", () => {
  let scraper;

  beforeEach(() => {
    scraper = new DailyWinlossScraper(makeConfig(), makeLogger());
  });

  // ── Identity methods ───────────────────────────────────────────────────────
  describe("getScraperName()", () => {
    it('returns "daily-winloss"', () => {
      expect(scraper.getScraperName()).toBe("daily-winloss");
    });
  });

  describe("getCsrfPath()", () => {
    it('returns "/report/daily-winloss"', () => {
      expect(scraper.getCsrfPath()).toBe("/report/daily-winloss");
    });
  });

  // ── getDateRange() ────────────────────────────────────────────────────────
  describe("getDateRange()", () => {
    it("returns today as both dateFrom and dateTo", () => {
      const d = new Date();
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const { dateFrom, dateTo } = scraper.getDateRange();
      expect(dateFrom).toBe(today);
      expect(dateTo).toBe(today);
    });

    it("dateFrom equals dateTo (always a single-day range)", () => {
      const { dateFrom, dateTo } = scraper.getDateRange();
      expect(dateFrom).toBe(dateTo);
    });
  });

  // ── processData() ─────────────────────────────────────────────────────────
  describe("processData()", () => {
    it("returns an object with records, footer and summary", async () => {
      const result = await scraper.processData(DAILY_WINLOSS_RAW_DATA, {});
      expect(result).toHaveProperty("records");
      expect(result).toHaveProperty("footer");
      expect(result).toHaveProperty("summary");
    });

    it("processes the correct number of records", async () => {
      const result = await scraper.processData(DAILY_WINLOSS_RAW_DATA, {});
      expect(result.records).toHaveLength(DAILY_WINLOSS_RAW_DATA.rows.length);
    });

    it("parses integer string register/active/online fields", async () => {
      const result = await scraper.processData(DAILY_WINLOSS_RAW_DATA, {});
      const rec = result.records[0];
      expect(rec.register).toBe(5);
      expect(rec.active).toBe(120);
      expect(rec.online).toBe(45);
    });

    it("parses float string financial fields", async () => {
      const result = await scraper.processData(DAILY_WINLOSS_RAW_DATA, {});
      const rec = result.records[0];
      expect(rec.deposit).toBe(25000.5);
      expect(rec.withdraw).toBe(18000);
      expect(rec.bonus).toBe(500);
      expect(rec.turnover).toBe(150000);
    });

    it("parses negative winloss and ngr strings", async () => {
      const result = await scraper.processData(DAILY_WINLOSS_RAW_DATA, {});
      const rec = result.records[0];
      expect(rec.winloss).toBe(-12500);
      expect(rec.ngr).toBe(-13000);
    });

    it("preserves the date, currency and status fields as-is", async () => {
      const result = await scraper.processData(DAILY_WINLOSS_RAW_DATA, {});
      const rec = result.records[0];
      expect(rec.date).toBe("2026-03-02");
      expect(rec.currency).toBe("PHP");
      expect(rec.status).toBe("active");
    });

    it("includes raw_data equal to the original row object", async () => {
      const result = await scraper.processData(DAILY_WINLOSS_RAW_DATA, {});
      expect(result.records[0].raw_data).toEqual(
        DAILY_WINLOSS_RAW_DATA.rows[0],
      );
    });

    it("summary.total_records matches processed record count", async () => {
      const result = await scraper.processData(DAILY_WINLOSS_RAW_DATA, {});
      expect(result.summary.total_records).toBe(result.records.length);
    });

    it("summary reflects the first record's financial values", async () => {
      const result = await scraper.processData(DAILY_WINLOSS_RAW_DATA, {});
      expect(result.summary.deposit).toBe(25000.5);
      expect(result.summary.winloss).toBe(-12500);
      expect(result.summary.ngr).toBe(-13000);
    });

    it("summary.date matches the raw date_from", async () => {
      const result = await scraper.processData(DAILY_WINLOSS_RAW_DATA, {});
      expect(result.summary.date).toBe("2026-03-02");
    });

    it("handles empty rows array gracefully", async () => {
      const result = await scraper.processData(
        DAILY_WINLOSS_RAW_DATA_EMPTY,
        {},
      );
      expect(result.records).toHaveLength(0);
      expect(result.summary.total_records).toBe(0);
      expect(result.summary.deposit).toBe(0);
      expect(result.summary.winloss).toBe(0);
    });

    it("defaults invalid numeric strings to 0", async () => {
      const badRow = {
        ...DAILY_WINLOSS_RAW_DATA.rows[0],
        deposit: "N/A",
        winloss: "",
        register: "bad",
      };
      const result = await scraper.processData(
        { ...DAILY_WINLOSS_RAW_DATA, rows: [badRow] },
        {},
      );
      expect(result.records[0].deposit).toBe(0);
      expect(result.records[0].winloss).toBe(0);
      expect(result.records[0].register).toBe(0);
    });
  });
});
