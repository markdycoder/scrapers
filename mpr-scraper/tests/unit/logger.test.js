import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock fs/promises BEFORE importing Logger so the real appendFile is never called
vi.mock("fs/promises", () => ({
  appendFile: vi.fn().mockResolvedValue(undefined),
}));

import { appendFile } from "fs/promises";
import Logger from "../../src/core/logger.js";

describe("Logger", () => {
  let logger;
  let consoleSpy;

  beforeEach(() => {
    logger = new Logger("test.log");
    consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.clearAllMocks();
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  // ── log() ─────────────────────────────────────────────────────────────────
  describe("log()", () => {
    it("writes timestamped message to console", async () => {
      await logger.log("hello world");
      expect(consoleSpy).toHaveBeenCalledOnce();
      expect(consoleSpy.mock.calls[0][0]).toMatch(
        /\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\] hello world/,
      );
    });

    it("appends timestamped message to log file with newline", async () => {
      await logger.log("file write test");
      expect(appendFile).toHaveBeenCalledOnce();
      expect(appendFile).toHaveBeenCalledWith(
        "test.log",
        expect.stringMatching(/file write test\n$/),
      );
    });

    it("survives file-write errors without throwing", async () => {
      appendFile.mockRejectedValueOnce(new Error("disk full"));
      await expect(logger.log("still ok")).resolves.toBeUndefined();
      expect(consoleSpy).toHaveBeenCalled();
    });

    it("uses the log file name passed to constructor", async () => {
      const customLogger = new Logger("custom.log");
      await customLogger.log("test");
      expect(appendFile).toHaveBeenCalledWith("custom.log", expect.any(String));
    });
  });

  // ── info() ────────────────────────────────────────────────────────────────
  describe("info()", () => {
    it("prepends ℹ️ emoji", async () => {
      await logger.info("info message");
      expect(consoleSpy.mock.calls[0][0]).toContain("ℹ️");
      expect(consoleSpy.mock.calls[0][0]).toContain("info message");
    });
  });

  // ── success() ─────────────────────────────────────────────────────────────
  describe("success()", () => {
    it("prepends ✅ emoji", async () => {
      await logger.success("all good");
      expect(consoleSpy.mock.calls[0][0]).toContain("✅");
      expect(consoleSpy.mock.calls[0][0]).toContain("all good");
    });
  });

  // ── warn() ────────────────────────────────────────────────────────────────
  describe("warn()", () => {
    it("prepends ⚠️ emoji", async () => {
      await logger.warn("caution");
      expect(consoleSpy.mock.calls[0][0]).toContain("⚠️");
      expect(consoleSpy.mock.calls[0][0]).toContain("caution");
    });
  });

  // ── error() ───────────────────────────────────────────────────────────────
  describe("error()", () => {
    it("prepends ❌ emoji", async () => {
      await logger.error("something broke");
      expect(consoleSpy.mock.calls[0][0]).toContain("❌");
      expect(consoleSpy.mock.calls[0][0]).toContain("something broke");
    });
  });

  // ── separator() ───────────────────────────────────────────────────────────
  describe("separator()", () => {
    it("writes a line of = characters", async () => {
      await logger.separator();
      expect(consoleSpy.mock.calls[0][0]).toContain("=".repeat(40));
    });

    it("writes the separator then the message on a second call", async () => {
      await logger.separator("Section Title");
      expect(consoleSpy).toHaveBeenCalledTimes(2);
      expect(consoleSpy.mock.calls[1][0]).toContain("Section Title");
    });

    it("only writes separator line when no message given", async () => {
      await logger.separator();
      expect(consoleSpy).toHaveBeenCalledTimes(1);
    });
  });
});
