/**
 * Integration tests — Backblaze B2 storage
 *
 * These tests use the REAL B2 bucket from .env.
 * All test objects are written under the "_test/" prefix and cleaned up.
 * Run with: npm run test:integration
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  S3Client,
  ListObjectsV2Command,
  DeleteObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import Config from "../../src/config/config.js";
import Logger from "../../src/core/logger.js";
import B2Storage from "../../src/storage/b2-storage.js";

describe("B2 Integration", () => {
  let config;
  let logger;
  let b2;
  let rawClient;
  const uploadedKeys = [];

  beforeAll(() => {
    config = new Config("mpr");
    logger = new Logger("tests/integration/b2-test.log");
    b2 = new B2Storage(config, logger);

    // Raw S3 client for verification / cleanup
    rawClient = new S3Client({
      endpoint: `https://${config.b2.endpoint}`,
      region: "us-west-004",
      credentials: {
        accessKeyId: config.b2.keyId,
        secretAccessKey: config.b2.applicationKey,
      },
    });
  });

  afterAll(async () => {
    // Delete all test objects created during the run
    for (const key of uploadedKeys) {
      try {
        await rawClient.send(
          new DeleteObjectCommand({ Bucket: config.b2.bucketName, Key: key }),
        );
      } catch (_) {
        // Best effort
      }
    }
  });

  // ── isEnabled() ───────────────────────────────────────────────────────────
  it("isEnabled() returns true with valid credentials from .env", () => {
    expect(b2.isEnabled()).toBe(true);
  });

  // ── upload() ──────────────────────────────────────────────────────────────
  it("upload() returns true for a successful upload", async () => {
    const key = `_test/vitest-upload-${Date.now()}.json`;
    uploadedKeys.push(key);

    const result = await b2.upload(key, JSON.stringify({ test: true }));
    expect(result).toBe(true);
  });

  it("upload() — object is actually reachable in B2 after upload", async () => {
    const key = `_test/vitest-head-${Date.now()}.json`;
    uploadedKeys.push(key);
    await b2.upload(key, '{"verify":true}');

    // HeadObject confirms the object exists and has correct content-type
    const head = await rawClient.send(
      new HeadObjectCommand({ Bucket: config.b2.bucketName, Key: key }),
    );
    expect(head.ContentType).toBe("application/json");
  });

  it("upload() normalises Windows backslashes in the stored key", async () => {
    const key = `_test\\vitest-slash-${Date.now()}.json`;
    const expectedKey = key.replace(/\\/g, "/");
    uploadedKeys.push(expectedKey);

    const result = await b2.upload(key, "{}");
    expect(result).toBe(true);

    // Verify the object was stored with forward slashes
    const head = await rawClient.send(
      new HeadObjectCommand({ Bucket: config.b2.bucketName, Key: expectedKey }),
    );
    expect(head.$metadata.httpStatusCode).toBe(200);
  });

  it("upload() returns false on invalid credentials", async () => {
    const badConfig = {
      isB2Configured: () => true,
      b2: {
        keyId: "INVALID_KEY_ID",
        applicationKey: "INVALID_APP_KEY",
        bucketName: config.b2.bucketName,
        endpoint: config.b2.endpoint,
      },
    };
    const badB2 = new B2Storage(badConfig, logger);
    const result = await badB2.upload("_test/should-fail.json", "{}");
    expect(result).toBe(false);
  });

  // ── uploadBatch() ─────────────────────────────────────────────────────────
  it("uploadBatch() uploads all files and reports correct success count", async () => {
    const files = Array.from({ length: 3 }, (_, i) => {
      const key = `_test/vitest-batch-${Date.now()}-${i}.json`;
      uploadedKeys.push(key);
      return {
        path: key,
        content: JSON.stringify({ i }),
        contentType: "application/json",
      };
    });

    const result = await b2.uploadBatch(files);
    expect(result.success).toBe(3);
    expect(result.failed).toBe(0);
  });

  it("uploadBatch() returns { success:0, failed:0 } for empty array", async () => {
    const result = await b2.uploadBatch([]);
    expect(result).toEqual({ success: 0, failed: 0 });
  });

  // ── Bucket listing ────────────────────────────────────────────────────────
  it("can list objects in the bucket", async () => {
    const res = await rawClient.send(
      new ListObjectsV2Command({
        Bucket: config.b2.bucketName,
        MaxKeys: 5,
      }),
    );
    // KeyCount may be 0 only if bucket is completely empty (unlikely in production)
    expect(res.KeyCount).toBeGreaterThanOrEqual(0);
  });
});
