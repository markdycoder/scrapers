const {
  performLogin,
  navigateToReportsPage,
  CONFIG,
} = require("../paldo-scraper");

describe("Browser Actions", () => {
  describe("performLogin", () => {
    it("should navigate to login page", async () => {
      const mockPage = {
        goto: jest.fn().mockResolvedValue(undefined),
        waitForTimeout: jest.fn().mockResolvedValue(undefined),
        fill: jest.fn().mockResolvedValue(undefined),
        click: jest.fn().mockResolvedValue(undefined),
      };

      await performLogin(mockPage);

      expect(mockPage.goto).toHaveBeenCalledWith(CONFIG.LOGIN_URL);
    });

    it("should fill username and password fields", async () => {
      const mockPage = {
        goto: jest.fn().mockResolvedValue(undefined),
        waitForTimeout: jest.fn().mockResolvedValue(undefined),
        fill: jest.fn().mockResolvedValue(undefined),
        click: jest.fn().mockResolvedValue(undefined),
      };

      // Store original env values
      const originalUsername = process.env.USERNAME;
      const originalPassword = process.env.PASSWORD;

      // Set test values
      process.env.USERNAME = "testuser";
      process.env.PASSWORD = "testpass";

      await performLogin(mockPage);

      expect(mockPage.fill).toHaveBeenCalledWith(
        'input[name="username"]',
        "testuser"
      );
      expect(mockPage.fill).toHaveBeenCalledWith(
        'input[name="password"]',
        "testpass"
      );

      // Restore original values
      process.env.USERNAME = originalUsername;
      process.env.PASSWORD = originalPassword;
    });

    it("should click login button", async () => {
      const mockPage = {
        goto: jest.fn().mockResolvedValue(undefined),
        waitForTimeout: jest.fn().mockResolvedValue(undefined),
        fill: jest.fn().mockResolvedValue(undefined),
        click: jest.fn().mockResolvedValue(undefined),
      };

      await performLogin(mockPage);

      expect(mockPage.click).toHaveBeenCalledWith('button[type="submit"]');
    });

    it("should wait for page load and login completion", async () => {
      const mockPage = {
        goto: jest.fn().mockResolvedValue(undefined),
        waitForTimeout: jest.fn().mockResolvedValue(undefined),
        fill: jest.fn().mockResolvedValue(undefined),
        click: jest.fn().mockResolvedValue(undefined),
      };

      await performLogin(mockPage);

      expect(mockPage.waitForTimeout).toHaveBeenCalledWith(
        CONFIG.TIMEOUTS.PAGE_LOAD
      );
      expect(mockPage.waitForTimeout).toHaveBeenCalledWith(
        CONFIG.TIMEOUTS.LOGIN
      );
      expect(mockPage.waitForTimeout).toHaveBeenCalledTimes(2);
    });

    it("should handle login errors", async () => {
      const mockPage = {
        goto: jest.fn().mockRejectedValue(new Error("Navigation failed")),
        waitForTimeout: jest.fn().mockResolvedValue(undefined),
        fill: jest.fn().mockResolvedValue(undefined),
        click: jest.fn().mockResolvedValue(undefined),
      };

      await expect(performLogin(mockPage)).rejects.toThrow("Navigation failed");
    });
  });

  describe("navigateToReportsPage", () => {
    it("should set viewport size", async () => {
      const mockPage = {
        setViewportSize: jest.fn().mockResolvedValue(undefined),
        goto: jest.fn().mockResolvedValue(undefined),
        waitForTimeout: jest.fn().mockResolvedValue(undefined),
      };

      await navigateToReportsPage(mockPage);

      expect(mockPage.setViewportSize).toHaveBeenCalledWith(CONFIG.VIEWPORT);
    });

    it("should navigate to reports URL", async () => {
      const mockPage = {
        setViewportSize: jest.fn().mockResolvedValue(undefined),
        goto: jest.fn().mockResolvedValue(undefined),
        waitForTimeout: jest.fn().mockResolvedValue(undefined),
      };

      await navigateToReportsPage(mockPage);

      expect(mockPage.goto).toHaveBeenCalledWith(CONFIG.REPORTS_URL);
    });

    it("should wait for reports page to load", async () => {
      const mockPage = {
        setViewportSize: jest.fn().mockResolvedValue(undefined),
        goto: jest.fn().mockResolvedValue(undefined),
        waitForTimeout: jest.fn().mockResolvedValue(undefined),
      };

      await navigateToReportsPage(mockPage);

      expect(mockPage.waitForTimeout).toHaveBeenCalledWith(
        CONFIG.TIMEOUTS.REPORTS
      );
    });

    it("should call methods in correct order", async () => {
      const callOrder = [];

      const mockPage = {
        setViewportSize: jest.fn().mockImplementation(() => {
          callOrder.push("setViewportSize");
          return Promise.resolve();
        }),
        goto: jest.fn().mockImplementation(() => {
          callOrder.push("goto");
          return Promise.resolve();
        }),
        waitForTimeout: jest.fn().mockImplementation(() => {
          callOrder.push("waitForTimeout");
          return Promise.resolve();
        }),
      };

      await navigateToReportsPage(mockPage);

      expect(callOrder).toEqual(["setViewportSize", "goto", "waitForTimeout"]);
    });

    it("should handle navigation errors", async () => {
      const mockPage = {
        setViewportSize: jest.fn().mockResolvedValue(undefined),
        goto: jest.fn().mockRejectedValue(new Error("Navigation timeout")),
        waitForTimeout: jest.fn().mockResolvedValue(undefined),
      };

      await expect(navigateToReportsPage(mockPage)).rejects.toThrow(
        "Navigation timeout"
      );
    });

    it("should use correct viewport dimensions", async () => {
      const mockPage = {
        setViewportSize: jest.fn().mockResolvedValue(undefined),
        goto: jest.fn().mockResolvedValue(undefined),
        waitForTimeout: jest.fn().mockResolvedValue(undefined),
      };

      await navigateToReportsPage(mockPage);

      const viewportArg = mockPage.setViewportSize.mock.calls[0][0];

      expect(viewportArg.width).toBe(1280);
      expect(viewportArg.height).toBe(670);
    });
  });
});
