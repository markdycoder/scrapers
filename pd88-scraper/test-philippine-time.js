/**
 * Test Philippine timezone conversion
 */

const {
  generateTimestamp,
  getTodayDate,
  getMinuteInterval,
} = require("./src/utils/file");

console.log("🧪 Testing Philippine Time Conversion\n");

console.log("Current UTC time:", new Date().toISOString());
console.log(
  "Current Philippine time:",
  new Date().toLocaleString("en-US", { timeZone: "Asia/Manila" })
);
console.log("");

console.log("📅 getTodayDate():", getTodayDate());
console.log("⏰ generateTimestamp():", generateTimestamp());
console.log("🔢 getMinuteInterval():", getMinuteInterval());
console.log("");

// Test with a specific UTC time
const testDate = new Date("2025-11-03T05:48:01.404Z"); // UTC time
console.log("Test with UTC time: 2025-11-03T05:48:01.404Z");
console.log(
  "Converts to Philippine:",
  testDate.toLocaleString("en-US", { timeZone: "Asia/Manila" })
);
console.log("Expected: 2025-11-03 13:48:01 (UTC+8)");
console.log("");

// Calculate expected interval for 13:48
const expectedInterval = 13 * 60 + 48; // 828
console.log(
  "Expected interval for 13:48:",
  expectedInterval,
  "(should be 828)"
);
console.log("Actual interval:", getMinuteInterval(testDate));
console.log("");

console.log("✅ All times should now show Philippine local time (UTC+8)");
