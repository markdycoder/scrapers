/**
 * E2E tests — Full scraper runs against the live GRS site
 *
 * These tests:
 *  1. Launch a real Chromium browser (via Playwright)
 *  2. Log in to https://grs.nigaxo.com
 *  3. Scrape data from the live endpoints
 *  4. Write JSON output files and (if B2 is enabled) upload to B2
 *  5. Persist records to the real PostgreSQL database
 *
 * Run with: npm run test:e2e
 * Each test has a 3-minute timeout to allow for slow network / login.
 *
 * Prerequisites:
 *  - Chromium is installed:  npm run install-browser
 *  - .env has valid GRS_* and DB credentials
 *  - grs_scraper_dev schema is applied: psql -f schema.sql
 */
import { describe, it, expect, beforeAll } from "vitest";
import { format } from "date-fns";
import Config from "../../src/config/config.js";
import Logger from "../../src/core/logger.js";
import MemberReportScraper from "../../src/scrapers/member-report-scraper.js";
import SummaryScraper from "../../src/scrapers/summary-scraper.js";
import DailyWinlossScraper from "../../src/scrapers/daily-winloss-scraper.js";

const TIMEOUT = 180_000; // 3 minutes per scraper run
const today = format(new Date(), "yyyy-MM-dd");

describe("E2E — MemberReportScraper", () => {
  let config;
  let logger;

  beforeAll(() => {
    config = new Config("grs");
    logger = new Logger("tests/e2e/e2e-member-report.log");
  });

  it(
    "runs to completion and returns non-empty records",
    async () => {
      const scraper = new MemberReportScraper(config, logger);
      const result = await scraper.run({
        dateFrom: today,
        dateTo: today,
        interval: "e2e-test",
      });

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty("member-report");

      const report = result.data["member-report"];
      expect(Array.isArray(report.records)).toBe(true);
      expect(report.records.length).toBeGreaterThan(0);
      expect(report.date_from).toBe(today);
      expect(report.date_to).toBe(today);
    },
    TIMEOUT,
  );

  it(
    "each record has required fields",
    async () => {
      const scraper = new MemberReportScraper(config, logger);
      const result = await scraper.run({
        dateFrom: today,
        dateTo: today,
        interval: "e2e-test",
      });

      expect(result.success).toBe(true);
      const records = result.data["member-report"].records;

      for (const rec of records.slice(0, 5)) {
        expect(typeof rec.member_id).toBe("number");
        expect(typeof rec.username).toBe("string");
        expect(typeof rec.deposit_count).toBe("number");
        expect(typeof rec.deposit_amount).toBe("number");
        expect(typeof rec.winloss).toBe("number");
      }
    },
    TIMEOUT,
  );
});

describe("E2E — DailyWinlossScraper", () => {
  let config;
  let logger;

  beforeAll(() => {
    config = new Config("grs");
    logger = new Logger("tests/e2e/e2e-daily-winloss.log");
  });

  it(
    "runs to completion and returns at least one record",
    async () => {
      const scraper = new DailyWinlossScraper(config, logger);
      const result = await scraper.run({ interval: "e2e-test" });

      expect(result.success).toBe(true);
      expect(Array.isArray(result.data.records)).toBe(true);
      expect(result.data.records.length).toBeGreaterThanOrEqual(1);
    },
    TIMEOUT,
  );

  it(
    "record has expected financial fields",
    async () => {
      const scraper = new DailyWinlossScraper(config, logger);
      const result = await scraper.run({ interval: "e2e-test" });
      expect(result.success).toBe(true);

      const rec = result.data.records[0];
      expect(rec).toHaveProperty("deposit");
      expect(rec).toHaveProperty("withdraw");
      expect(rec).toHaveProperty("winloss");
      expect(rec).toHaveProperty("register");
      expect(typeof rec.deposit).toBe("number");
    },
    TIMEOUT,
  );
});

describe("E2E — SummaryScraper", () => {
  let config;
  let logger;

  beforeAll(() => {
    config = new Config("grs");
    logger = new Logger("tests/e2e/e2e-summary.log");
  });

  it(
    "runs to completion and returns summary data",
    async () => {
      const scraper = new SummaryScraper(config, logger);
      const result = await scraper.run({
        dateFrom: today,
        dateTo: today,
        interval: "e2e-test",
      });

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty("summary");

      const summary = result.data.summary;
      expect(summary).toHaveProperty("metadata");
      expect(summary).toHaveProperty("data");
      expect(summary.metadata.date_from).toBe(today);
    },
    TIMEOUT,
  );

  it(
    "summary data fields are numeric",
    async () => {
      const scraper = new SummaryScraper(config, logger);
      const result = await scraper.run({
        dateFrom: today,
        dateTo: today,
        interval: "e2e-test",
      });

      expect(result.success).toBe(true);
      const data = result.data.summary.data;

      expect(typeof data.register).toBe("number");
      expect(typeof data.deposit.count).toBe("number");
      expect(typeof data.deposit.amount).toBe("number");
      expect(typeof data.withdraw.count).toBe("number");
    },
    TIMEOUT,
  );
});
