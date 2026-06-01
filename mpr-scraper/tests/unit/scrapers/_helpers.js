/**
 * Shared mock setup for scraper unit tests.
 *
 * All tests that instantiate a scraper class should call vi.mock() for EACH
 * of these modules at the TOP of the test file (before any imports) so the
 * mocks are hoisted correctly by Vitest.
 *
 * Copy the vi.mock() block from this comment into the relevant test file — they
 * cannot be re-exported because vi.mock() is hoisted to the top of each file.
 *
 * ───────────────────────────────────────────────────────────────────────────
 * vi.mock("../../../src/core/browser.js",     BROWSER_MOCK)
 * vi.mock("../../../src/core/session.js",     SESSION_MOCK)
 * vi.mock("../../../src/core/auth.js",        AUTH_MOCK)
 * vi.mock("../../../src/core/csrf.js",        CSRF_MOCK)
 * vi.mock("../../../src/core/lock-manager.js",LOCK_MOCK)
 * vi.mock("../../../src/storage/file-storage.js",   FILE_MOCK)
 * vi.mock("../../../src/storage/b2-storage.js",     B2_MOCK)
 * vi.mock("../../../src/storage/database-storage.js", DB_MOCK)
 * ───────────────────────────────────────────────────────────────────────────
 */

import { vi } from "vitest";

/** Minimal logger mock that resolves all calls to undefined */
export const makeLogger = () => ({
  log: vi.fn().mockResolvedValue(undefined),
  info: vi.fn().mockResolvedValue(undefined),
  warn: vi.fn().mockResolvedValue(undefined),
  error: vi.fn().mockResolvedValue(undefined),
  success: vi.fn().mockResolvedValue(undefined),
  separator: vi.fn().mockResolvedValue(undefined),
});

/** Config mock with all required fields populated */
export const makeConfig = (overrides = {}) => ({
  site: "mpr",
  loginUrl: "https://mpr.example.com/login",
  username: "testuser",
  password: "testpass",
  apiBaseUrl: "https://api.example.com",
  apiKey: "apikey123",
  validate: vi.fn(),
  isB2Configured: vi.fn().mockReturnValue(false),
  isDatabaseConfigured: vi.fn().mockReturnValue(false),
  b2: { enabled: false },
  database: {},
  proxy: {},
  ...overrides,
});
