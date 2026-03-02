import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeConfig, makeLogger } from "./_helpers.js";
import {
  SUMMARY_RAW_DATA,
  SUMMARY_RAW_DATA_EMPTY,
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
    generateFilename: vi.fn().mockReturnValue("summary-test.json"),
    getScraperDirectory: vi.fn().mockReturnValue("output/test"),
    saveJson: vi.fn().mockResolvedValue({
      path: "output/test/summary-test.json",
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
    parseNumeric: vi.fn().mockImplementation((v) => {
      if (v === null || v === undefined) return null;
      const n = parseFloat(v);
      return isNaN(n) ? null : n;
    }),
  })),
}));

import SummaryScraper from "../../../src/scrapers/summary-scraper.js";

const OPTIONS = { dateFrom: "2026-03-02", dateTo: "2026-03-02" };

describe("SummaryScraper", () => {
  let scraper;

  beforeEach(() => {
    scraper = new SummaryScraper(makeConfig(), makeLogger());
  });

  // ── Identity methods ───────────────────────────────────────────────────────
  describe("getScraperName()", () => {
    it('returns "summary"', () => {
      expect(scraper.getScraperName()).toBe("summary");
    });
  });

  // ── processData() ─────────────────────────────────────────────────────────
  describe("processData()", () => {
    it('returns an object with a "summary" key', async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA, OPTIONS);
      expect(result).toHaveProperty("summary");
    });

    it("summary has metadata and data sub-objects", async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA, OPTIONS);
      expect(result.summary).toHaveProperty("metadata");
      expect(result.summary).toHaveProperty("data");
    });

    it("metadata.date_from and metadata.date_to match options", async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA, OPTIONS);
      expect(result.summary.metadata.date_from).toBe("2026-03-02");
      expect(result.summary.metadata.date_to).toBe("2026-03-02");
    });

    it("metadata.scraped_at is an ISO timestamp string", async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA, OPTIONS);
      expect(result.summary.metadata.scraped_at).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/,
      );
    });

    it("data.winloss comes from winlose footer", async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA, OPTIONS);
      expect(result.summary.data.winloss).toBe("-12500.00");
    });

    it("data.valid comes from winlose footer", async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA, OPTIONS);
      expect(result.summary.data.valid).toBe("90000.00");
    });

    it("data.activePlayer comes from winlose footer member count", async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA, OPTIONS);
      expect(result.summary.data.activePlayer).toBe(75);
    });

    it("data.register is the count from the Register transaction", async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA, OPTIONS);
      expect(result.summary.data.register).toBe(5);
    });

    it("data.memberCount comes from Member transaction count", async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA, OPTIONS);
      expect(result.summary.data.memberCount).toBe(100);
    });

    it("data.deposit maps member/count/amount correctly", async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA, OPTIONS);
      expect(result.summary.data.deposit.member).toBe(30);
      expect(result.summary.data.deposit.count).toBe(50);
      expect(result.summary.data.deposit.amount).toBe(15000);
    });

    it("data.withdraw maps member/count/amount correctly", async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA, OPTIONS);
      expect(result.summary.data.withdraw.member).toBe(20);
      expect(result.summary.data.withdraw.count).toBe(35);
      expect(result.summary.data.withdraw.amount).toBe(8000);
    });

    it("data.bonus maps member/count/amount correctly", async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA, OPTIONS);
      expect(result.summary.data.bonus.member).toBe(10);
      expect(result.summary.data.bonus.count).toBe(15);
    });

    it("data.adjustment maps correctly", async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA, OPTIONS);
      expect(result.summary.data.adjustment.member).toBe(2);
      expect(result.summary.data.adjustment.count).toBe(3);
    });

    it("data.onlineMember defaults to 0", async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA, OPTIONS);
      expect(result.summary.data.onlineMember).toBe(0);
    });

    // ── edge cases: empty / missing data ──────────────────────────────────
    it("handles empty transaction rows gracefully", async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA_EMPTY, OPTIONS);
      expect(result.summary.data.register).toBe(0);
      expect(result.summary.data.deposit.count).toBe(0);
      expect(result.summary.data.deposit.amount).toBe(0);
    });

    it("handles missing winlose footer gracefully", async () => {
      const result = await scraper.processData(SUMMARY_RAW_DATA_EMPTY, OPTIONS);
      expect(result.summary.data.winloss).toBe(0);
      expect(result.summary.data.valid).toBe(0);
      expect(result.summary.data.activePlayer).toBe(0);
    });
  });
});
