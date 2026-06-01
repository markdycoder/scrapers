# Yume Scraper - Modular Architecture

## Overview

Refactored codebase following **SOLID principles** and **best practices** for maintainability, extensibility, and testability.

## Architecture Principles

### SOLID Principles Applied

1. **Single Responsibility Principle (SRP)**

   - Each module has one reason to change
   - `Logger` only handles logging
   - `SessionManager` only handles session cookies
   - `Authenticator` only handles authentication

2. **Open/Closed Principle (OCP)**

   - Base classes are open for extension, closed for modification
   - Easy to add new scrapers without changing existing code
   - Just extend `BaseScraper` and implement required methods

3. **Liskov Substitution Principle (LSP)**

   - All scrapers can be used interchangeably through `BaseScraper` interface
   - Scrapers can override methods while maintaining expected behavior

4. **Interface Segregation Principle (ISP)**

   - Modules only depend on what they need
   - Storage modules are separated (file, B2, database)
   - Scrapers choose which storage to use

5. **Dependency Inversion Principle (DIP)**
   - High-level modules depend on abstractions (Config), not concrete implementations
   - Easy to swap implementations (e.g., different storage backends)

## Directory Structure

```
src/
├── config/
│   └── config.js               # Centralized configuration management
├── core/
│   ├── logger.js              # Logging utility
│   ├── browser.js             # Browser management
│   ├── auth.js                # Authentication
│   ├── session.js             # Session management
│   └── csrf.js                # CSRF token extraction
├── storage/
│   ├── file-storage.js        # File operations
│   ├── b2-storage.js          # Backblaze B2 uploads
│   └── database-storage.js    # PostgreSQL operations
└── scrapers/
    ├── base-scraper.js        # Base class for all scrapers
    ├── agent-winloss-scraper.js
    └── summary-scraper.js
```

## Usage

### Running Scrapers

**Agent Winloss Scraper:**

```bash
node scraper-new.js
node scraper-new.js --date-from=2025-12-20 --date-to=2025-12-20
node scraper-new.js --interval=10m
```

**Summary Scraper:**

```bash
node summary-new.js
node summary-new.js --date-from=2025-12-25 --date-to=2025-12-25
```

### Creating a New Scraper

1. **Create scraper class** in `src/scrapers/`:

```javascript
import BaseScraper from "./base-scraper.js";

class MyNewScraper extends BaseScraper {
  getScraperName() {
    return "my-scraper";
  }

  async fetchData(token, options) {
    // Fetch data from API
    return data;
  }

  async processData(rawData, options) {
    // Process and transform data
    return processedData;
  }

  async saveToDatabase(processedData, options) {
    // Optional: Save to database
  }
}

export default MyNewScraper;
```

2. **Create entry point**:

```javascript
import Config from "./src/config/config.js";
import Logger from "./src/core/logger.js";
import MyNewScraper from "./src/scrapers/my-new-scraper.js";

async function main() {
  const config = new Config();
  const logger = new Logger("my-scraper.log");

  const scraper = new MyNewScraper(config, logger);
  const options = scraper.parseArguments();

  await scraper.run(options);
}

main();
```

3. **Done!** Your scraper inherits:
   - ✅ Browser management
   - ✅ Authentication
   - ✅ Session management
   - ✅ File storage
   - ✅ B2 uploads
   - ✅ Database integration
   - ✅ Error handling
   - ✅ Logging

## Core Modules

### Config (`src/config/config.js`)

Centralized configuration from environment variables.

```javascript
const config = new Config();
config.validate();
config.isDatabaseConfigured();
config.isB2Configured();
```

### Logger (`src/core/logger.js`)

Consistent logging with timestamps.

```javascript
const logger = new Logger("scraper.log");
await logger.info("Info message");
await logger.success("Success message");
await logger.warn("Warning message");
await logger.error("Error message");
await logger.separator("Section Title");
```

### BrowserManager (`src/core/browser.js`)

Browser lifecycle management.

```javascript
const browser = new BrowserManager(config, logger);
await browser.launch();
const page = await browser.newPage();
await browser.close();
```

### SessionManager (`src/core/session.js`)

Session cookie management.

```javascript
const session = new SessionManager(logger);
await session.saveCookies(context);
await session.loadCookies(context);
await session.isSessionValid(page, loginUrl);
```

