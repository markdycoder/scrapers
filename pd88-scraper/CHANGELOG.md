# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Comprehensive test suite with Jest
- 47 tests covering all major functions
- Test coverage reporting (67.28%)
- 5 test suites:
  - utils.test.js (utility functions)
  - browser-actions.test.js (browser automation)
  - api-fetching.test.js (API endpoints)
  - file-operations.test.js (file I/O)
  - config.test.js (configuration)
- TESTING.md comprehensive testing documentation
- Jest configuration file (jest.config.js)
- Test scripts in package.json:
  - `npm test` - Run all tests
  - `npm run test:watch` - Watch mode
  - `npm run test:coverage` - Coverage report
- Coverage reports in gitignore

### Changed

- Exported functions from paldo-scraper.js for testing
- Updated README.md with testing section
- Updated CONTRIBUTING.md with testing requirements

## [2.0.0] - 2025-10-07

### Added

- Comprehensive documentation (README.md)
- Environment variable support for all configuration
- API_KEY configuration via .env
- URL configuration via .env (LOGIN_URL, REPORTS_URL, API_BASE_URL)
- .env.example template file
- CHANGELOG.md for version tracking

### Changed

- **BREAKING**: Consolidated all endpoint data into single JSON file
- **BREAKING**: Reorganized scraper flow to capture data and screenshot from same page load
- Refactored entire codebase for better maintainability
- Improved code organization with clear sections
- Enhanced error handling with stack traces
- Updated folder structure: exactly 2 files per run (JSON + PDF)
- Matching timestamps between JSON and PDF files
- Set viewport to fullscreen before page load

### Removed

- Individual JSON files for each endpoint
- Hardcoded credentials in source code
- Hardcoded API key in source code
- Duplicate page navigation for PDF capture

### Security

- Moved credentials to .env file
- Moved API key to .env file
- Added .env to .gitignore

## [1.0.0] - 2025-10-06

### Added

- Initial release
- Basic login automation
- Multi-endpoint scraping (transaction, bonus, winlose)
- CSV export functionality
- PDF screenshot capture
- Date-based folder organization
- Timestamped subfolder for each run

### Features

- Automated authentication
- Three API endpoint support
- CSV data export
- PDF page capture
- Organized file structure

---

## Version History Summary

- **v2.0.0** (2025-10-07) - Major refactoring, consolidated JSON output, environment variables
- **v1.0.0** (2025-10-06) - Initial release with basic scraping functionality
