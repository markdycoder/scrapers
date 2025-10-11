/**
 * HTML Parsing Utilities
 * Functions to extract data from HTML strings in scraped data
 */

/**
 * Extract member information from HTML link
 * Example 1: "<a href="/admin/agent/member/detail?mid=10">testuser</a>"
 * Example 2: "<a href="#" onclick="parent.addPanel('Member > HHHtest', 'https://pd888.nigaxo.com/member/detail/45', '#menu-member')">HHHtest</a>"
 * @param {string} html - HTML string containing member link
 * @returns {Object} { username, memberId, url }
 */
function parseMemberLink(html) {
  if (!html || typeof html !== "string") {
    return { username: null, memberId: null, url: null };
  }

  const result = {
    username: null,
    memberId: null,
    url: null,
  };

  // Extract username from between > and </a>
  const usernameMatch = html.match(/>([^<]+)<\/a>/);
  if (usernameMatch) {
    result.username = usernameMatch[1].trim();
  }

  // Extract member ID from mid parameter (format: ?mid=10)
  const midMatch = html.match(/mid=(\d+)/);
  if (midMatch) {
    result.memberId = parseInt(midMatch[1]);
  }

  // Extract member ID from detail URL (format: /member/detail/45)
  if (!result.memberId) {
    const detailMatch = html.match(/\/member\/detail\/(\d+)/);
    if (detailMatch) {
      result.memberId = parseInt(detailMatch[1]);
    }
  }

  // Extract URL from href attribute
  const urlMatch = html.match(/href="([^"]+)"/);
  if (urlMatch && urlMatch[1] !== "#") {
    result.url = urlMatch[1];
  }

  // Extract URL from onclick attribute (for credit statement format)
  if (!result.url || result.url === "#") {
    const onclickMatch = html.match(/onclick="[^"]*'(https?:\/\/[^']+)'/);
    if (onclickMatch) {
      result.url = onclickMatch[1];
    }
  }

  return result;
}

/**
 * Extract member count from winlose summary HTML link
 * Example: "<a href="#" onclick="...">1</a>"
 * @param {string} html - HTML string containing member count link
 * @returns {Object} { count, url }
 */
function parseMemberCountLink(html) {
  if (!html || typeof html !== "string") {
    return { count: 0, url: null };
  }

  const result = {
    count: 0,
    url: null,
  };

  // Extract count from between > and </a>
  const countMatch = html.match(/>(\d+)<\/a>/);
  if (countMatch) {
    result.count = parseInt(countMatch[1]);
  }

  // Extract URL from onclick attribute
  // Example: onclick="location.href='https://pd888.nigaxo.com//report/winloss?vendor=1&provider=25...'"
  const onclickMatch = html.match(/onclick="location\.href='([^']+)'/);
  if (onclickMatch) {
    result.url = onclickMatch[1];
  } else {
    // Try href attribute
    const hrefMatch = html.match(/href="([^"]+)"/);
    if (hrefMatch && hrefMatch[1] !== "#") {
      result.url = hrefMatch[1];
    }
  }

  return result;
}

/**
 * Extract game name from betlist detail field
 * Example: "PRAGMATIC PLAY (DEMO)<br> Baccarat 1"
 * @param {string} detail - Detail text with HTML
 * @returns {string|null} Game name or null
 */
function parseGameName(detail) {
  if (!detail || typeof detail !== "string") {
    return null;
  }

  // Split by <br> or <br/> or <br />
  const parts = detail.split(/<br\s*\/?>/i);

  if (parts.length > 1) {
    // Game name is after the <br>
    return parts[1].trim();
  }

  return null;
}

/**
 * Extract detail URL from betlist detail field
 * Example: "<a href=\"/admin/agent/game/detail?refno=75584490701865\" class=\"view\" target=\"_blank\">...</a>"
 * @param {string} html - HTML string containing detail link
 * @returns {string|null} URL or null
 */
function parseDetailUrl(html) {
  if (!html || typeof html !== "string") {
    return null;
  }

  // Extract URL from href
  const urlMatch = html.match(/href="([^"]+)"/);
  if (urlMatch) {
    return urlMatch[1];
  }

  return null;
}

/**
 * Remove HTML tags from a string
 * @param {string} html - HTML string
 * @returns {string} Plain text without HTML tags
 */
function stripHtmlTags(html) {
  if (!html || typeof html !== "string") {
    return "";
  }

  return html.replace(/<[^>]*>/g, "").trim();
}

/**
 * Parse transaction count/amount format
 * Example: "5 / 1,000.00" -> { count: 5, amount: 1000.00 }
 * @param {string} text - Count/amount text
 * @returns {Object} { count, amount }
 */
function parseCountAmount(text) {
  if (!text || typeof text !== "string") {
    return { count: 0, amount: 0 };
  }

  const parts = text.split("/").map((p) => p.trim());

  if (parts.length !== 2) {
    return { count: 0, amount: 0 };
  }

  return {
    count: parseInt(parts[0].replace(/,/g, "")) || 0,
    amount: parseFloat(parts[1].replace(/,/g, "")) || 0,
  };
}

/**
 * Parse decimal number from string (handles commas)
 * Example: "1,234.56" -> 1234.56
 * @param {string|number} value - Number as string or number
 * @returns {number} Parsed number
 */
function parseDecimal(value) {
  if (typeof value === "number") {
    return value;
  }

  if (!value || typeof value !== "string") {
    return 0;
  }

  // Remove commas and parse
  return parseFloat(value.replace(/,/g, "")) || 0;
}

/**
 * Parse integer from string (handles commas)
 * Example: "1,234" -> 1234
 * @param {string|number} value - Number as string or number
 * @returns {number} Parsed integer
 */
function parseInteger(value) {
  if (typeof value === "number") {
    return Math.floor(value);
  }

  if (!value || typeof value !== "string") {
    return 0;
  }

  // Remove commas and parse
  return parseInt(value.replace(/,/g, "")) || 0;
}

/**
 * Parse datetime string to ISO format
 * Handles multiple formats:
 * - "2025-10-09 17:46:11" (standard SQL format)
 * - "2025/10/09 17:46:11" (credit statement format)
 * - ISO strings
 * @param {string} datetime - Datetime string
 * @returns {string|null} ISO datetime string or null
 */
function parseDateTime(datetime) {
  if (!datetime || typeof datetime !== "string") {
    return null;
  }

  try {
    // Replace forward slashes with hyphens for better parsing
    const normalizedDateTime = datetime.replace(/\//g, "-");

    const date = new Date(normalizedDateTime);
    if (isNaN(date.getTime())) {
      return null;
    }
    return date.toISOString();
  } catch (error) {
    return null;
  }
}

module.exports = {
  parseMemberLink,
  parseMemberCountLink,
  parseGameName,
  parseDetailUrl,
  stripHtmlTags,
  parseCountAmount,
  parseDecimal,
  parseInteger,
  parseDateTime,
};
