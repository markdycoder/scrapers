/**
 * Integration tests — Database (PostgreSQL)
 *
 * These tests hit the REAL mpr_scraper_dev database.
 * Run with: npm run test:integration
 *
 * All test data uses report_date='2099-12-31' and site='mpr-test' to avoid
 * colliding with production data.  afterAll() cleans up every row created.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import Config from "../../src/config/config.js";
import Logger from "../../src/core/logger.js";
import DatabaseStorage from "../../src/storage/database-storage.js";

const TEST_SITE = "mpr-test";
const TEST_DATE = "2099-12-31";

describe("Database Integration", () => {
  let config;
  let logger;
  let db;

  beforeAll(async () => {
    config = new Config("mpr");
    logger = new Logger("tests/integration/db-test.log");
    db = new DatabaseStorage(config, logger);

    if (!db.isConfigured()) {
      throw new Error("DB not configured — check .env");
    }
  });

  afterAll(async () => {
    // Clean up all test data
    try {
      await db.query(
        `DELETE FROM member_report_snapshots WHERE site = $1 AND report_date = $2`,
        [TEST_SITE, TEST_DATE],
      );
    } catch (_) {
      // Best effort
    }
    await db.close();
  });

  // ── Connectivity ───────────────────────────────────────────────────────────
  describe("connectivity", () => {
    it("connects and returns server time", async () => {
      const now = await db.testConnection();
      expect(now).toBeInstanceOf(Date);
    });

    it("executes a SELECT 1 query", async () => {
      const result = await db.query("SELECT 1 AS val");
      expect(result.rows[0].val).toBe(1);
    });

    it("executes a parameterised query", async () => {
      const result = await db.query("SELECT $1::text AS greeting", ["hello"]);
      expect(result.rows[0].greeting).toBe("hello");
    });
  });

  // ── transaction() ─────────────────────────────────────────────────────────
  describe("transaction()", () => {
    it("commits multiple queries atomically", async () => {
      const results = await db.transaction([
        { sql: "SELECT 1 AS a", params: [] },
        { sql: "SELECT 2 AS b", params: [] },
      ]);
      expect(results[0].rows[0].a).toBe(1);
      expect(results[1].rows[0].b).toBe(2);
    });

    it("rolls back when any query fails", async () => {
      await expect(
        db.transaction([
          { sql: "SELECT 1", params: [] },
          { sql: "SELECT invalid_col FROM nonexistent_table", params: [] },
        ]),
      ).rejects.toThrow();
      // Connection should still be usable after a failed transaction
      const result = await db.query("SELECT 1 AS alive");
      expect(result.rows[0].alive).toBe(1);
    });
  });

  // ── Member-report snapshot pattern ────────────────────────────────────────
  describe("member_report snapshot pattern", () => {
    let snapshotId;

    it("createMemberReportSnapshot() inserts a 'writing' snapshot", async () => {
      snapshotId = await db.createMemberReportSnapshot(TEST_SITE, TEST_DATE);
      // node-postgres returns bigserial/bigint ids as strings; coerce to number
      snapshotId = Number(snapshotId);
      expect(Number.isInteger(snapshotId)).toBe(true);
      expect(snapshotId).toBeGreaterThan(0);

      const check = await db.query(
        `SELECT status FROM member_report_snapshots WHERE id = $1`,
        [snapshotId],
      );
      expect(check.rows[0].status).toBe("writing");
    });

    it("saveMemberReportBatch() inserts records linked to the snapshot", async () => {
      const records = Array.from({ length: 5 }, (_, i) => ({
        member_id: 90000 + i,
        username: `vitest_user_${i}`,
        date_from: TEST_DATE,
        date_to: TEST_DATE,
        currency: "PHP",
        deposit_count: i,
        deposit_amount: i * 100,
        withdraw_count: 0,
        withdraw_amount: 0,
        bonus_count: 0,
        bonus_amount: 0,
        rebate_count: 0,
        rebate_amount: 0,
        stake: 0,
        winloss: 0,
      }));

      await expect(
        db.saveMemberReportBatch(records, snapshotId),
      ).resolves.not.toThrow();

      const count = await db.query(
        `SELECT COUNT(*) FROM member_report WHERE snapshot_id = $1`,
        [snapshotId],
      );
      expect(parseInt(count.rows[0].count)).toBe(5);
    });

    it("saveMemberReportBatch() ignores duplicates (ON CONFLICT DO NOTHING)", async () => {
      // Re-insert the same records — should not throw and count stays at 5
      const records = Array.from({ length: 5 }, (_, i) => ({
        member_id: 90000 + i,
        username: `vitest_user_${i}`,
        date_from: TEST_DATE,
        date_to: TEST_DATE,
        currency: "PHP",
        deposit_count: 0,
        deposit_amount: 0,
        withdraw_count: 0,
        withdraw_amount: 0,
        bonus_count: 0,
        bonus_amount: 0,
        rebate_count: 0,
        rebate_amount: 0,
        stake: 0,
        winloss: 0,
      }));
      await expect(
        db.saveMemberReportBatch(records, snapshotId),
      ).resolves.not.toThrow();

      const count = await db.query(
        `SELECT COUNT(*) FROM member_report WHERE snapshot_id = $1`,
        [snapshotId],
      );
      expect(parseInt(count.rows[0].count)).toBe(5);
    });

    it("completeMemberReportSnapshot() marks snapshot as complete", async () => {
      await db.completeMemberReportSnapshot(snapshotId, 5);
      const check = await db.query(
        `SELECT status, record_count FROM member_report_snapshots WHERE id = $1`,
        [snapshotId],
      );
      expect(check.rows[0].status).toBe("complete");
      expect(parseInt(check.rows[0].record_count)).toBe(5);
    });

    it("pruneMemberReportSnapshots() keeps only the N most recent complete ones", async () => {
      // Create more complete snapshots until we have 4 total
      for (let i = 0; i < 3; i++) {
        const id = await db.createMemberReportSnapshot(TEST_SITE, TEST_DATE);
        await db.completeMemberReportSnapshot(id, 0);
      }

      // Prune keeping 2
      await db.pruneMemberReportSnapshots(TEST_SITE, TEST_DATE, 2);

      const remaining = await db.query(
        `SELECT COUNT(*) FROM member_report_snapshots
         WHERE site = $1 AND report_date = $2 AND status = 'complete'`,
        [TEST_SITE, TEST_DATE],
      );
      expect(parseInt(remaining.rows[0].count)).toBeLessThanOrEqual(2);
    });
  });

  // ── parseNumeric / extractText (called via DB layer) ──────────────────────
  describe("helper methods", () => {
    it("parseNumeric handles valid numeric strings", () => {
      expect(db.parseNumeric("123.45")).toBe(123.45);
      expect(db.parseNumeric("-50")).toBe(-50);
      expect(db.parseNumeric(0)).toBe(0);
    });

    it("parseNumeric returns null for non-numeric input", () => {
      expect(db.parseNumeric(null)).toBeNull();
      expect(db.parseNumeric("text")).toBeNull();
    });

    it("extractText strips HTML tags", () => {
      expect(db.extractText("<a href='/x'>Name</a>")).toBe("Name");
    });
  });
});
