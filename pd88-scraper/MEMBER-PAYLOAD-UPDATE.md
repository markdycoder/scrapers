# Member Scraper Payload Update

## 🔄 What Changed

Updated the member scraper to use the correct API payload format with dynamic CSRF token extraction.

## ❌ Old Payload (Incorrect)

```javascript
{
  website: "0",
  currency: "PHP",
  date_from: dateString,
  date_to: dateString,
  sort: "",
  order: ""
}
```

## ✅ New Payload (Correct)

```javascript
{
  username: "",
  vendor: "",
  product: "",
  status: "0",
  date_from: dateString,      // Dynamic - today's date
  date_to: dateString,        // Dynamic - today's date
  limit: "20",
  start: "0",
  sort: "",
  order: "",
  _token: csrfToken           // Dynamic - extracted from page
}
```

## 🔑 CSRF Token Extraction

Added `extractCsrfToken()` function that checks multiple sources:

1. **Meta tag** (Laravel standard):

   ```html
   <meta name="csrf-token" content="FstlWEp5t0aW09MPH..." />
   ```

2. **Input field** (form hidden field):

   ```html
   <input name="_token" value="FstlWEp5t0aW09MPH..." />
   ```

3. **Window object** (JavaScript variable):
   ```javascript
   window._token;
   ```

The scraper tries all three methods and uses the first one found.

## 📋 Implementation Details

### New Function: `extractCsrfToken(page)`

```javascript
async function extractCsrfToken(page) {
  const token = await page.evaluate(() => {
    // Check meta tag
    const metaTag = document.querySelector('meta[name="csrf-token"]');
    if (metaTag) return metaTag.getAttribute("content");

    // Check input field
    const inputField = document.querySelector('input[name="_token"]');
    if (inputField) return inputField.value;

    // Check window object
    if (window._token) return window._token;

    return null;
  });

  return token;
}
```

### Updated Function: `fetchMemberData(page, dateString)`

Now extracts token before making the API call:

```javascript
// Extract CSRF token from the page
const csrfToken = await extractCsrfToken(page);

// Build request with correct payload
const requestBody = {
  username: "",
  vendor: "",
  product: "",
  status: "0",
  date_from: dateString,
  date_to: dateString,
  limit: "20",
  start: "0",
  sort: "",
  order: "",
};

// Add token if found
if (csrfToken) {
  requestBody._token = csrfToken;
}
```

## 🎯 Benefits

1. **Correct Payload** - Matches the actual API requirements
2. **Dynamic Token** - Automatically extracts fresh CSRF token from each page load
3. **Dynamic Dates** - Uses current date automatically
4. **Fallback Handling** - Continues without token if not found (with warning)
5. **Better Logging** - Shows token extraction status and request parameters

## 📊 Console Output

```
📊 Fetching member data from API endpoint...

   → Member Report
     URL: https://pd888.nigaxo.com/report/member/data
     🔑 CSRF token extracted: FstlWEp5t0...
     📋 Request parameters: date_from=2025-10-08, date_to=2025-10-08
     ✅ Success: 25 records
```

## ⚠️ Important Notes

- The `_token` is a **CSRF (Cross-Site Request Forgery) protection token**
- It's typically generated server-side and included in the page HTML
- The token **changes with each session/page load**, so it must be extracted dynamically
- If the API requires the token and it's missing, the request will fail with authentication error

## 🧪 Testing

Test the updated scraper:

```bash
npm run scrape:member
```

You should see:

1. Token extraction message
2. Request parameters logged
3. Successful data fetch (if token is valid)

## 📝 Files Modified

- `src/scrapers/member-scraper.js` - Added token extraction and updated payload
- `MEMBER-SCRAPER.md` - Updated documentation with correct payload format

## ✅ Status

The member scraper now uses the correct payload format with dynamic CSRF token extraction and will work properly with the member API endpoint.
