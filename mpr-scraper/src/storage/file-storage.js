import { writeFile, mkdir } from "fs/promises";
import { format } from "date-fns";

/**
 * File storage utility
 * Follows Single Responsibility Principle - only handles file operations
 */
class FileStorage {
  constructor(logger) {
    this.logger = logger;
  }

  /**
   * Save JSON data to file with organized directory structure
   */
  async saveJson(data, filename, subdirectory = "") {
    const content = JSON.stringify(data, null, 2);

    // Ensure directory exists
    const dirPath = subdirectory
      ? `${subdirectory}`
      : this.getDefaultDirectory();
    await mkdir(dirPath, { recursive: true });

    const fullPath = `${dirPath}/${filename}`;
    await writeFile(fullPath, content);
    await this.logger.log(`💾 JSON saved: ${fullPath}`);

    return { path: fullPath, content };
  }

  /**
   * Save HTML content to file
   */
  async saveHtml(html, filename, subdirectory = "") {
    const dirPath = subdirectory
      ? `${subdirectory}`
      : this.getDefaultDirectory();
    await mkdir(dirPath, { recursive: true });

    const fullPath = `${dirPath}/${filename}`;
    await writeFile(fullPath, html);
    await this.logger.log(`💾 HTML saved: ${fullPath}`);

    return { path: fullPath, content: html };
  }

  /**
   * Get default output directory based on current date
   */
  getDefaultDirectory() {
    const now = new Date();
    const year = format(now, "yyyy");
    const month = format(now, "MM");
    const day = format(now, "dd");
    return `output/${year}/${month}/${day}`;
  }

  /**
   * Generate timestamped filename
   */
  generateFilename(prefix, extension = "json") {
    const now = new Date();
    const dateStr = format(now, "yyyy-MM-dd");
    const timeStr = format(now, "HH-mm");
    return `${prefix}-${dateStr}-${timeStr}.${extension}`;
  }

  /**
   * Get organized directory path for specific scraper type
   */
  getScraperDirectory(scraperType, interval = "manual", subdirectory = null) {
    const baseDir = this.getDefaultDirectory();
    let path = `${baseDir}/${scraperType}`;

    if (interval) {
      path += `/${interval}`;
    }

    if (subdirectory) {
      path += `/${subdirectory}`;
    }

    return path;
  }
}

export default FileStorage;
