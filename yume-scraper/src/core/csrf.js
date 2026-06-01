/**
 * CSRF token extraction utility with caching
 * Follows Single Responsibility Principle - only handles CSRF token extraction
 */
class CsrfExtractor {
  constructor(logger) {
    this.logger = logger;
    this.tokenCache = new Map(); // path -> {token, timestamp}
    this.cacheTimeout = 10 * 60 * 1000; // 10 minutes
  }

  /**
   * Extract CSRF token from the authenticated page with caching
   * Uses multiple strategies to find the token
   */
  async extractToken(
    page,
    targetPagePath = "/agent/winloss-new",
    baseUrl = null
  ) {
    // Check cache first
    const cachedToken = this.getCachedToken(targetPagePath);
    if (cachedToken) {
      await this.logger.log(`🔍 Using cached CSRF token for ${targetPagePath}`);
      return cachedToken;
    }

    await this.logger.log("🔍 Extracting CSRF token...");

    // Navigate to target page to get token
    // If baseUrl not provided, try to get from current page URL (fallback to config if needed)
    if (!baseUrl) {
      const currentUrl = page.url();
      if (currentUrl && !currentUrl.includes("about:blank")) {
        baseUrl = currentUrl.split("/").slice(0, 3).join("/");
      } else {
        // If page is still at about:blank, we need the base URL passed in
        throw new Error("Base URL required when page hasn't navigated yet");
      }
    }

    const targetUrl = baseUrl + targetPagePath;

    await page.goto(targetUrl, {
      waitUntil: "networkidle",
    });

    // Wait for page to load fully
    await page.waitForTimeout(2000);

    // Try to extract token from various sources
    const token = await page.evaluate(() => {
      // Method 1: Check meta tag (most common in Laravel)
      const metaToken = document
        .querySelector('meta[name="csrf-token"]')
        ?.getAttribute("content");
      if (metaToken) {
        console.log("Found token in meta tag");
        return metaToken;
      }

      // Method 2: Check hidden input fields
      const inputToken = document.querySelector('input[name="_token"]')?.value;
      if (inputToken) {
        console.log("Found token in hidden input");
        return inputToken;
      }

      // Method 3: Check window/global variables
      if (typeof _token !== "undefined") return _token;
      if (typeof window._token !== "undefined") return window._token;
      if (typeof window.csrfToken !== "undefined") return window.csrfToken;
      if (typeof Laravel !== "undefined" && Laravel.csrfToken)
        return Laravel.csrfToken;

      // Method 4: Search for any form with _token
      const allForms = document.querySelectorAll('form input[name="_token"]');
      for (const input of allForms) {
        if (input.value) return input.value;
      }

      return null;
    });

    if (token) {
      await this.logger.log(`✓ Token extracted: ${token.substring(0, 20)}...`);
      // Cache the token
      this.cacheToken(targetPagePath, token);
      return token;
    }

    // Try to find any token-like strings in the page source
    const debugInfo = await page.evaluate(() => {
      const html = document.documentElement.outerHTML;
      const csrfMatch = html.match(
        /csrf[-_]?token['":\s]+['"]?([a-zA-Z0-9]{20,})/i
      );
      const tokenMatch = html.match(/_token['":\s]+['"]?([a-zA-Z0-9]{20,})/i);

      return {
        title: document.title,
        url: window.location.href,
        csrfMatch: csrfMatch ? csrfMatch[1] : null,
        tokenMatch: tokenMatch ? tokenMatch[1] : null,
      };
    });

    await this.logger.log(`Page: ${debugInfo.title} at ${debugInfo.url}`);
    if (debugInfo.csrfMatch)
      await this.logger.log(
        `✓ Found csrf pattern: ${debugInfo.csrfMatch.substring(0, 20)}...`
      );
    if (debugInfo.tokenMatch)
      await this.logger.log(
        `✓ Found _token pattern: ${debugInfo.tokenMatch.substring(0, 20)}...`
      );

    // Return any found token from pattern matching
    if (debugInfo.csrfMatch) {
      this.cacheToken(targetPagePath, debugInfo.csrfMatch);
      return debugInfo.csrfMatch;
    }
    if (debugInfo.tokenMatch) {
      this.cacheToken(targetPagePath, debugInfo.tokenMatch);
      return debugInfo.tokenMatch;
    }

    throw new Error("Failed to extract CSRF token from page");
  }

  /**
   * Cache CSRF token with timestamp
   */
  cacheToken(path, token) {
    this.tokenCache.set(path, {
      token,
      timestamp: Date.now(),
    });
  }

  /**
   * Get cached token if still valid
   */
  getCachedToken(path) {
    const cached = this.tokenCache.get(path);
    if (!cached) return null;

    const age = Date.now() - cached.timestamp;
    if (age > this.cacheTimeout) {
      this.tokenCache.delete(path);
      return null;
    }

    return cached.token;
  }

  /**
   * Invalidate cached token for a path
   */
  invalidateToken(path) {
    this.tokenCache.delete(path);
  }

  /**
   * Clear all cached tokens
   */
  clearCache() {
    this.tokenCache.clear();
  }
}

export default CsrfExtractor;
