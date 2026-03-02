/**
 * B2Storage — stub (B2 uploads are disabled for the GRS scraper).
 * GRS_B2_UPLOAD_ENABLED=false in .env; this class is required by BaseScraper
 * but never actually uploads anything.
 */
class B2Storage {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
  }

  /** Always returns false — B2 is disabled for this project. */
  isEnabled() {
    return false;
  }

  async upload() {
    return false;
  }

  async uploadBatch() {
    return { success: 0, failed: 0 };
  }
}

export default B2Storage;
