const {
  fetchEndpointData,
  fetchAllEndpoints,
  ENDPOINTS,
  CONFIG,
} = require("../paldo-scraper");

describe("API Fetching Functions", () => {
  describe("fetchEndpointData", () => {
    it("should fetch data from endpoint successfully", async () => {
      const mockApiResponse = {
        total: 100,
        rows: [{ id: 1, amount: 50 }],
      };

      const mockPage = {
        evaluate: jest.fn().mockResolvedValue(mockApiResponse),
      };

      const endpoint = {
        url: "https://api.example.com/summary-transaction",
        name: "transactionSummary",
        description: "Transaction Summary",
      };

      const dateString = "2024-01-15";

      const result = await fetchEndpointData(mockPage, endpoint, dateString);

      expect(result).toEqual(mockApiResponse);
      expect(mockPage.evaluate).toHaveBeenCalledTimes(1);
    });

    it("should pass correct parameters to page.evaluate", async () => {
      const mockPage = {
        evaluate: jest.fn().mockResolvedValue({}),
      };

      const endpoint = {
        url: "https://api.example.com/test",
        name: "testSummary",
        description: "Test Summary",
      };

      const dateString = "2024-01-15";

      await fetchEndpointData(mockPage, endpoint, dateString);

      const evaluateArgs = mockPage.evaluate.mock.calls[0];
      const params = evaluateArgs[1];

      expect(params.apiUrl).toBe(endpoint.url);
      expect(params.dateString).toBe(dateString);
      expect(params.apiKey).toBeDefined();
    });

    it("should handle API errors correctly", async () => {
      const mockErrorResponse = {
        error: true,
        status: 403,
        statusText: "Forbidden",
        response: "Access denied",
      };

      const mockPage = {
        evaluate: jest.fn().mockResolvedValue(mockErrorResponse),
      };

      const endpoint = {
        url: "https://api.example.com/summary-transaction",
        name: "transactionSummary",
        description: "Transaction Summary",
      };

      const result = await fetchEndpointData(mockPage, endpoint, "2024-01-15");

      expect(result.error).toBe(true);
      expect(result.status).toBe(403);
    });

    it("should handle network errors", async () => {
      const mockPage = {
        evaluate: jest.fn().mockResolvedValue({
          error: true,
          message: "Network request failed",
        }),
      };

      const endpoint = {
        url: "https://api.example.com/summary-transaction",
        name: "transactionSummary",
        description: "Transaction Summary",
      };

      const result = await fetchEndpointData(mockPage, endpoint, "2024-01-15");

      expect(result.error).toBe(true);
      expect(result.message).toBe("Network request failed");
    });
  });

  describe("fetchAllEndpoints", () => {
    it("should fetch data from all endpoints", async () => {
      const mockResponses = {
        transaction: { rows: [{ id: 1 }] },
        bonus: { rows: [{ id: 2 }] },
        winlose: { rows: [{ id: 3 }] },
      };

      let callCount = 0;
      const mockPage = {
        evaluate: jest.fn().mockImplementation(() => {
          const responses = [
            mockResponses.transaction,
            mockResponses.bonus,
            mockResponses.winlose,
          ];
          return Promise.resolve(responses[callCount++]);
        }),
        waitForTimeout: jest.fn().mockResolvedValue(undefined),
      };

      const dateString = "2024-01-15";

      const result = await fetchAllEndpoints(mockPage, dateString);

      expect(mockPage.evaluate).toHaveBeenCalledTimes(3);
      expect(Object.keys(result)).toHaveLength(3);
      expect(result.transactionSummary).toBeDefined();
      expect(result.bonusSummary).toBeDefined();
      expect(result.winloseSummary).toBeDefined();
    });

    it("should handle partial failures", async () => {
      let callCount = 0;
      const mockPage = {
        evaluate: jest.fn().mockImplementation(() => {
          const responses = [
            { rows: [{ id: 1 }] }, // Success
            { error: true, status: 403 }, // Error
            { rows: [{ id: 3 }] }, // Success
          ];
          return Promise.resolve(responses[callCount++]);
        }),
        waitForTimeout: jest.fn().mockResolvedValue(undefined),
      };

      const result = await fetchAllEndpoints(mockPage, "2024-01-15");

      expect(result.transactionSummary.rows).toBeDefined();
      expect(result.bonusSummary.error).toBe(true);
      expect(result.winloseSummary.rows).toBeDefined();
    });

    it("should wait between requests", async () => {
      const mockPage = {
        evaluate: jest.fn().mockResolvedValue({ rows: [] }),
        waitForTimeout: jest.fn().mockResolvedValue(undefined),
      };

      await fetchAllEndpoints(mockPage, "2024-01-15");

      // Should wait after each endpoint (3 times)
      expect(mockPage.waitForTimeout).toHaveBeenCalledTimes(3);
      expect(mockPage.waitForTimeout).toHaveBeenCalledWith(
        CONFIG.TIMEOUTS.BETWEEN_REQUESTS
      );
    });

    it("should use correct endpoint names", async () => {
      const mockPage = {
        evaluate: jest.fn().mockResolvedValue({ rows: [] }),
        waitForTimeout: jest.fn().mockResolvedValue(undefined),
      };

      const result = await fetchAllEndpoints(mockPage, "2024-01-15");

      const expectedKeys = ENDPOINTS.map((e) => e.name);
      const resultKeys = Object.keys(result);

      expect(resultKeys).toEqual(expectedKeys);
    });
  });
});
