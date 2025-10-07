const { saveJsonData, capturePdfScreenshot } = require("../paldo-scraper");
const fs = require("fs");
const path = require("path");

describe("File Operations", () => {
  const testFolderPath = path.join(__dirname, "test-output");
  const testTimestamp = "2024-01-15T10-30-00-123Z";

  beforeEach(() => {
    // Create test folder
    if (!fs.existsSync(testFolderPath)) {
      fs.mkdirSync(testFolderPath, { recursive: true });
    }
  });

  afterEach(() => {
    // Cleanup test folder
    if (fs.existsSync(testFolderPath)) {
      fs.rmSync(testFolderPath, { recursive: true, force: true });
    }
  });

  describe("saveJsonData", () => {
    it("should save JSON data to file with correct filename", () => {
      const testData = {
        transactionSummary: { rows: [{ id: 1, amount: 100 }] },
        bonusSummary: { rows: [{ id: 2, bonus: 50 }] },
        winloseSummary: { rows: [{ id: 3, win: 75 }] },
      };

      const filename = saveJsonData(testData, testFolderPath, testTimestamp);

      expect(filename).toBe(`summary-${testTimestamp}.json`);

      const filePath = path.join(testFolderPath, filename);
      expect(fs.existsSync(filePath)).toBe(true);
    });

    it("should save valid JSON format", () => {
      const testData = {
        transactionSummary: { rows: [{ id: 1, amount: 100 }] },
        bonusSummary: { rows: [] },
      };

      const filename = saveJsonData(testData, testFolderPath, testTimestamp);
      const filePath = path.join(testFolderPath, filename);

      const savedContent = fs.readFileSync(filePath, "utf8");
      const parsedData = JSON.parse(savedContent);

      expect(parsedData).toEqual(testData);
      expect(parsedData.transactionSummary.rows).toHaveLength(1);
      expect(parsedData.bonusSummary.rows).toHaveLength(0);
    });

    it("should format JSON with proper indentation", () => {
      const testData = { test: "data" };

      const filename = saveJsonData(testData, testFolderPath, testTimestamp);
      const filePath = path.join(testFolderPath, filename);

      const savedContent = fs.readFileSync(filePath, "utf8");

      // Check for 2-space indentation (JSON.stringify with indent 2)
      expect(savedContent).toContain('{\n  "test"');
    });

    it("should handle empty data object", () => {
      const testData = {};

      const filename = saveJsonData(testData, testFolderPath, testTimestamp);
      const filePath = path.join(testFolderPath, filename);

      expect(fs.existsSync(filePath)).toBe(true);

      const savedContent = fs.readFileSync(filePath, "utf8");
      const parsedData = JSON.parse(savedContent);

      expect(parsedData).toEqual({});
    });

    it("should handle complex nested data structures", () => {
      const testData = {
        transactionSummary: {
          total: 1000,
          rows: [{ id: 1, nested: { value: 100, items: [1, 2, 3] } }],
        },
      };

      const filename = saveJsonData(testData, testFolderPath, testTimestamp);
      const filePath = path.join(testFolderPath, filename);

      const savedContent = fs.readFileSync(filePath, "utf8");
      const parsedData = JSON.parse(savedContent);

      expect(parsedData.transactionSummary.rows[0].nested.items).toEqual([
        1, 2, 3,
      ]);
    });
  });

  describe("capturePdfScreenshot", () => {
    it("should return correct PDF filename format", async () => {
      // Mock page object with pdf method
      const mockPage = {
        pdf: jest.fn().mockResolvedValue(undefined),
      };

      const filename = await capturePdfScreenshot(
        mockPage,
        testFolderPath,
        testTimestamp
      );

      expect(filename).toBe(`summary-page-${testTimestamp}.pdf`);
    });

    it("should call page.pdf with correct options", async () => {
      const mockPage = {
        pdf: jest.fn().mockResolvedValue(undefined),
      };

      await capturePdfScreenshot(mockPage, testFolderPath, testTimestamp);

      expect(mockPage.pdf).toHaveBeenCalledTimes(1);

      const callArgs = mockPage.pdf.mock.calls[0][0];

      expect(callArgs.path).toContain(testFolderPath);
      expect(callArgs.format).toBe("A3");
      expect(callArgs.landscape).toBe(true);
      expect(callArgs.printBackground).toBe(true);
      expect(callArgs.margin).toBeDefined();
    });

    it("should use correct margin settings", async () => {
      const mockPage = {
        pdf: jest.fn().mockResolvedValue(undefined),
      };

      await capturePdfScreenshot(mockPage, testFolderPath, testTimestamp);

      const callArgs = mockPage.pdf.mock.calls[0][0];

      expect(callArgs.margin.top).toBe("10px");
      expect(callArgs.margin.right).toBe("10px");
      expect(callArgs.margin.bottom).toBe("10px");
      expect(callArgs.margin.left).toBe("10px");
    });

    it("should handle pdf generation errors", async () => {
      const mockPage = {
        pdf: jest.fn().mockRejectedValue(new Error("PDF generation failed")),
      };

      await expect(
        capturePdfScreenshot(mockPage, testFolderPath, testTimestamp)
      ).rejects.toThrow("PDF generation failed");
    });
  });
});
