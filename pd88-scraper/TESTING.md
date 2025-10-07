# Testing Guide

## Overview

This project uses **Jest** as the testing framework to ensure code quality and reliability. The test suite covers all major functions including utility functions, browser actions, API fetching, file operations, and configuration.

## Test Statistics

- **Total Tests**: 47
- **Test Suites**: 5
- **Code Coverage**: 67.28%
- **All Tests**: ✅ PASSING

## Test Structure

```
__tests__/
├── utils.test.js              # Utility function tests
├── browser-actions.test.js    # Browser automation tests
├── api-fetching.test.js       # API endpoint tests
├── file-operations.test.js    # File I/O tests
└── config.test.js             # Configuration tests
```

## Running Tests

### Run All Tests

```bash
npm test
```

### Run Tests in Watch Mode

```bash
npm run test:watch
```

Watch mode automatically re-runs tests when files change. Great for development!

### Run Tests with Coverage Report

```bash
npm run test:coverage
```

Generates detailed coverage report in `coverage/` folder.

### Run Specific Test File

```bash
npx jest __tests__/utils.test.js
```

### Run Tests Matching Pattern

```bash
npx jest --testNamePattern="generateTimestamp"
```

## Test Suites

### 1. Utility Functions (`utils.test.js`)

Tests for helper functions that handle timestamps and folder structure.

**Tests:**

- ✅ `generateTimestamp()` - ISO format with replaced colons/dots
- ✅ `generateTimestamp()` - Unique timestamps on multiple calls
- ✅ `getTodayDate()` - YYYY-MM-DD format
- ✅ `getTodayDate()` - No time components
- ✅ `createFolderStructure()` - Creates nested folders
- ✅ `createFolderStructure()` - Handles existing folders
- ✅ `createFolderStructure()` - Returns correct paths

**Coverage:** 7 tests

### 2. Browser Actions (`browser-actions.test.js`)

Tests for Playwright browser automation functions.

**Tests:**

- ✅ `performLogin()` - Navigates to login page
- ✅ `performLogin()` - Fills username and password
- ✅ `performLogin()` - Clicks login button
- ✅ `performLogin()` - Waits for page load and login
- ✅ `performLogin()` - Handles errors
- ✅ `navigateToReportsPage()` - Sets viewport size
- ✅ `navigateToReportsPage()` - Navigates to reports URL
- ✅ `navigateToReportsPage()` - Waits for page load
- ✅ `navigateToReportsPage()` - Correct method order
- ✅ `navigateToReportsPage()` - Handles errors
- ✅ `navigateToReportsPage()` - Correct viewport dimensions

**Coverage:** 11 tests

### 3. API Fetching (`api-fetching.test.js`)

Tests for API data fetching and endpoint handling.

**Tests:**

- ✅ `fetchEndpointData()` - Fetches data successfully
- ✅ `fetchEndpointData()` - Passes correct parameters
- ✅ `fetchEndpointData()` - Handles API errors
- ✅ `fetchEndpointData()` - Handles network errors
- ✅ `fetchAllEndpoints()` - Fetches all endpoints
- ✅ `fetchAllEndpoints()` - Handles partial failures
- ✅ `fetchAllEndpoints()` - Waits between requests
- ✅ `fetchAllEndpoints()` - Uses correct endpoint names

**Coverage:** 8 tests

### 4. File Operations (`file-operations.test.js`)

Tests for file I/O operations including JSON and PDF generation.

**Tests:**

- ✅ `saveJsonData()` - Saves with correct filename
- ✅ `saveJsonData()` - Saves valid JSON format
- ✅ `saveJsonData()` - Formats with proper indentation
- ✅ `saveJsonData()` - Handles empty data
- ✅ `saveJsonData()` - Handles complex nested structures
- ✅ `capturePdfScreenshot()` - Returns correct filename
- ✅ `capturePdfScreenshot()` - Calls page.pdf with options
- ✅ `capturePdfScreenshot()` - Uses correct margins
- ✅ `capturePdfScreenshot()` - Handles errors

**Coverage:** 9 tests

### 5. Configuration (`config.test.js`)

Tests for configuration objects and constants.

**Tests:**

- ✅ `CONFIG` - Has all required URLs
- ✅ `CONFIG` - Has API_KEY configured
- ✅ `CONFIG` - Has VIEWPORT configuration
- ✅ `CONFIG` - Has PDF_FORMAT configuration
- ✅ `CONFIG` - Has all timeout values
- ✅ `ENDPOINTS` - Has exactly 3 endpoints
- ✅ `ENDPOINTS` - Has transaction summary endpoint
- ✅ `ENDPOINTS` - Has bonus summary endpoint
- ✅ `ENDPOINTS` - Has winlose summary endpoint
- ✅ `ENDPOINTS` - Has required properties
- ✅ `ENDPOINTS` - Has unique endpoint names
- ✅ `ENDPOINTS` - Has unique endpoint URLs

**Coverage:** 12 tests

## Code Coverage

Current coverage report:

