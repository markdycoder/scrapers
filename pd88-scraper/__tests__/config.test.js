const { CONFIG, ENDPOINTS } = require("../paldo-scraper");

describe("Configuration", () => {
  describe("CONFIG object", () => {
    it("should have all required URLs", () => {
      expect(CONFIG.LOGIN_URL).toBeDefined();
      expect(CONFIG.REPORTS_URL).toBeDefined();
      expect(CONFIG.API_BASE_URL).toBeDefined();
    });

    it("should have API_KEY configured", () => {
      expect(CONFIG.API_KEY).toBeDefined();
    });

    it("should have VIEWPORT configuration", () => {
      expect(CONFIG.VIEWPORT).toBeDefined();
      expect(CONFIG.VIEWPORT.width).toBe(1280);
      expect(CONFIG.VIEWPORT.height).toBe(670);
    });

    it("should have PDF_FORMAT configuration", () => {
      expect(CONFIG.PDF_FORMAT).toBe("A3");
    });

    it("should have all timeout values", () => {
      expect(CONFIG.TIMEOUTS).toBeDefined();
      expect(CONFIG.TIMEOUTS.PAGE_LOAD).toBe(2000);
      expect(CONFIG.TIMEOUTS.LOGIN).toBe(5000);
      expect(CONFIG.TIMEOUTS.REPORTS).toBe(5000);
      expect(CONFIG.TIMEOUTS.BETWEEN_REQUESTS).toBe(1000);
    });
  });

  describe("ENDPOINTS array", () => {
    it("should have exactly 3 endpoints", () => {
      expect(ENDPOINTS).toHaveLength(3);
    });

    it("should have transaction summary endpoint", () => {
      const endpoint = ENDPOINTS.find((e) => e.name === "transactionSummary");

      expect(endpoint).toBeDefined();
      expect(endpoint.url).toContain("summary-transaction");
      expect(endpoint.description).toBe("Transaction Summary");
    });

    it("should have bonus summary endpoint", () => {
      const endpoint = ENDPOINTS.find((e) => e.name === "bonusSummary");

      expect(endpoint).toBeDefined();
      expect(endpoint.url).toContain("summary-bonus");
      expect(endpoint.description).toBe("Bonus Summary");
    });

    it("should have winlose summary endpoint", () => {
      const endpoint = ENDPOINTS.find((e) => e.name === "winloseSummary");

      expect(endpoint).toBeDefined();
      expect(endpoint.url).toContain("summary-winlose");
      expect(endpoint.description).toBe("Win/Loss Summary");
    });

    it("should have required properties for each endpoint", () => {
      ENDPOINTS.forEach((endpoint) => {
        expect(endpoint).toHaveProperty("url");
        expect(endpoint).toHaveProperty("name");
        expect(endpoint).toHaveProperty("description");

        expect(typeof endpoint.url).toBe("string");
        expect(typeof endpoint.name).toBe("string");
        expect(typeof endpoint.description).toBe("string");
      });
    });

    it("should have unique endpoint names", () => {
      const names = ENDPOINTS.map((e) => e.name);
      const uniqueNames = new Set(names);

      expect(uniqueNames.size).toBe(names.length);
    });

    it("should have unique endpoint URLs", () => {
      const urls = ENDPOINTS.map((e) => e.url);
      const uniqueUrls = new Set(urls);

      expect(uniqueUrls.size).toBe(urls.length);
    });
  });
});
