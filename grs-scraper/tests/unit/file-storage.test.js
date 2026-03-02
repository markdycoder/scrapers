import { describe, it, expect, vi, beforeEach } from "vitest";
import { format } from "date-fns";

vi.mock("fs/promises", () => ({
  writeFile: vi.fn().mockResolvedValue(undefined),
  mkdir: vi.fn().mockResolvedValue(undefined),
}));

import { writeFile, mkdir } from "fs/promises";
import FileStorage from "../../src/storage/file-storage.js";

const makeLogger = () => ({
  log: vi.fn().mockResolvedValue(undefined),
});

describe("FileStorage", () => {
  let storage;

  beforeEach(() => {
    storage = new FileStorage(makeLogger());
    vi.clearAllMocks();
  });

  // ── generateFilename() ────────────────────────────────────────────────────
  describe("generateFilename()", () => {
    it("generates a filename in the format prefix-YYYY-MM-DD-HH-mm.json", () => {
      const filename = storage.generateFilename("member-report");
      const today = format(new Date(), "yyyy-MM-dd");
      expect(filename).toMatch(
        new RegExp(`^member-report-${today}-\\d{2}-\\d{2}\\.json$`),
      );
    });

    it("uses a custom extension when provided", () => {
      const filename = storage.generateFilename("report", "html");
      expect(filename).toMatch(/\.html$/);
    });

    it("works with different prefixes", () => {
      expect(storage.generateFilename("summary")).toMatch(/^summary-/);
      expect(storage.generateFilename("daily-winloss")).toMatch(
        /^daily-winloss-/,
      );
    });
  });

  // ── getDefaultDirectory() ────────────────────────────────────────────────
  describe("getDefaultDirectory()", () => {
    it("returns a path rooted at output/", () => {
      const dir = storage.getDefaultDirectory();
      expect(dir).toMatch(/^output\//);
    });

    it("includes current year/month/day", () => {
      const now = new Date();
      const year = format(now, "yyyy");
      const month = format(now, "MM");
      const day = format(now, "dd");
      const dir = storage.getDefaultDirectory();
      expect(dir).toContain(year);
      expect(dir).toContain(month);
      expect(dir).toContain(day);
    });
  });

  // ── getScraperDirectory() ────────────────────────────────────────────────
  describe("getScraperDirectory()", () => {
    it("includes the scraper type", () => {
      const dir = storage.getScraperDirectory("member-report", "1m");
      expect(dir).toContain("member-report");
    });

    it("includes the interval segment", () => {
      const dir = storage.getScraperDirectory("summary", "1m");
      expect(dir).toContain("1m");
    });

    it("includes optional subdirectory when given", () => {
      const dir = storage.getScraperDirectory("summary", "manual", "archive");
      expect(dir).toContain("archive");
    });

    it("omits subdirectory segment when not provided", () => {
      const dir = storage.getScraperDirectory("summary", "manual");
      expect(dir).not.toContain("undefined");
    });

    it("omits interval when falsy", () => {
      const dir = storage.getScraperDirectory("summary", null);
      expect(dir).not.toContain("null");
    });
  });

  // ── saveJson() ────────────────────────────────────────────────────────────
  describe("saveJson()", () => {
    it("creates the directory with recursive flag", async () => {
      await storage.saveJson({ key: "val" }, "out.json", "output/test");
      expect(mkdir).toHaveBeenCalledWith("output/test", { recursive: true });
    });

    it("writes the file to the correct path", async () => {
      await storage.saveJson({ foo: "bar" }, "test.json", "output/test");
      expect(writeFile).toHaveBeenCalledWith(
        "output/test/test.json",
        expect.stringContaining('"foo": "bar"'),
      );
    });

    it("returns path and content", async () => {
      const result = await storage.saveJson(
        { a: 1 },
        "result.json",
        "output/dir",
      );
      expect(result.path).toBe("output/dir/result.json");
      expect(result.content).toBeTruthy();
    });

    it("content is valid JSON matching the input data", async () => {
      const data = { key: "value", num: 42, arr: [1, 2] };
      const result = await storage.saveJson(data, "x.json", "dir");
      expect(JSON.parse(result.content)).toEqual(data);
    });

    it("pretty-prints the JSON (indented)", async () => {
      const result = await storage.saveJson({ x: 1 }, "x.json", "dir");
      // Pretty-printed JSON has newlines
      expect(result.content).toContain("\n");
    });

    it("calls the logger after saving", async () => {
      const logger = makeLogger();
      const s = new FileStorage(logger);
      await s.saveJson({}, "f.json", "dir");
      expect(logger.log).toHaveBeenCalled();
    });
  });
});