```
File              | % Stmts | % Branch | % Funcs | % Lines
------------------|---------|----------|---------|----------
paldo-scraper.js  |  67.28  |   50.00  |  76.92  |  67.28
```

### Coverage Breakdown

**Well Covered:**

- ✅ Utility functions (100%)
- ✅ Configuration objects (100%)
- ✅ File operations (85%)
- ✅ API fetching logic (70%)

**Partially Covered:**

- ⚠️ Browser automation (65%)
- ⚠️ Main execution flow (50%)

**Not Covered:**

- ❌ Lines 118-146: `page.evaluate()` internal logic
- ❌ Lines 231-295: `main()` function orchestration
- ❌ Line 302: Module execution guard

## Mocking Strategy

### Playwright Page Object

All browser automation tests use mock `page` objects:

```javascript
const mockPage = {
  goto: jest.fn().mockResolvedValue(undefined),
  fill: jest.fn().mockResolvedValue(undefined),
  click: jest.fn().mockResolvedValue(undefined),
  waitForTimeout: jest.fn().mockResolvedValue(undefined),
  evaluate: jest.fn().mockResolvedValue({}),
  pdf: jest.fn().mockResolvedValue(undefined),
  setViewportSize: jest.fn().mockResolvedValue(undefined),
};
```

### File System Operations

Tests create temporary folders and clean up after completion:

```javascript
afterEach(() => {
  if (fs.existsSync(testPath)) {
    fs.rmSync(testPath, { recursive: true, force: true });
  }
});
```

## Writing New Tests

### Test Template

```javascript
describe("Feature Name", () => {
  describe("functionName", () => {
    it("should do something specific", () => {
      // Arrange
      const input = "test";

      // Act
      const result = functionName(input);

      // Assert
      expect(result).toBe("expected");
    });
  });
});
```

### Best Practices

1. **Descriptive Names**: Use clear, descriptive test names

   ```javascript
   // Good
   it("should return timestamp in ISO format with replaced colons");

   // Bad
   it("should work");
   ```

2. **Arrange-Act-Assert**: Follow AAA pattern

   ```javascript
   // Arrange: Set up test data
   const mockPage = { ... };

   // Act: Execute function
   const result = await performLogin(mockPage);

   // Assert: Verify expectations
   expect(mockPage.goto).toHaveBeenCalled();
   ```

3. **Test One Thing**: Each test should verify one specific behavior

4. **Mock External Dependencies**: Mock browser, file system, network calls

5. **Clean Up**: Remove test artifacts in `afterEach` hooks

## Common Issues

### Issue: Tests Timeout

**Solution:** Increase Jest timeout in test file:

```javascript
jest.setTimeout(10000); // 10 seconds
```

### Issue: Mock Not Working

**Solution:** Verify mock is created before function call:

```javascript
const mockFn = jest.fn().mockResolvedValue("result");
// Use mockFn in test
expect(mockFn).toHaveBeenCalled();
```

### Issue: File System Test Fails

**Solution:** Check file paths and ensure cleanup:

```javascript
afterEach(() => {
  // Clean up test files
  if (fs.existsSync(testPath)) {
    fs.rmSync(testPath, { recursive: true, force: true });
  }
});
```

### Issue: Environment Variables Not Loaded

**Solution:** Ensure `.env` file exists and dotenv is configured:

```javascript
require("dotenv").config();
```

## Continuous Integration

### GitHub Actions Example

```yaml
name: Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v2

      - name: Setup Node.js
        uses: actions/setup-node@v2
        with:
          node-version: "18"

      - name: Install dependencies
        run: npm install

      - name: Run tests
        run: npm test

      - name: Generate coverage
        run: npm run test:coverage
```

## Coverage Goals

### Current Status: 67.28%

### Target: 80%+

**Improvement Areas:**

1. Add integration tests for `main()` function
2. Test error scenarios in browser automation
3. Add edge case tests for API responses
4. Test concurrent execution scenarios

## Resources

- [Jest Documentation](https://jestjs.io/docs/getting-started)
- [Testing Best Practices](https://testingjavascript.com/)
- [Playwright Testing Guide](https://playwright.dev/docs/test-intro)
- [Code Coverage Guide](https://istanbul.js.org/)

## Contributing Tests

When adding new features:

1. ✅ Write tests BEFORE implementing feature (TDD)
2. ✅ Ensure all tests pass: `npm test`
3. ✅ Check coverage: `npm run test:coverage`
4. ✅ Aim for 80%+ coverage on new code
5. ✅ Update this guide if adding new test categories

## Quick Reference

```bash
# Run all tests
npm test

# Watch mode
npm run test:watch

# Coverage report
npm run test:coverage

# Run specific file
npx jest __tests__/utils.test.js

# Run tests matching pattern
npx jest --testNamePattern="timestamp"

# Update snapshots (if using)
npx jest -u

# Run tests with verbose output
npx jest --verbose

# Run tests for changed files only
npx jest --onlyChanged
```

---

**Last Updated:** January 2025  
**Test Framework:** Jest 30.2.0  
**Total Tests:** 47 passing ✅