### Authenticator (`src/core/auth.js`)

Login functionality.

```javascript
const auth = new Authenticator(config, logger);
await auth.login(page);
```

## Storage Modules

### FileStorage (`src/storage/file-storage.js`)

Organized file operations.

```javascript
const storage = new FileStorage(logger);
await storage.saveJson(data, "filename.json", "output/2025/12/25");
await storage.saveHtml(html, "page.html", "output/2025/12/25");
```

### B2Storage (`src/storage/b2-storage.js`)

Backblaze B2 uploads.

```javascript
const b2 = new B2Storage(config, logger);
if (b2.isEnabled()) {
  await b2.upload(filePath, content, "application/json");
  await b2.uploadBatch([{path, content, contentType}, ...]);
}
```

### DatabaseStorage (`src/storage/database-storage.js`)

PostgreSQL operations.

```javascript
const db = new DatabaseStorage(config, logger);
await db.testConnection();
await db.query(sql, params);
await db.transaction([{sql, params}, ...]);
await db.close();
```

## BaseScraper Template Method

The `BaseScraper` class implements the **Template Method Pattern**:

```javascript
async run(options) {
  1. Initialize browser
  2. Authenticate (with session reuse)
  3. Extract CSRF token
  4. Fetch data (implemented by child)
  5. Process data (implemented by child)
  6. Save outputs (JSON, HTML, etc.)
  7. Save to database (optional)
  8. Cleanup
}
```

Child classes only implement:

- `getScraperName()` - Scraper identifier
- `fetchData()` - API data fetching
- `processData()` - Data transformation
- `saveToDatabase()` - Optional database save

## Benefits of New Architecture

### ✅ Maintainability

- Clear separation of concerns
- Easy to locate and fix bugs
- Single responsibility per module

### ✅ Extensibility

- Add new scrapers without modifying existing code
- Extend base classes for custom behavior
- Plugin-like storage modules

### ✅ Testability

- Each module can be unit tested independently
- Mock dependencies easily
- Clear interfaces

### ✅ Reusability

- Core utilities shared across all scrapers
- No code duplication
- DRY principle

### ✅ Readability

- Self-documenting code structure
- Consistent patterns
- Clear naming conventions

## Migration Guide

### Old Code (scraper.js)

```javascript
// 1180 lines with everything mixed together
// Hard to extend, lots of duplication
```

### New Code (scraper-new.js + modules)

```javascript
// 20 lines entry point
// 200 lines scraper-specific logic
// Reuses core modules
```

## Adding New Functionality

### Example: Add Email Notifications

1. Create `src/notifications/email-notifier.js`:

```javascript
class EmailNotifier {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
  }

  async notify(subject, body) {
    // Send email
  }
}
```

2. Use in scraper:

```javascript
import EmailNotifier from "./src/notifications/email-notifier.js";

class MyScraperWithEmail extends BaseScraper {
  constructor(config, logger) {
    super(config, logger);
    this.emailNotifier = new EmailNotifier(config, logger);
  }

  async run(options) {
    await super.run(options);
    await this.emailNotifier.notify("Scrape Complete", "Success!");
  }
}
```

## Testing

Each module can be tested independently:

```javascript
// test/logger.test.js
import Logger from "../src/core/logger.js";

test("Logger writes to file", async () => {
  const logger = new Logger("test.log");
  await logger.info("Test message");
  // Assert file contains message
});
```

## Performance

- **Parallel operations** where possible (B2 batch uploads)
- **Connection pooling** for database
- **Session reuse** to avoid repeated logins
- **Efficient resource cleanup**

## Future Enhancements

- [ ] TypeScript migration for type safety
- [ ] Unit tests for all modules
- [ ] Integration tests for scrapers
- [ ] CLI with commander.js
- [ ] Configuration validation with Joi/Zod
- [ ] Retry mechanisms with exponential backoff
- [ ] Health check endpoints
- [ ] Metrics and monitoring

## Contributing

When adding new features:

1. Follow SOLID principles
2. Keep modules focused and small
3. Write self-documenting code
4. Add JSDoc comments
5. Update this README

## Legacy Code

Old scrapers (`scraper.js`, `summary.js`) are kept for reference but should not be modified. Use the new modular architecture (`scraper-new.js`, `summary-new.js`) for all future work.
