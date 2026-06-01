import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeConfig, makeLogger } from "./_helpers.js";
import { MEMBER_REPORT_RAW_DATA } from "../../fixtures/index.js";

// ── Mock all heavy dependencies so the constructor works without a browser ──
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
    generateFilename: vi.fn().mockReturnValue("member-report-test.json"),
    getScraperDirectory: vi.fn().mockReturnValue("output/test"),
    saveJson: vi.fn().mockResolvedValue({
      path: "output/test/member-report-test.json",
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

import MemberReportScraper from "../../../src/scrapers/member-report-scraper.js";

describe("MemberReportScraper", () => {
  let scraper;

  beforeEach(() => {
    scraper = new MemberReportScraper(makeConfig(), makeLogger());
  });

  // ── Identity methods ───────────────────────────────────────────────────────
  describe("getScraperName()", () => {
    it('returns "member-report"', () => {
      expect(scraper.getScraperName()).toBe("member-report");
    });
  });

  describe("getCsrfPath()", () => {
    it('returns "/report/member"', () => {
      expect(scraper.getCsrfPath()).toBe("/report/member");
    });
  });

  // ── getDateRange() ────────────────────────────────────────────────────────
  describe("getDateRange()", () => {
    it("returns today as both dateFrom and dateTo", () => {
      const { dateFrom, dateTo } = scraper.getDateRange();
      const d = new Date();
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; // YYYY-MM-DD local
      expect(dateFrom).toBe(today);
      expect(dateTo).toBe(today);
    });
  });

  // ── extractMemberId() ─────────────────────────────────────────────────────
  describe("extractMemberId()", () => {
    it.each([
      ['<a href="/member/detail/1001">alice</a>', 1001],
      ['<a href="/member/detail/9999">bob</a>', 9999],
      ['<a href="/member/detail/1">x</a>', 1],
      ["no anchor here", null],
      [null, null],
      ["", null],
      ["<a href='/dashboard'>home</a>", null],
    ])("extractMemberId(%s) → %s", (input, expected) => {
      expect(scraper.extractMemberId(input)).toBe(expected);
    });
  });

  // ── extractUsername() ─────────────────────────────────────────────────────
  describe("extractUsername()", () => {
    it.each([
      ['<a href="/member/detail/1">alice</a>', "alice"],
      ['<a href="#">Bob Smith</a>', "Bob Smith"],
      ['<a href="#">  trimmed  </a>', "trimmed"],
      ["no-tags", ""],
      [null, ""],
      ["", ""],
    ])("extractUsername(%s) → %s", (input, expected) => {
      expect(scraper.extractUsername(input)).toBe(expected);
    });
  });

  // ── parseFundingField() ───────────────────────────────────────────────────
  describe("parseFundingField()", () => {
    it.each([
      ["3 / 1,500.00", { count: 3, amount: 1500 }],
      ["0 / 0.00", { count: 0, amount: 0 }],
      ["2 / 200.00", { count: 2, amount: 200 }],
      ["1 / -6,200.00", { count: 1, amount: -6200 }],
      ["10 / 1,000,000.00", { count: 10, amount: 1000000 }],
      [null, { count: 0, amount: 0 }],
      ["", { count: 0, amount: 0 }],
      ["invalid", { count: 0, amount: 0 }],
      ["5", { count: 0, amount: 0 }], // no slash → parts.length < 2
    ])("parseFundingField(%s) → %o", (input, expected) => {
      expect(scraper.parseFundingField(input)).toEqual(expected);
    });
  });

  // ── processData() ─────────────────────────────────────────────────────────
  describe("processData()", () => {
    it('returns an object with a "member-report" key', async () => {
      const result = await scraper.processData(MEMBER_REPORT_RAW_DATA, {});
      expect(result).toHaveProperty("member-report");
    });

    it("sets total to the raw total count", async () => {
      const result = await scraper.processData(MEMBER_REPORT_RAW_DATA, {});
      expect(result["member-report"].total).toBe(MEMBER_REPORT_RAW_DATA.total);
    });

    it("processes all rows", async () => {
      const result = await scraper.processData(MEMBER_REPORT_RAW_DATA, {});
      expect(result["member-report"].records).toHaveLength(
        MEMBER_REPORT_RAW_DATA.rows.length,
      );
    });

    it("correctly parses alice's record", async () => {
      const result = await scraper.processData(MEMBER_REPORT_RAW_DATA, {});
      const alice = result["member-report"].records[0];
      expect(alice.member_id).toBe(1001);
      expect(alice.username).toBe("alice");
      expect(alice.email).toBe("alice@example.com");
      expect(alice.deposit_count).toBe(3);
      expect(alice.deposit_amount).toBe(1500);
      expect(alice.withdraw_count).toBe(1);
      expect(alice.withdraw_amount).toBe(500);
      expect(alice.stake).toBe(200);
      expect(alice.winloss).toBe(-50);
    });

    it("handles rows with null/empty optional fields (bob)", async () => {
      const result = await scraper.processData(MEMBER_REPORT_RAW_DATA, {});
      const bob = result["member-report"].records[1];
      expect(bob.member_id).toBe(1002);
      expect(bob.email).toBeNull();
      expect(bob.vip_level).toBeNull();
      expect(bob.deposit_count).toBe(0);
      expect(bob.winloss).toBe(0);
    });

    it("correctly parses carol's negative deposit amount", async () => {
      const result = await scraper.processData(MEMBER_REPORT_RAW_DATA, {});
      const carol = result["member-report"].records[2];
      expect(carol.member_id).toBe(2005);
      expect(carol.deposit_amount).toBe(-6200);
      expect(carol.withdraw_amount).toBe(3000);
    });

    it("includes raw_member field", async () => {
      const result = await scraper.processData(MEMBER_REPORT_RAW_DATA, {});
      expect(result["member-report"].records[0].raw_member).toBe(
        MEMBER_REPORT_RAW_DATA.rows[0].member,
      );
    });

    it("includes footer from raw data", async () => {
      const result = await scraper.processData(MEMBER_REPORT_RAW_DATA, {});
      expect(result["member-report"].footer).toEqual(
        MEMBER_REPORT_RAW_DATA.footer,
      );
    });

    it("handles an empty rows array gracefully", async () => {
      const emptyRaw = { ...MEMBER_REPORT_RAW_DATA, rows: [], total: 0 };
      const result = await scraper.processData(emptyRaw, {});
      expect(result["member-report"].records).toHaveLength(0);
      expect(result["member-report"].total).toBe(0);
    });
  });

  // ── SORT_MAP constant ─────────────────────────────────────────────────────
  describe("SORT_MAP", () => {
    it("contains known sortable columns", () => {
      expect(MemberReportScraper.SORT_MAP).toHaveProperty("deposit_amount");
      expect(MemberReportScraper.SORT_MAP).toHaveProperty("withdrawal_amount");
      expect(MemberReportScraper.SORT_MAP).toHaveProperty("winloss");
    });
  });
});
