/**
 * Authentication utility
 * Follows Single Responsibility Principle - only handles authentication
 */
class Authenticator {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
  }

  /**
   * Perform login to the application
   */
  async login(page) {
    await this.logger.log("🔗 Navigating to login page...");
    await page.goto(this.config.loginUrl, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });

    await this.logger.log("⏳ Waiting for login page to fully load...");
    try {
      await page.waitForLoadState("networkidle", { timeout: 20000 });
    } catch (error) {
      await this.logger.info(
        "Network activity still ongoing, proceeding anyway"
      );
    }

    // Take screenshot for debugging
    await page.screenshot({
      path: "before_login.png",
      fullPage: true,
    });
    await this.logger.log("📸 Screenshot saved: before_login.png");

    // Check page state
    const pageTitle = await page.title();
    const pageUrl = page.url();
    await this.logger.log(`Page title: "${pageTitle}"`);
    await this.logger.log(`Page URL: ${pageUrl}`);

    // Check if already logged in (redirected to dashboard)
    if (pageUrl.includes("/dashboard")) {
      await this.logger.log("✓ Already logged in, skipping login form");
      return;
    }

    // Wait for form elements with longer timeout
    await this.logger.log("⏳ Waiting for login form elements...");
    await page.waitForSelector('input[name="username"]', { timeout: 30000 });
    await page.waitForSelector('input[name="password"]', { timeout: 30000 });
    await this.logger.log("✓ Login form elements found");

    await this.logger.log("🔐 Filling and submitting login...");

    // Fill form fields
    await page.fill('input[name="username"]', this.config.username);
    await page.fill('input[name="password"]', this.config.password);

    // Verify values were set correctly
    const usernameValue = await page.inputValue('input[name="username"]');
    await this.logger.log(
      `Username filled: ${usernameValue.length} characters`
    );

    // Click submit button with navigation wait
    await this.logger.log("👆 Clicking login button...");
    try {
      await Promise.all([
        page.waitForNavigation({
          waitUntil: "domcontentloaded",
          timeout: 60000,
        }),
        page.click('button[type="submit"]'),
      ]);
    } catch (error) {
      await this.logger.warn("Navigation timeout, checking current state...");
      await this.logger.warn(`Error: ${error.message}`);
    }

    // Brief wait for page to stabilize
    await page.waitForTimeout(1000);

    // Take screenshot after login
    await page.screenshot({
      path: "after_login.png",
      fullPage: true,
    });
    await this.logger.log("📸 Screenshot saved: after_login.png");

    // Verify we're not still on login page
    const finalUrl = page.url();
    await this.logger.log(`Current URL: ${finalUrl}`);

    if (finalUrl.includes("/login")) {
      // Check for error messages on the page
      const pageContent = await page.evaluate(() => {
        const body = document.body.innerText;

        if (body.includes("page expired") || body.includes("Page Expired")) {
          return "Page Expired (CSRF token issue - try reloading)";
        }
        if (
          body.includes("The username must be") ||
          body.includes("validation")
        ) {
          return body.substring(0, 200);
        }
        if (
          body.includes("credentials do not match") ||
          body.includes("invalid")
        ) {
          return "Invalid credentials";
        }

        const alertEl = document.querySelector(
          ".alert-danger, .alert-error, .error-message, .invalid-feedback, .text-danger"
        );
        if (alertEl) return alertEl.textContent.trim();

        return `Page still shows login form. Page text preview: ${body.substring(
          0,
          300
        )}`;
      });
      throw new Error(`Login failed: ${pageContent}`);
    }

    await this.logger.success(
      `Logged in successfully! Current URL: ${finalUrl}`
    );
    return true;
  }
}

export default Authenticator;
