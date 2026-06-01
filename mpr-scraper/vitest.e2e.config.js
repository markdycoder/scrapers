import { defineConfig } from "vitest/config";

/**
 * E2E test config — requires live site access, Playwright, and Chromium.
 * Runs each scraper fully (browser launch → login → fetch → save → DB → B2).
 * Run with: npm run test:e2e
 */
export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    include: ["tests/e2e/**/*.test.js"],
    testTimeout: 180000, // 3 min per test (full browser scrape)
    // Serial execution — scrapers share session cookies
    pool: "forks",
    poolOptions: {
      forks: { singleFork: true },
    },
  },
});
