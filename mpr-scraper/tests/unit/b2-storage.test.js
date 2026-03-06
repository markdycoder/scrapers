import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the AWS SDK before importing B2Storage
const mockSend = vi.fn().mockResolvedValue({});

vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: vi.fn().mockImplementation(() => ({ send: mockSend })),
  PutObjectCommand: vi
    .fn()
    .mockImplementation((params) => ({ _params: params })),
}));

import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import B2Storage from "../../src/storage/b2-storage.js";

const makeConfig = (enabled = true) => ({
  isB2Configured: vi.fn().mockReturnValue(enabled),
  b2: {
    keyId: "test-key-id",
    applicationKey: "test-app-key",
    bucketName: "test-bucket",
    endpoint: "s3.example.com",
  },
});

const makeLogger = () => ({
  log: vi.fn().mockResolvedValue(undefined),
  warn: vi.fn().mockResolvedValue(undefined),
});

describe("B2Storage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ── constructor ────────────────────────────────────────────────────────────
  describe("constructor", () => {
    it("creates S3Client with correct endpoint when configured", () => {
      new B2Storage(makeConfig(true), makeLogger());
      expect(S3Client).toHaveBeenCalledOnce();
      const ctorArg = S3Client.mock.calls[0][0];
      expect(ctorArg.endpoint).toBe("https://s3.example.com");
    });

    it("passes credentials to S3Client", () => {
      new B2Storage(makeConfig(true), makeLogger());
      const ctorArg = S3Client.mock.calls[0][0];
      expect(ctorArg.credentials.accessKeyId).toBe("test-key-id");
      expect(ctorArg.credentials.secretAccessKey).toBe("test-app-key");
    });

    it("does NOT create S3Client when B2 is not configured", () => {
      new B2Storage(makeConfig(false), makeLogger());
      expect(S3Client).not.toHaveBeenCalled();
    });
  });

  // ── isEnabled() ────────────────────────────────────────────────────────────
  describe("isEnabled()", () => {
    it("returns true when client was created", () => {
      const b2 = new B2Storage(makeConfig(true), makeLogger());
      expect(b2.isEnabled()).toBe(true);
    });

    it("returns false when not configured", () => {
      const b2 = new B2Storage(makeConfig(false), makeLogger());
      expect(b2.isEnabled()).toBe(false);
    });
  });

  // ── upload() ───────────────────────────────────────────────────────────────
  describe("upload()", () => {
    it("sends a PutObjectCommand with the correct bucket and key", async () => {
      const b2 = new B2Storage(makeConfig(), makeLogger());
      await b2.upload("output/2026/test.json", '{"data":1}');
      expect(mockSend).toHaveBeenCalledOnce();
      const cmd = PutObjectCommand.mock.calls[0][0];
      expect(cmd.Bucket).toBe("test-bucket");
      expect(cmd.Key).toBe("output/2026/test.json");
    });

    it("normalises Windows backslashes in the key", async () => {
      const b2 = new B2Storage(makeConfig(), makeLogger());
      await b2.upload("output\\2026\\03\\02\\test.json", "{}");
      const cmd = PutObjectCommand.mock.calls[0][0];
      expect(cmd.Key).not.toContain("\\");
      expect(cmd.Key).toBe("output/2026/03/02/test.json");
    });

    it("sets ContentType to application/json by default", async () => {
      const b2 = new B2Storage(makeConfig(), makeLogger());
      await b2.upload("test.json", "{}");
      const cmd = PutObjectCommand.mock.calls[0][0];
      expect(cmd.ContentType).toBe("application/json");
    });

    it("accepts a custom ContentType", async () => {
      const b2 = new B2Storage(makeConfig(), makeLogger());
      await b2.upload("page.html", "<html/>", "text/html");
      const cmd = PutObjectCommand.mock.calls[0][0];
      expect(cmd.ContentType).toBe("text/html");
    });

    it("returns true on success", async () => {
      const b2 = new B2Storage(makeConfig(), makeLogger());
      expect(await b2.upload("test.json", "{}")).toBe(true);
    });

    it("returns false and logs a warning when S3 throws", async () => {
      mockSend.mockRejectedValueOnce(new Error("request timeout"));
      const logger = makeLogger();
      const b2 = new B2Storage(makeConfig(), logger);
      const result = await b2.upload("test.json", "{}");
      expect(result).toBe(false);
      expect(logger.warn).toHaveBeenCalled();
    });

    it("returns false without calling S3 when disabled", async () => {
      const b2 = new B2Storage(makeConfig(false), makeLogger());
      const result = await b2.upload("test.json", "{}");
      expect(result).toBe(false);
      expect(mockSend).not.toHaveBeenCalled();
    });
  });

  // ── uploadBatch() ──────────────────────────────────────────────────────────
  describe("uploadBatch()", () => {
    it("uploads each file and reports success count", async () => {
      const b2 = new B2Storage(makeConfig(), makeLogger());
      const result = await b2.uploadBatch([
        { path: "a.json", content: "{}", contentType: "application/json" },
        { path: "b.json", content: "{}", contentType: "application/json" },
        { path: "c.json", content: "{}", contentType: "application/json" },
      ]);
      expect(result.success).toBe(3);
      expect(result.failed).toBe(0);
    });

    it("counts failed uploads correctly on partial error", async () => {
      mockSend
        .mockResolvedValueOnce({}) // first upload succeeds
        .mockRejectedValueOnce(new Error("S3 error")); // second fails
      const b2 = new B2Storage(makeConfig(), makeLogger());
      const result = await b2.uploadBatch([
        { path: "a.json", content: "{}", contentType: "application/json" },
        { path: "b.json", content: "{}", contentType: "application/json" },
      ]);
      expect(result.success).toBe(1);
      expect(result.failed).toBe(1);
    });

    it("returns { success: 0, failed: 0 } when disabled", async () => {
      const b2 = new B2Storage(makeConfig(false), makeLogger());
      const result = await b2.uploadBatch([
        { path: "x.json", content: "{}", contentType: "application/json" },
      ]);
      expect(result).toEqual({ success: 0, failed: 0 });
      expect(mockSend).not.toHaveBeenCalled();
    });

    it("handles an empty files array", async () => {
      const b2 = new B2Storage(makeConfig(), makeLogger());
      const result = await b2.uploadBatch([]);
      expect(result.success).toBe(0);
      expect(result.failed).toBe(0);
    });

    it("logs batch summary when at least one upload succeeds", async () => {
      const logger = makeLogger();
      const b2 = new B2Storage(makeConfig(), logger);
      await b2.uploadBatch([
        { path: "a.json", content: "{}", contentType: "application/json" },
      ]);
      expect(logger.log).toHaveBeenCalled();
    });
  });
});
