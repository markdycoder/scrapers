# Credit Statement Scraper - Data Structure Update

## 🔄 Updates Based on Real API Response

The credit statement scraper has been updated to match the actual API response structure.

## 📊 Actual API Response Structure

```json
{
  "total": 3,
  "rows": [
    {
      "date": "2025/10/09 17:46:11",
      "type": "",
      "agent": "",
      "account": "<a href=\"#\" onclick=\"parent.addPanel('Member > HHHtest', 'https://pd888.nigaxo.com/member/detail/45', '#menu-member')\">HHHtest</a>",
      "credit": "100.00000",
      "debit": "",
      "balance": 1190,
      "remark": "Approved Withdrawal #2690",
      "ledger_type": "Withdrawal[PAYMAYA - 4]",
      "bank_account": "GOLDPAYG",
      "operatedby": "",
      "is_rollback": "<span class=\"l-btn-left l-btn-icon-left\"><span class=\"l-btn-text\"></span><span class=\"l-btn-icon icon-cancel\">&nbsp;</span></span>"
    }
  ],
  "footer": [
    {
      "date": "Sub-Total",
      "credit": 100,
      "debit": -200
    }
  ]
}
```

## 🗄️ Updated Database Schema

### Table: `credit_statements`

| Column               | Type          | Description                         |
| -------------------- | ------------- | ----------------------------------- |
| id                   | SERIAL        | Primary key                         |
| scrape_run_id        | VARCHAR(50)   | FK to scrape_runs.run_id            |
| scrape_date          | DATE          | Date of scrape                      |
| **transaction_date** | TIMESTAMP     | Parsed from "date" field            |
| **transaction_type** | VARCHAR(100)  | From "type" field (often empty)     |
| **agent**            | VARCHAR(100)  | Agent name (often empty)            |
| **member_username**  | VARCHAR(100)  | Extracted from account HTML         |
| **member_id**        | INTEGER       | Extracted from account HTML         |
| **member_url**       | TEXT          | Extracted from account HTML         |
| **account_html**     | TEXT          | Raw HTML from account field         |
| **credit**           | DECIMAL(15,5) | Credit amount (5 decimal precision) |
| **debit**            | DECIMAL(15,5) | Debit amount (5 decimal precision)  |
| **balance**          | DECIMAL(15,5) | Balance after transaction           |
| **remark**           | TEXT          | Transaction remark                  |
| **ledger_type**      | VARCHAR(200)  | Type like "Withdrawal[PAYMAYA - 4]" |
| **bank_account**     | VARCHAR(100)  | Bank account or payment method      |
| **operated_by**      | VARCHAR(100)  | User who operated transaction       |
| **is_rollback**      | BOOLEAN       | Can transaction be rolled back?     |
| **is_rollback_html** | TEXT          | Raw HTML from is_rollback field     |
| created_at           | TIMESTAMP     | Record creation time                |
| updated_at           | TIMESTAMP     | Record update time                  |

### Key Changes from Original Design

1. ✅ **Removed** `transaction_id` - Not present in API
2. ✅ **Renamed** `created_at_scraped` → `transaction_date`
3. ✅ **Added** member fields (username, member_id, member_url, account_html)
4. ✅ **Added** ledger_type field
5. ✅ **Added** bank_account field
6. ✅ **Added** operated_by field
7. ✅ **Added** is_rollback (boolean) and is_rollback_html fields
8. ✅ **Changed** decimal precision to DECIMAL(15,5) to match API

## 🔧 Code Updates Made

### 1. Migration File (`migrations/009_create_credit_statements.sql`)

- Updated schema to match actual API response
- Added proper indexes for new fields
- Added comprehensive column comments

### 2. Database Operations (`src/utils/db-operations.js`)

- Updated `insertCreditStatements()` to parse all new fields
- Extracts member info from HTML account field using `parseMemberLink()`
- Parses transaction date with `parseDateTime()`
- Detects is_rollback by checking for "icon-cancel" in HTML
- Uses proper field names from API response

### 3. HTML Parser (`src/utils/html-parser.js`)

- Enhanced `parseMemberLink()` to handle onclick format:
  - Pattern: `onclick="parent.addPanel('...', 'URL', '...')"`
  - Extracts member ID from `/member/detail/45` format
  - Falls back to original `?mid=10` format
- Enhanced `parseDateTime()` to handle "/" date format:
  - Converts "2025/10/09 17:46:11" to ISO format
  - Normalizes slashes to hyphens for parsing

### 4. Credit Statement Scraper (`src/scrapers/credit-statement-scraper.js`)

- Fixed database save to correctly access `rows` from response
- Handles both wrapper formats for flexibility:
  - Direct: `creditStatementData.rows`
  - Nested: `creditStatementData.creditStatementData.rows`

## 📋 Field Mapping

| API Field    | Database Column                                      | Processing                                         |
| ------------ | ---------------------------------------------------- | -------------------------------------------------- |
| date         | transaction_date                                     | `parseDateTime()` - converts "2025/10/09 17:46:11" |
| type         | transaction_type                                     | Direct (often empty string)                        |
| agent        | agent                                                | Direct (often empty string)                        |
| account      | member_username, member_id, member_url, account_html | `parseMemberLink()` extracts from HTML             |
| credit       | credit                                               | `parseDecimal()` - handles "100.00000" format      |
| debit        | debit                                                | `parseDecimal()` - handles negative values         |
| balance      | balance                                              | `parseDecimal()`                                   |
| remark       | remark                                               | Direct (e.g., "Approved Withdrawal #2690")         |
| ledger_type  | ledger_type                                          | Direct (e.g., "Withdrawal[PAYMAYA - 4]")           |
| bank_account | bank_account                                         | Direct                                             |
| operatedby   | operated_by                                          | Direct (often empty)                               |
| is_rollback  | is_rollback, is_rollback_html                        | Boolean extracted + raw HTML                       |

