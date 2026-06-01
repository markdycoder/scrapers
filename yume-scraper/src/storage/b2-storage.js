import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { spawn } from "child_process";
import { fileURLToPath } from "url";

/**
 * Backblaze B2 storage utility
 * Follows Single Responsibility Principle - only handles B2 uploads
 * Follows Dependency Inversion - depends on config abstraction
 */
class B2Storage {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
    this.client = null;
    this.workerPath = fileURLToPath(
      new URL("./b2-upload-worker.js", import.meta.url),
    );

    if (this.config.isB2Configured()) {
      this.client = new S3Client({
        endpoint: `https://${this.config.b2.endpoint}`,
        region: "us-west-004",
        credentials: {
          accessKeyId: this.config.b2.keyId,
          secretAccessKey: this.config.b2.applicationKey,
        },
      });
    }
  }

  /**
   * Check if B2 is configured and enabled
   */
  isEnabled() {
    return this.client !== null;
  }

  /**
   * Upload file to Backblaze B2
   */
  async upload(filePath, fileContent, contentType = "application/json") {
    if (!this.isEnabled()) {
      await this.logger.info("Backblaze B2 not configured, skipping upload");
      return false;
    }

    try {
      // Normalize path separators for S3 key
      const s3Key = filePath.replace(/\\/g, "/");

      const command = new PutObjectCommand({
        Bucket: this.config.b2.bucketName,
        Key: s3Key,
        Body: fileContent,
        ContentType: contentType,
      });

      await this.client.send(command);
      await this.logger.log(`☁️  Uploaded to B2: ${s3Key}`);
      return true;
    } catch (error) {
      await this.logger.warn(`B2 upload failed: ${error.message}`);
      return false;
    }
  }

  /**
   * Upload multiple files in parallel
   */
  async uploadBatch(files) {
    if (!this.isEnabled()) {
      return { success: 0, failed: 0 };
    }

    const results = await Promise.allSettled(
      files.map(({ path, content, contentType }) =>
        this.upload(path, content, contentType),
      ),
    );

    const success = results.filter(
      (r) => r.status === "fulfilled" && r.value,
    ).length;
    const failed = results.length - success;

    if (success > 0) {
      await this.logger.log(
        `☁️  B2 batch upload: ${success} succeeded, ${failed} failed`,
      );
    }

    return { success, failed };
  }

  /**
   * Queue uploads in a detached worker so scraping and DB writes are not blocked.
   */
  async queueUploadBatch(files) {
    if (!this.isEnabled() || files.length === 0) {
      return false;
    }

    try {
      const workerPayload = files.map(({ path, contentType }) => ({
        path,
        contentType,
      }));

      const child = spawn(
        process.execPath,
        [this.workerPath, JSON.stringify(workerPayload)],
        {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        },
      );

      child.unref();

      await this.logger.log(
        `☁️  Queued ${files.length} file(s) for asynchronous B2 upload`,
      );

      return true;
    } catch (error) {
      await this.logger.warn(`Failed to queue B2 upload: ${error.message}`);
      return false;
    }
  }
}

export default B2Storage;
