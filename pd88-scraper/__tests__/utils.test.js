const {
  generateTimestamp,
  getTodayDate,
  createFolderStructure,
} = require("../paldo-scraper");
const fs = require("fs");
const path = require("path");

describe("Utility Functions", () => {
  describe("generateTimestamp", () => {
    it("should return a timestamp in ISO format with replaced colons and dots", () => {
      const timestamp = generateTimestamp();

      // Check format: YYYY-MM-DDTHH-MM-SS-sssZ
      expect(timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/);

      // Ensure no colons or dots
      expect(timestamp).not.toContain(":");
      expect(timestamp).not.toContain(".");
    });

    it("should generate unique timestamps when called multiple times", async () => {
      const timestamp1 = generateTimestamp();

      // Wait a tiny bit to ensure time difference
      await new Promise((resolve) => setTimeout(resolve, 10));

      const timestamp2 = generateTimestamp();

      expect(timestamp1).not.toBe(timestamp2);
    });
  });

  describe("getTodayDate", () => {
    it("should return date in YYYY-MM-DD format", () => {
      const date = getTodayDate();

      // Check format
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);

      // Verify it's today's date
      const today = new Date().toISOString().split("T")[0];
      expect(date).toBe(today);
    });

    it("should not include time components", () => {
      const date = getTodayDate();

      expect(date).not.toContain("T");
      expect(date).not.toContain(":");
      expect(date.split("-")).toHaveLength(3);
    });
  });

  describe("createFolderStructure", () => {
    const testDate = "2024-01-15";
    const testTimestamp = "2024-01-15T10-30-00-123Z";

    let testPath;

    afterEach(() => {
      // Cleanup test folders
      if (testPath && fs.existsSync(testPath)) {
        fs.rmSync(testPath, { recursive: true, force: true });
      }
    });

    it("should create nested folder structure", () => {
      const result = createFolderStructure(testDate, testTimestamp);

      testPath = path.join(__dirname, "..", result.dateFolderName);

      expect(result.dateFolderName).toBe("summary-2024-01-15");
      expect(result.runFolderName).toBe("summary-2024-01-15T10-30-00-123Z");
      expect(fs.existsSync(result.runFolderPath)).toBe(true);
    });

    it("should not throw error if folder already exists", () => {
      // Create once
      const result1 = createFolderStructure(testDate, testTimestamp);
      testPath = path.join(__dirname, "..", result1.dateFolderName);

      // Create again - should not throw
      expect(() => {
        createFolderStructure(testDate, testTimestamp);
      }).not.toThrow();
    });

    it("should return correct path structure", () => {
      const result = createFolderStructure(testDate, testTimestamp);

      testPath = path.join(__dirname, "..", result.dateFolderName);

      const expectedRunPath = path.join(
        __dirname,
        "..",
        result.dateFolderName,
        result.runFolderName
      );

      expect(result.runFolderPath).toBe(expectedRunPath);
    });
  });
});