## 🔍 HTML Parsing Examples

### Account Field Parsing

```javascript
Input:
'<a href="#" onclick="parent.addPanel(\'Member > HHHtest\', \'https://pd888.nigaxo.com/member/detail/45\', \'#menu-member\')">HHHtest</a>'

Output:
{
  username: "HHHtest",
  memberId: 45,
  url: "https://pd888.nigaxo.com/member/detail/45"
}
```

### Date Field Parsing

```javascript
Input: "2025/10/09 17:46:11"
Output: "2025-10-09T09:46:11.000Z" (ISO format)
```

### Is Rollback Parsing

```javascript
Input: '<span class="l-btn-left l-btn-icon-left"><span class="l-btn-text"></span><span class="l-btn-icon icon-cancel">&nbsp;</span></span>'
Output: true (contains "icon-cancel")

Input: '<span>...</span>' (without icon-cancel)
Output: false
```

## 🚀 Testing the Updated Scraper

### 1. Run Database Migration

```bash
# Drop and recreate the table with new structure
node run-migrations.js
```

### 2. Test the Scraper

```bash
npm run scrape:credit-statement
```

### 3. Expected Console Output

```
📊 Fetching credit statement data from API endpoint...
   → Credit Statement Report
     URL: https://pd888.nigaxo.com/system/website/statement/data/0
     🔑 CSRF token extracted: xQwzAWW1ZhxWpo2Gd...
     ✅ Success: 3 records

💾 Saving data to database...
   ✅ Saved 3 credit statement records
```

### 4. Verify Database Records

```sql
SELECT
  transaction_date,
  member_username,
  member_id,
  credit,
  debit,
  balance,
  remark,
  ledger_type,
  bank_account,
  is_rollback
FROM credit_statements
WHERE scrape_date = '2025-10-11'
ORDER BY transaction_date DESC;
```

Expected results:

```
transaction_date    | member_username | member_id | credit  | debit   | balance | remark                    | ledger_type              | bank_account | is_rollback
--------------------|-----------------|-----------|---------|---------|---------|---------------------------|--------------------------|--------------|------------
2025-10-09 17:46:11 | HHHtest        | 45        | 100.00  | NULL    | 1190.00 | Approved Withdrawal #2690 | Withdrawal[PAYMAYA - 4]  | GOLDPAYG     | true
2025-10-09 17:28:10 | HHHtest        | 45        | NULL    | -100.00 | 1090.00 | Approved Deposit #2688    | Deposit[GOLDPAY - PAYM]  | NULL         | true
2025-10-09 15:51:11 | HHHtest        | 45        | NULL    | -100.00 | 1190.00 | Approved Deposit #2678    | Deposit[GOLDPAY - PAYM]  | NULL         | true
```

## 📊 Query Examples

### Get all transactions for a specific member

```sql
SELECT
  transaction_date,
  credit,
  debit,
  balance,
  remark,
  ledger_type
FROM credit_statements
WHERE member_username = 'HHHtest'
  AND scrape_date = '2025-10-11'
ORDER BY transaction_date DESC;
```

### Get total credits and debits by ledger type

```sql
SELECT
  ledger_type,
  COUNT(*) as transaction_count,
  SUM(credit) as total_credit,
  SUM(debit) as total_debit
FROM credit_statements
WHERE scrape_date = '2025-10-11'
GROUP BY ledger_type
ORDER BY transaction_count DESC;
```

### Get all transactions that can be rolled back

```sql
SELECT
  transaction_date,
  member_username,
  credit,
  debit,
  remark
FROM credit_statements
WHERE is_rollback = true
  AND scrape_date = '2025-10-11'
ORDER BY transaction_date DESC;
```

## ✅ Summary of Changes

### Files Modified

1. ✅ `migrations/009_create_credit_statements.sql` - Complete schema redesign
2. ✅ `src/utils/db-operations.js` - Updated insert function with all fields
3. ✅ `src/utils/html-parser.js` - Enhanced parsing for onclick URLs and date formats
4. ✅ `src/scrapers/credit-statement-scraper.js` - Fixed data access path

### Key Improvements

- ✅ Matches actual API response structure exactly
- ✅ Properly parses member information from HTML onclick links
- ✅ Handles 5-decimal precision amounts
- ✅ Extracts ledger type and bank account information
- ✅ Detects rollback capability from HTML
- ✅ Comprehensive indexing for common queries

### Ready for Production

The scraper is now fully aligned with the actual API response and ready for:

- ✅ Individual runs: `npm run scrape:credit-statement`
- ✅ Batch runs: `npm run scrape:all`
- ✅ Scheduled runs: `node scheduler.js`

## 🐛 Known Data Patterns

Based on the sample data:

- **type** field is often empty string
- **agent** field is often empty string
- **operatedby** field is often empty string
- **credit** is populated for withdrawals (money going out)
- **debit** is populated (negative) for deposits (money coming in)
- **balance** can be string or number (parser handles both)
- **is_rollback** always has HTML with icon-cancel present

All these patterns are properly handled by the updated code.
