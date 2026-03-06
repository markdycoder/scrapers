import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

/**
 * Backblaze B2 storage utility
 * Enabled when MPR_B2_UPLOAD_ENABLED=true and credentials are set in .env
 */
class B2Storage {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
    this.client = null;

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

  isEnabled() {
    return this.client !== null;
  }

  async upload(filePath, fileContent, contentType = "application/json") {
    if (!this.isEnabled()) return false;

    try {
      const s3Key = filePath.replace(/\\/g, "/");
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.config.b2.bucketName,
          Key: s3Key,
          Body: fileContent,
          ContentType: contentType,
        }),
      );
      await this.logger.log(`☁️  Uploaded to B2: ${s3Key}`);
      return true;
    } catch (error) {
      await this.logger.warn(`B2 upload failed: ${error.message}`);
      return false;
    }
  }

  async uploadBatch(files) {
    if (!this.isEnabled()) return { success: 0, failed: 0 };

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
}

export default B2Storage;
