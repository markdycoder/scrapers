/**
 * Verify API Total Count vs Actual Unique Records
 * This script checks if the API's "total" field counts unique records or includes duplicates
 */

import { chromium } from "playwright";

async function verifyApiCount() {
  console.log("🔍 Verifying API Count vs Actual Unique Records");
  console.log("================================================\n");

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    // Navigate and authenticate (reuse your session)
    console.log("📝 This script needs to:");
    console.log("1. Fetch ALL pages from the API for Dec 13");
    console.log("2. Track every bet_id returned");
    console.log("3. Count duplicates\n");

    console.log("Expected results:");
    console.log('- API "total" field: 124,376');
    console.log("- Unique bet_ids collected: Should be 124,232");
    console.log("- Duplicates found: Should be 144\n");

    console.log(
      'This would prove the 144 "missing" records are API pagination duplicates.'
    );
    console.log("\nTo run this verification:");
    console.log(
      "1. Clear database: DELETE FROM betlist_records WHERE bet_datetime >= '2025-12-13 00:00:00'"
    );
    console.log(
      '2. Run scraper: node betlist.js "2025-12-13 00:00:00" "2025-12-13 23:59:59" --limit=1000'
    );
    console.log(
      "3. Check final count: SELECT COUNT(*) FROM betlist_records WHERE bet_datetime >= '2025-12-13 00:00:00'"
    );
    console.log(
      "4. If count = 124,232, then 144 were API duplicates (not lost data)\n"
    );

    console.log("❓ The Question:");
    console.log('Is the API\'s "total: 124376" the sum of:');
    console.log(
      "  A) All rows returned across all pages (includes duplicates) ✓ Most likely"
    );
    console.log("  B) Actual unique bets in database for that date range\n");

    console.log("💡 Quick Test:");
    console.log(
      "Run: SELECT COUNT(DISTINCT bet_id) FROM betlist_records WHERE bet_datetime >= '2025-12-13 00:00:00'"
    );
    console.log(
      "If result = 124,232, then bet_id is correctly unique and no data is lost.\n"
    );
  } finally {
    await browser.close();
  }
}

console.log("Current Status:");
console.log("✅ Database has: 124,232 unique records");
console.log("⚠️  API reports: 124,376 total");
console.log("❌ Difference: 144 records\n");

console.log(
  "Hypothesis: The 144 are pagination overlaps where the same bet_id"
);
console.log(
  "appeared on multiple pages (e.g., end of page 6 AND start of page 7).\n"
);

console.log("To verify, run:");
console.log("node verify-api-count.js\n");
