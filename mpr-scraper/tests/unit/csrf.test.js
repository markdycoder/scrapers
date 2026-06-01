import { describe, it, expect, vi, beforeEach } from "vitest";
import CsrfExtractor from "../../src/core/csrf.js";

const makeLogger = () => ({
  log: vi.fn().mockResolvedValue(undefined),
});

/**
 * Creates a minimal page mock that simulates the page already having a token
 * returned from the evaluate call.
 */
const makePage = (evaluatedToken = "fresh-token-xyz") => ({
  goto: vi.fn().mockResolvedValue(undefined),
  waitForTimeout: vi.fn().mockResolvedValue(undefined),
  evaluate: vi.fn().mockResolvedValue(evaluatedToken),
  url: vi.fn().mockReturnValue("https://example.com/dashboard"),
});

describe("CsrfExtractor", () => {
  let csrf;

  beforeEach(() => {
    csrf = new CsrfExtractor(makeLogger());
  });

  // ── getCachedToken() ───────────────────────────────────────────────────────
  describe("getCachedToken()", () => {
    it("returns null for a key that was never cached", () => {
      expect(csrf.getCachedToken("/nonexistent")).toBeNull();
    });

    it("returns null for an expired entry (older than cacheTimeout)", () => {
      csrf.tokenCache.set("/test", { token: "old", timestamp: 0 });
      expect(csrf.getCachedToken("/test")).toBeNull();
    });

    it("removes the expired entry from the cache", () => {
      csrf.tokenCache.set("/test", { token: "old", timestamp: 0 });
      csrf.getCachedToken("/test");
      expect(csrf.tokenCache.has("/test")).toBe(false);
    });

    it("returns the token for a fresh cache entry", () => {
      csrf.tokenCache.set("/test", {
        token: "valid-abc",
        timestamp: Date.now(),
      });
      expect(csrf.getCachedToken("/test")).toBe("valid-abc");
    });

    it("returns the token for an entry just within the 10-minute window", () => {
      const nineMinAgo = Date.now() - 9 * 60 * 1000;
      csrf.tokenCache.set("/test", {
        token: "still-valid",
        timestamp: nineMinAgo,
      });
      expect(csrf.getCachedToken("/test")).toBe("still-valid");
    });

    it("returns null for an entry just past the 10-minute window", () => {
      const elevenMinAgo = Date.now() - 11 * 60 * 1000;
      csrf.tokenCache.set("/test", {
        token: "expired",
        timestamp: elevenMinAgo,
      });
      expect(csrf.getCachedToken("/test")).toBeNull();
    });
  });

  // ── cacheToken() ───────────────────────────────────────────────────────────
  describe("cacheToken()", () => {
    it("stores token with current timestamp", () => {
      const before = Date.now();
      csrf.cacheToken("/test", "abc123");
      const after = Date.now();
      const entry = csrf.tokenCache.get("/test");
      expect(entry.token).toBe("abc123");
      expect(entry.timestamp).toBeGreaterThanOrEqual(before);
      expect(entry.timestamp).toBeLessThanOrEqual(after);
    });

    it("overwrites an existing cache entry", () => {
      csrf.cacheToken("/test", "first");
      csrf.cacheToken("/test", "second");
      expect(csrf.tokenCache.get("/test").token).toBe("second");
    });
  });

  // ── invalidateToken() ──────────────────────────────────────────────────────
  describe("invalidateToken()", () => {
    it("removes a cached token", () => {
      csrf.tokenCache.set("/test", { token: "abc", timestamp: Date.now() });
      csrf.invalidateToken("/test");
      expect(csrf.tokenCache.has("/test")).toBe(false);
    });

    it("does not throw when the key does not exist", () => {
      expect(() => csrf.invalidateToken("/nonexistent")).not.toThrow();
    });
  });

  // ── clearCache() ───────────────────────────────────────────────────────────
  describe("clearCache()", () => {
    it("removes all entries", () => {
      csrf.tokenCache.set("/a", { token: "1", timestamp: Date.now() });
      csrf.tokenCache.set("/b", { token: "2", timestamp: Date.now() });
      csrf.clearCache();
      expect(csrf.tokenCache.size).toBe(0);
    });
  });

  // ── extractToken() — caching behaviour ────────────────────────────────────
  describe("extractToken() — caching", () => {
    it("returns cached token without navigating the page", async () => {
      csrf.tokenCache.set("/dashboard", {
        token: "cached-token-abc",
        timestamp: Date.now(),
      });
      const page = makePage();
      const token = await csrf.extractToken(
        page,
        "/dashboard",
        "https://example.com",
      );
      expect(token).toBe("cached-token-abc");
      expect(page.goto).not.toHaveBeenCalled();
    });

    it("navigates and evaluates when no cached token exists", async () => {
      const page = makePage("brand-new-token");
      const token = await csrf.extractToken(
        page,
        "/dashboard",
        "https://example.com",
      );
      expect(page.goto).toHaveBeenCalledWith(
        "https://example.com/dashboard",
        expect.anything(),
      );
      expect(token).toBe("brand-new-token");
    });

    it("caches the newly extracted token for subsequent calls", async () => {
      const page = makePage("newly-extracted");
      await csrf.extractToken(page, "/dashboard", "https://example.com");
      // Second call should NOT navigate again
      const page2 = makePage("should-not-be-called");
      const token = await csrf.extractToken(
        page2,
        "/dashboard",
        "https://example.com",
      );
      expect(page2.goto).not.toHaveBeenCalled();
      expect(token).toBe("newly-extracted");
    });

    it("re-fetches when cached token is expired", async () => {
      const expiredTimestamp = Date.now() - 15 * 60 * 1000;
      csrf.tokenCache.set("/dashboard", {
        token: "old-token",
        timestamp: expiredTimestamp,
      });
      const page = makePage("fresh-token-after-expiry");
      const token = await csrf.extractToken(
        page,
        "/dashboard",
        "https://example.com",
      );
      expect(page.goto).toHaveBeenCalled();
      expect(token).toBe("fresh-token-after-expiry");
    });

    it("throws when page evaluates to null (token not found on page)", async () => {
      // First evaluate: no token found (null)
      // Second evaluate: debug info scan also finds nothing
      const page = {
        goto: vi.fn().mockResolvedValue(undefined),
        waitForTimeout: vi.fn().mockResolvedValue(undefined),
        evaluate: vi
          .fn()
          .mockResolvedValueOnce(null) // first call — no token found in DOM
          .mockResolvedValueOnce({
            // second call — debug page scan
            title: "Test Page",
            url: "https://example.com/dashboard",
            csrfMatch: null,
            tokenMatch: null,
          }),
        url: vi.fn().mockReturnValue("https://example.com/dashboard"),
      };
      await expect(
        csrf.extractToken(page, "/dashboard", "https://example.com"),
      ).rejects.toThrow("Failed to extract CSRF token");
    });

    it("throws when baseUrl is missing and page is on about:blank", async () => {
      const blankPage = {
        ...makePage(),
        url: vi.fn().mockReturnValue("about:blank"),
      };
      // No baseUrl provided — should throw
      await expect(csrf.extractToken(blankPage, "/dashboard")).rejects.toThrow(
        "Base URL required",
      );
    });
  });
});
