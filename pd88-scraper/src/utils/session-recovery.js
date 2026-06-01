/**
 * Session Recovery Utility
 * Detects when scraper fails due to session issues and clears cookies to force re-authentication
 */

const { clearSession } = require("./session-manager");

/**
 * Check if error message indicates session expiry
 * @param {string} errorMessage - Error message to check
 * @returns {boolean} True if error suggests session expiry
 */
function isSessionError(errorMessage) {
  const sessionErrorPatterns = [
    "button not found",
    "redirected to login",
    "login form detected",
    "not logged in",
    "authentication failed",
    "session expired",
    "unauthorized",
    "forbidden",
  ];

  const lowerMessage = errorMessage.toLowerCase();
  return sessionErrorPatterns.some((pattern) => lowerMessage.includes(pattern));
}

/**
 * Handle session expiry by clearing saved session
 * @param {string} errorMessage - Error message that triggered this
 * @returns {boolean} True if session was cleared
 */
function handleSessionExpiry(errorMessage) {
  if (isSessionError(errorMessage)) {
    console.log("🔄 Session expiry detected, clearing saved session...");
    const cleared = clearSession();
    if (cleared) {
      console.log("✅ Session cleared. Next run will perform fresh login.");
      return true;
    }
  }
  return false;
}

module.exports = {
  isSessionError,
  handleSessionExpiry,
};
