import { defineConfig } from "vitest/config";

/**
 * Integration test config — requires a live PostgreSQL database and B2 bucket.
 * Run with: npm run test:integration
 */
export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    include: ["tests/integration/**/*.test.js"],
    testTimeout: 30000,
    // Run integration tests serially to avoid DB connection pool exhaustion
    pool: "forks",
    poolOptions: {
      forks: { singleFork: true },
    },
  },
});
