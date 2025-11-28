const fs = require("fs");
const path = require("path");

const DEFAULT_COOKIE_PATH = path.resolve(
  process.cwd(),
  ".sessions",
  "cookies.json"
);

function loadCookieFile(customPath) {
  const filePath = customPath || DEFAULT_COOKIE_PATH;

  if (!fs.existsSync(filePath)) {
    return [];
  }

  try {
    const fileContents = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(fileContents);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.warn(
      `⚠️  Failed to parse cookies file at ${filePath}: ${error.message}`
    );
    return [];
  }
}

function getPlaywrightCookies() {
  const overridePath = process.env.PLAYWRIGHT_COOKIES_PATH;
  return loadCookieFile(overridePath);
}

module.exports = {
  getPlaywrightCookies,
  DEFAULT_COOKIE_PATH,
};
