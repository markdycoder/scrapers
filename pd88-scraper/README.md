# PD888 Web Scraper

A robust, maintainable web scraper for PD888 reports that captures both API data and page screenshots in a synchronized manner.

## 📋 Table of Contents

- [Features](#features)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
- [Testing](#testing)
- [Project Structure](#project-structure)
- [Output Format](#output-format)
- [Architecture](#architecture)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License](#license)

## ✨ Features

- **Automated Login** - Secure authentication using environment variables
- **Multi-Endpoint Scraping** - Fetches data from 3 API endpoints:
  - Transaction Summary
  - Bonus Summary
  - Win/Loss Summary
- **Consolidated JSON Output** - All endpoint data saved in a single JSON file
- **PDF Screenshot** - Captures full-page screenshot for visual verification
- **Data Synchronization** - Ensures PDF and JSON data are from the same page load
- **Timestamped Organization** - Organized by date with unique run timestamps
- **Configurable** - All settings managed via environment variables
- **Error Handling** - Comprehensive error logging with stack traces
- **Clean Architecture** - Modular, maintainable, and testable code
- **Comprehensive Tests** - 47 tests with 67% code coverage using Jest

## 🔧 Prerequisites

- **Node.js** (v14 or higher)
- **npm** (comes with Node.js)
- Valid PD888 credentials
- API access with valid API key

## 📦 Installation

1. **Clone the repository**

   ```bash
   git clone https://github.com/tumaponchard16/pd888-scraper.git
   cd pd888-scraper
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Configure environment variables**

   ```bash
   cp .env.example .env
   ```

   Edit `.env` file with your credentials:

   ```env
   # Login Credentials
   USERNAME=your_username
   PASSWORD=your_password

   # API Configuration
   API_KEY=your_api_key

   # URLs (optional - defaults provided)
   LOGIN_URL=https://pd888.nigaxo.com/login
   REPORTS_URL=https://pd888.nigaxo.com/report/summary-new
   API_BASE_URL=https://pd888.vobaka.com/api/report
   ```

## ⚙️ Configuration

### Environment Variables

| Variable       | Required | Default                                       | Description            |
| -------------- | -------- | --------------------------------------------- | ---------------------- |
| `USERNAME`     | ✅ Yes   | -                                             | Login username         |
| `PASSWORD`     | ✅ Yes   | -                                             | Login password         |
| `API_KEY`      | ✅ Yes   | -                                             | API authentication key |
| `LOGIN_URL`    | ❌ No    | `https://pd888.nigaxo.com/login`              | Login page URL         |
| `REPORTS_URL`  | ❌ No    | `https://pd888.nigaxo.com/report/summary-new` | Reports page URL       |
| `API_BASE_URL` | ❌ No    | `https://pd888.vobaka.com/api/report`         | API base URL           |

### Script Configuration

Edit `CONFIG` object in `paldo-scraper.js` for advanced settings:

```javascript
const CONFIG = {
  VIEWPORT: { width: 1280, height: 670 }, // Browser viewport size
  PDF_FORMAT: "A3", // PDF page format
  TIMEOUTS: {
    PAGE_LOAD: 2000, // Wait time after page navigation
    LOGIN: 5000, // Wait time after login
    REPORTS: 5000, // Wait time for reports page
    BETWEEN_REQUESTS: 1000, // Delay between API requests
  },
};
```

## 🚀 Usage

### Basic Usage

Run the scraper:

```bash
node paldo-scraper.js
```

### What Happens

1. ✅ Browser launches in headless mode
2. ✅ Logs into PD888 with your credentials
3. ✅ Navigates to reports page
4. ✅ Fetches data from all 3 API endpoints
5. ✅ Saves combined data to JSON file
6. ✅ Captures PDF screenshot
7. ✅ Prints success summary
8. ✅ Closes browser

### Expected Output

```
🚀 Launching browser...
⏰ Run timestamp: 2025-10-07T09-04-39-116Z
🔗 Navigating to login page...
🔐 Filling login credentials...
👆 Clicking login button...
✅ Logged in successfully!
📅 Using date range: 2025-10-07 to 2025-10-07
📁 Created folder: summary-2025-10-07/summary-2025-10-07T09-04-39-116Z

==================================================
🔄 Navigating to reports page...
📍 URL: https://pd888.nigaxo.com/report/summary-new
🎯 This page triggers all 3 API endpoints
🖥️  Browser set to fullscreen (1280x670)

==================================================
📸 Capturing data and screenshot from same page load
🎯 Objective: Match PDF with API data perfectly

==================================================
📊 Fetching API data from all endpoints...

   → Transaction Summary
     URL: https://pd888.vobaka.com/api/report/summary-transaction
     ✅ Success: 10 records

   → Bonus Summary
     URL: https://pd888.vobaka.com/api/report/summary-bonus
     ✅ Success: 0 records

   → Win/Loss Summary
     URL: https://pd888.vobaka.com/api/report/summary-winlose
     ✅ Success: 0 records

==================================================
💾 Saving combined API data to JSON...
✅ JSON saved: summary-2025-10-07T09-04-39-116Z.json
📊 Summary keys: transactionSummary, bonusSummary, winloseSummary

==================================================
📸 Capturing PDF screenshot...
✅ PDF saved: summary-page-2025-10-07T09-04-39-116Z.pdf

==================================================
🎉 All tasks completed successfully!
📂 Output folder: summary-2025-10-07/summary-2025-10-07T09-04-39-116Z/
   📄 summary-2025-10-07T09-04-39-116Z.json (API data)
   📑 summary-page-2025-10-07T09-04-39-116Z.pdf (Screenshot)

✨ Data matched: Screenshot and API captured from same page load
```

## 🧪 Testing

This project includes a comprehensive test suite using **Jest** to ensure reliability and code quality.

### Quick Start

```bash
# Run all tests
npm test

# Run tests in watch mode (auto-rerun on changes)
npm run test:watch

# Generate coverage report
npm run test:coverage
```

### Test Statistics

- **Total Tests**: 47 ✅
- **Test Suites**: 5
- **Code Coverage**: 67.28%
- **Status**: All Passing

### Test Organization

```
__tests__/
├── utils.test.js              # Utility function tests (7 tests)
├── browser-actions.test.js    # Browser automation tests (11 tests)
├── api-fetching.test.js       # API endpoint tests (8 tests)
├── file-operations.test.js    # File I/O tests (9 tests)
└── config.test.js             # Configuration tests (12 tests)
```

### Coverage Report

```
File              | % Stmts | % Branch | % Funcs | % Lines
------------------|---------|----------|---------|----------
paldo-scraper.js  |  67.28  |   50.00  |  76.92  |  67.28
```

**Well Covered:**

- ✅ Utility functions (100%)
- ✅ Configuration (100%)
- ✅ File operations (85%)
- ✅ API fetching (70%)

**For detailed testing documentation**, see [TESTING.md](./TESTING.md).

## 📁 Project Structure

```
paldo888-scraper/
├── __tests__/                # Test suite
│   ├── utils.test.js
│   ├── browser-actions.test.js
│   ├── api-fetching.test.js
│   ├── file-operations.test.js
│   └── config.test.js
├── paldo-scraper.js          # Main scraper script
├── jest.config.js            # Jest configuration
├── package.json              # Project dependencies
├── package-lock.json         # Locked dependency versions
├── .env                      # Environment variables (ignored by git)
├── .env.example              # Environment variables template
├── .gitignore                # Git ignore rules
├── README.md                 # Main documentation
├── TESTING.md                # Testing guide
├── API.md                    # API reference
├── CONTRIBUTING.md           # Contribution guidelines
├── QUICKSTART.md             # Quick setup guide
├── CHANGELOG.md              # Version history
├── LICENSE                   # ISC License
├── coverage/                 # Test coverage reports (generated)
└── summary-YYYY-MM-DD/       # Output directory (created automatically)
    └── summary-TIMESTAMP/
        ├── summary-TIMESTAMP.json      # Combined API data
        └── summary-page-TIMESTAMP.pdf  # Page screenshot
```

## 📊 Output Format

### Folder Structure

Each scraper run creates a nested folder structure:

```
summary-2025-10-07/                           # Date-based folder
└── summary-2025-10-07T09-04-39-116Z/        # Run-specific folder (timestamp)
    ├── summary-2025-10-07T09-04-39-116Z.json
    └── summary-page-2025-10-07T09-04-39-116Z.pdf
```

### JSON Structure

The JSON file contains all three endpoint responses:

```json
{
  "transactionSummary": {
    "rows": [
      {
        "type": "Deposit",
        "member": 5,
        "count": 10,
        "amount": 50000,
        "fee": 0
      }
      // ... more transaction types
    ]
  },
  "bonusSummary": {
    "rows": [],
    "footer": [
      {
        "code": "Total",
        "apply": 0,
        "approved": 0,
        "continue": 0,
        "amount": 0
      }
    ]
  },
  "winloseSummary": {
    "rows": [],
    "footer": [
      {
        "product": "Total",
        "member": 0,
        "wager": 0,
        "stake": 0,
        "valid": 0,
        "winloss": 0,
        "margin": 0
      }
    ]
  }
}
```

### PDF Format

- **Page Size**: A3 Landscape
- **Resolution**: 1280x670 pixels
- **Content**: Full page screenshot with background colors
- **Margins**: 10px on all sides

## 🏗️ Architecture

### Code Organization

The script is organized into clear, maintainable sections:

1. **Configuration** - All constants and settings
2. **Utility Functions** - Reusable helper functions
3. **Browser Actions** - Login and navigation logic
4. **API Data Fetching** - Endpoint request handling
5. **File Operations** - JSON and PDF file creation
6. **Output & Reporting** - Console output formatting
7. **Main Execution** - Orchestrates the entire workflow

### Function Breakdown

| Function                  | Purpose                                 |
| ------------------------- | --------------------------------------- |
| `generateTimestamp()`     | Creates ISO timestamp for file naming   |
| `getTodayDate()`          | Gets current date in YYYY-MM-DD format  |
| `createFolderStructure()` | Creates nested output directories       |
| `performLogin()`          | Handles authentication                  |
| `navigateToReportsPage()` | Loads reports page with proper viewport |
| `fetchEndpointData()`     | Fetches single API endpoint             |
| `fetchAllEndpoints()`     | Fetches all configured endpoints        |
| `saveJsonData()`          | Saves combined JSON file                |
| `capturePdfScreenshot()`  | Creates PDF from page                   |
| `printSuccessSummary()`   | Displays completion status              |
| `main()`                  | Orchestrates entire scraping workflow   |

### Design Principles

- ✅ **Single Responsibility** - Each function has one clear purpose
- ✅ **Separation of Concerns** - Logic grouped by functionality
- ✅ **Configuration Over Code** - Settings externalized to CONFIG
- ✅ **Error Handling** - Try-catch with detailed error reporting
- ✅ **Clean Code** - Self-documenting with clear naming
- ✅ **Maintainability** - Easy to modify and extend

## 🐛 Troubleshooting

### Common Issues

#### 1. Login Fails

**Problem**: Authentication error or timeout

**Solutions**:

- Verify credentials in `.env` file
- Check if username/password are correct
- Ensure no extra spaces in `.env` values
- Try increasing `TIMEOUTS.LOGIN` in CONFIG

#### 2. API Request Fails

**Problem**: 401/403 errors from API

**Solutions**:

- Verify `API_KEY` in `.env` is correct
- Check if API key has expired
- Ensure API endpoint URLs are accessible
- Review network/firewall restrictions

#### 3. PDF is Blank/Incomplete

**Problem**: Screenshot missing content

**Solutions**:

- Increase `TIMEOUTS.REPORTS` to allow page loading
- Check viewport size in CONFIG
- Verify page loads correctly in browser
- Try running in non-headless mode for debugging:
  ```javascript
  browser = await chromium.launch({ headless: false });
  ```

#### 4. Module Not Found

**Problem**: Missing dependencies

**Solutions**:

```bash
# Reinstall dependencies
rm -rf node_modules package-lock.json
npm install
```

#### 5. Permission Denied (Folders)

**Problem**: Cannot create output folders

**Solutions**:

- Check write permissions in project directory
- Run with appropriate user permissions
- Verify disk space is available

### Debug Mode

To enable verbose logging for debugging:

```javascript
// Add to CONFIG
DEBUG: true,

// In main():
if (CONFIG.DEBUG) {
  browser = await chromium.launch({
    headless: false,
    slowMo: 100  // Slow down by 100ms per action
  });
}
```

### Getting Help

If you encounter issues:

1. Check the console output for error messages
2. Review the error stack trace
3. Verify all environment variables are set
4. Try running with debug mode enabled
5. Create an issue on GitHub with:
   - Error message
   - Console output
   - Node.js version
   - Operating system

## 🤝 Contributing

Contributions are welcome! Please follow these guidelines:

### Development Setup

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Make your changes
4. **Run tests**: `npm test` (all tests must pass!)
5. **Check coverage**: `npm run test:coverage` (aim for 80%+)
6. Commit with clear message: `git commit -m 'feat: add amazing feature'`
7. Push to branch: `git push origin feature/amazing-feature`
8. Open a Pull Request

### Testing

This project uses **Jest** for testing with comprehensive test coverage:

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Generate coverage report
npm run test:coverage
```

**Current Test Stats:**

- ✅ 47 tests passing
- 📊 67.28% code coverage
- 🎯 5 test suites

For detailed testing documentation, see [TESTING.md](./TESTING.md).

### Coding Standards

- Follow existing code style
- Use clear, descriptive function names
- Add comments for complex logic
- Keep functions small and focused
- **Write tests for new features**
- Update documentation for new features

### Commit Message Format

Use conventional commits:

- `feat:` - New feature
- `fix:` - Bug fix
- `docs:` - Documentation changes
- `style:` - Code style changes (formatting)
- `refactor:` - Code refactoring
- `test:` - Adding tests
- `chore:` - Maintenance tasks

## 📄 License

This project is licensed under the ISC License - see the LICENSE file for details.

## 🙏 Acknowledgments

- Built with [Playwright](https://playwright.dev/) for browser automation
- Uses [dotenv](https://github.com/motdotla/dotenv) for environment management

## 📞 Support

For questions, issues, or feature requests:

- **GitHub Issues**: [Create an issue](https://github.com/tumaponchard16/pd888-scraper/issues)
- **Repository**: [pd888-scraper](https://github.com/tumaponchard16/pd888-scraper)

---

**Made with ❤️ for automated data collection**
