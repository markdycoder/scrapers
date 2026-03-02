import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the pg module before DatabaseStorage is imported
const mockRelease = vi.fn();
const mockClientQuery = vi
  .fn()
  .mockResolvedValue({ rows: [{ now: new Date() }] });
const mockPoolConnect = vi.fn().mockResolvedValue({
  query: mockClientQuery,
  release: mockRelease,
});
const mockPoolEnd = vi.fn().mockResolvedValue(undefined);
const mockPoolOn = vi.fn();

vi.mock("pg", () => {
  const Pool = vi.fn().mockImplementation(() => ({
    on: mockPoolOn,
    connect: mockPoolConnect,
    end: mockPoolEnd,
  }));
  return { default: { Pool } };
});

import DatabaseStorage from "../../src/storage/database-storage.js";

const makeConfig = (dbConfigured = true) => ({
  isDatabaseConfigured: vi.fn().mockReturnValue(dbConfigured),
  database: {
    host: "localhost",
    port: 5432,
    name: "testdb",
    user: "postgres",
    password: "secret",
    maxConnections: 5,
    ssl: false,
    sslCaPath: null,
  },
});

const makeLogger = () => ({
  log: vi.fn().mockResolvedValue(undefined),
  warn: vi.fn().mockResolvedValue(undefined),
  success: vi.fn().mockResolvedValue(undefined),
  error: vi.fn().mockResolvedValue(undefined),
});

describe("DatabaseStorage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ── isConfigured() ────────────────────────────────────────────────────────
  describe("isConfigured()", () => {
    it("returns true when pool was initialised", () => {
      const db = new DatabaseStorage(makeConfig(true), makeLogger());
      expect(db.isConfigured()).toBe(true);
    });

    it("returns false when isDatabaseConfigured() returns false", () => {
      const db = new DatabaseStorage(makeConfig(false), makeLogger());
      expect(db.isConfigured()).toBe(false);
    });
  });

  // ── query() ───────────────────────────────────────────────────────────────
  describe("query()", () => {
    it("throws 'Database not configured' when pool is absent", async () => {
      const db = new DatabaseStorage(makeConfig(false), makeLogger());
      await expect(db.query("SELECT 1")).rejects.toThrow(
        "Database not configured",
      );
    });

    it("acquires a client, executes the query, and releases", async () => {
      const db = new DatabaseStorage(makeConfig(true), makeLogger());
      await db.query("SELECT 1", []);
      expect(mockPoolConnect).toHaveBeenCalled();
      expect(mockClientQuery).toHaveBeenCalledWith("SELECT 1", []);
      expect(mockRelease).toHaveBeenCalled();
    });

    it("releases the client even when the query throws", async () => {
      mockClientQuery.mockRejectedValueOnce(new Error("syntax error"));
      const db = new DatabaseStorage(makeConfig(true), makeLogger());
      await expect(db.query("BAD SQL")).rejects.toThrow("syntax error");
      expect(mockRelease).toHaveBeenCalled();
    });
  });

  // ── close() ───────────────────────────────────────────────────────────────
  describe("close()", () => {
    it("calls pool.end() and sets pool to null", async () => {
      const db = new DatabaseStorage(makeConfig(true), makeLogger());
      await db.close();
      expect(mockPoolEnd).toHaveBeenCalledOnce();
      expect(db.pool).toBeNull();
    });

    it("is idempotent — safe to call twice", async () => {
      const db = new DatabaseStorage(makeConfig(true), makeLogger());
      await db.close();
      await db.close(); // should not throw
      expect(mockPoolEnd).toHaveBeenCalledTimes(1);
    });
  });

  // ── parseNumeric() ────────────────────────────────────────────────────────
  describe("parseNumeric()", () => {
    let db;
    beforeEach(() => {
      db = new DatabaseStorage(makeConfig(false), makeLogger());
    });

    it.each([
      [null, null],
      [undefined, null],
      [0, 0],
      [42, 42],
      [3.14, 3.14],
      [-99, -99],
      ["100", 100],
      ["3.14", 3.14],
      ["-50.5", -50.5],
      ["0", 0],
      ["invalid", null],
      ["abc", null],
    ])("parseNumeric(%s) → %s", (input, expected) => {
      expect(db.parseNumeric(input)).toBe(expected);
    });
  });

  // ── extractText() ─────────────────────────────────────────────────────────
  describe("extractText()", () => {
    let db;
    beforeEach(() => {
      db = new DatabaseStorage(makeConfig(false), makeLogger());
    });

    it("extracts text from inside an anchor tag", () => {
      expect(db.extractText('<a href="/member/detail/1">Alice</a>')).toBe(
        "Alice",
      );
    });

    it("trims whitespace from extracted anchor text", () => {
      expect(db.extractText("<a href='#'>  Bob  </a>")).toBe("Bob");
    });

    it("strips all HTML tags when no anchor is present", () => {
      expect(db.extractText("<span>plain text</span>")).toBe("plain text");
    });

    it("returns plain text unchanged", () => {
      expect(db.extractText("hello world")).toBe("hello world");
    });

    it("handles nested tags by stripping all", () => {
      expect(db.extractText("<div><b>bold</b></div>")).toBe("bold");
    });
  });

  // ── transaction() ─────────────────────────────────────────────────────────
  describe("transaction()", () => {
    it("throws when not configured", async () => {
      const db = new DatabaseStorage(makeConfig(false), makeLogger());
      await expect(
        db.transaction([{ sql: "SELECT 1", params: [] }]),
      ).rejects.toThrow("Database not configured");
    });

    it("executes BEGIN, the queries, and COMMIT in order", async () => {
      const db = new DatabaseStorage(makeConfig(true), makeLogger());
      await db.transaction([
        { sql: "SELECT 1", params: [] },
        { sql: "SELECT 2", params: [] },
      ]);
      const calls = mockClientQuery.mock.calls.map((c) => c[0]);
      expect(calls[0]).toBe("BEGIN");
      expect(calls[calls.length - 1]).toBe("COMMIT");
    });

    it("executes ROLLBACK when a query throws", async () => {
      mockClientQuery
        .mockResolvedValueOnce(undefined) // BEGIN
        .mockRejectedValueOnce(new Error("constraint violation")); // first query
      const db = new DatabaseStorage(makeConfig(true), makeLogger());
      await expect(
        db.transaction([{ sql: "INSERT ...", params: [] }]),
      ).rejects.toThrow("constraint violation");
      const calls = mockClientQuery.mock.calls.map((c) => c[0]);
      expect(calls).toContain("ROLLBACK");
    });
  });
});
