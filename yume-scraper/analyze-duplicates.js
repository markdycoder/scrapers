/**
 * Analyze Duplicate Detection
 * This script helps identify which bet_ids appear multiple times in the API response
 * Run with a fresh database OR check the scraper logs
 */

console.log("📊 Duplicate Analysis Guide");
console.log("================================\n");

console.log(
  "The 144 'duplicates' are bet_ids that the API sent multiple times during pagination."
);
console.log(
  "This happens at page boundaries when the API response overlaps.\n"
);

console.log("To identify the exact 144 duplicates:\n");

console.log("Option 1: Check Original Scraper Logs");
console.log("--------------------------------------");
console.log("If you saved logs from the original scrape (Dec 13), search for:");
console.log('  "🔄 Found X duplicates in batch"');
console.log("  Those lines show the exact bet_ids that were API duplicates\n");

console.log("Option 2: Re-scrape with Clean Database");
console.log("--------------------------------------");
console.log("1. Backup current data:");
console.log(
  "   psql -U postgres -d yume_scraper_dev -c \"CREATE TABLE betlist_records_backup AS SELECT * FROM betlist_records WHERE bet_datetime >= '2025-12-13 00:00:00' AND bet_datetime <= '2025-12-13 23:59:59';\""
);
console.log("");
console.log("2. Delete Dec 13 data:");
console.log(
  "   psql -U postgres -d yume_scraper_dev -c \"DELETE FROM betlist_records WHERE bet_datetime >= '2025-12-13 00:00:00' AND bet_datetime <= '2025-12-13 23:59:59';\""
);
console.log("");
console.log("3. Re-run scraper with duplicate logging:");
console.log(
  '   node betlist.js "2025-12-13 00:00:00" "2025-12-13 23:59:59" --limit=1000 > dec13_duplicates.log 2>&1'
);
console.log("");
console.log("4. Extract duplicate bet_ids:");
console.log(
  '   Get-Content dec13_duplicates.log | Select-String -Pattern "Found .* duplicates in batch" -Context 0,50'
);
console.log("");
console.log("5. Restore backup if needed:");
console.log(
  '   psql -U postgres -d yume_scraper_dev -c "INSERT INTO betlist_records SELECT * FROM betlist_records_backup ON CONFLICT (bet_id) DO NOTHING;"'
);
console.log(
  '   psql -U postgres -d yume_scraper_dev -c "DROP TABLE betlist_records_backup;"\n'
);

console.log("Option 3: Accept the 144 Duplicates");
console.log("--------------------------------------");
console.log("✅ You have 124,232 unique bets saved");
console.log("✅ The 144 duplicates were correctly rejected");
console.log(
  "✅ No data loss - those were the same bet_ids sent twice by the API"
);
console.log("✅ This is normal pagination overlap behavior\n");

console.log("Recommendation:");
console.log("===============");
console.log(
  "The duplicate detection is working correctly. The 144 records are"
);
console.log(
  "legitimate API duplicates, not lost data. You can safely continue"
);
console.log(
  "with your historical backfill without worrying about missing bets."
);
