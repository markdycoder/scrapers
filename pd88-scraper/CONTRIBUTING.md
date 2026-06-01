# Contributing to PD888 Web Scraper

First off, thank you for considering contributing to PD888 Web Scraper! 🎉

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [How Can I Contribute?](#how-can-i-contribute)
- [Development Setup](#development-setup)
- [Coding Standards](#coding-standards)
- [Commit Guidelines](#commit-guidelines)
- [Pull Request Process](#pull-request-process)
- [Testing](#testing)

## Code of Conduct

This project and everyone participating in it is governed by our commitment to:

- Be respectful and inclusive
- Accept constructive criticism
- Focus on what is best for the community
- Show empathy towards other community members

## How Can I Contribute?

### Reporting Bugs

Before creating bug reports, please check existing issues to avoid duplicates.

**When submitting a bug report, include:**

- Clear, descriptive title
- Exact steps to reproduce the issue
- Expected vs actual behavior
- Screenshots if applicable
- Environment details:
  - Node.js version (`node --version`)
  - npm version (`npm --version`)
  - Operating system
  - Browser/Playwright version

**Template:**

```markdown
### Description

[Clear description of the bug]

### Steps to Reproduce

1. Go to '...'
2. Click on '...'
3. See error

### Expected Behavior

[What you expected to happen]

### Actual Behavior

[What actually happened]

### Environment

- Node.js: v18.x.x
- npm: v9.x.x
- OS: Windows 10/macOS/Linux
- Playwright: v1.55.1

### Additional Context

[Any other relevant information]
```

### Suggesting Enhancements

Enhancement suggestions are tracked as GitHub issues.

**Include in your suggestion:**

- Clear, descriptive title
- Detailed description of the proposed functionality
- Explain why this enhancement would be useful
- List similar features in other tools (if applicable)
- Mockups or examples if relevant

### Pull Requests

We love pull requests! Here's how to submit one:

1. Fork the repo
2. Create a new branch from `main`
3. Make your changes
4. Test thoroughly
5. Update documentation
6. Submit a pull request

## Development Setup

### Prerequisites

- Node.js v14 or higher
- npm
- Git

### Setup Steps

1. **Fork and clone the repository**

   ```bash
   git clone https://github.com/YOUR_USERNAME/pd888-scraper.git
   cd pd888-scraper
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Set up environment**

   ```bash
   cp .env.example .env
   # Edit .env with your test credentials
   ```

4. **Create a feature branch**

   ```bash
   git checkout -b feature/your-feature-name
   ```

5. **Make your changes**

   - Write code
   - Add/update tests
   - Update documentation

6. **Test your changes**

   ```bash
   node paldo-scraper.js
   ```

7. **Commit and push**
   ```bash
   git add .
   git commit -m "feat: add your feature"
   git push origin feature/your-feature-name
   ```

## Coding Standards

### JavaScript Style Guide

- Use **2 spaces** for indentation (no tabs)
- Use **semicolons** at end of statements
- Use **double quotes** for strings
- Use **camelCase** for variable and function names
- Use **UPPER_SNAKE_CASE** for constants
- Maximum line length: **100 characters**

### Code Organization

```javascript
// 1. Imports
const { chromium } = require("playwright");

// 2. Constants/Configuration
const CONFIG = {
  // ...
};

// 3. Utility Functions
function utilityFunction() {
  // ...
}

// 4. Main Logic Functions
async function mainFunction() {
  // ...
}

// 5. Execution
mainFunction();
```

### Function Guidelines

- **Single Responsibility**: Each function should do one thing well
- **Clear Naming**: Function names should be descriptive verbs
- **Parameter Limit**: Maximum 3-4 parameters per function
- **Return Values**: Always return a value or clearly document side effects
- **Error Handling**: Use try-catch blocks for error-prone operations

### Example: Good Function

```javascript
/**
 * Fetches data from a single API endpoint
 * @param {Object} page - Playwright page object
 * @param {Object} endpoint - Endpoint configuration
 * @param {string} dateString - Date in YYYY-MM-DD format
 * @returns {Promise<Object>} API response data
 */
async function fetchEndpointData(page, endpoint, dateString) {
  console.log(`\n   → ${endpoint.description}`);
  console.log(`     URL: ${endpoint.url}`);

  const apiResponse = await page.evaluate(
    async (params) => {
      // Implementation
    },
    { apiUrl: endpoint.url, dateString, apiKey: CONFIG.API_KEY }
  );

  return apiResponse;
}
```

### Comments

- Use comments to explain **why**, not **what**
- Keep comments up-to-date with code changes
- Use JSDoc for function documentation
- Add section headers for code organization

```javascript
// ============================================
// SECTION NAME
// ============================================

/**
 * Function description
 * @param {type} paramName - Parameter description
 * @returns {type} Return value description
 */
```

## Commit Guidelines

We follow [Conventional Commits](https://www.conventionalcommits.org/) specification.

### Commit Message Format

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Types

- **feat**: A new feature
- **fix**: A bug fix
- **docs**: Documentation changes
- **style**: Code style changes (formatting, semicolons, etc.)
- **refactor**: Code refactoring (no functionality change)
- **perf**: Performance improvements
- **test**: Adding or updating tests
- **chore**: Maintenance tasks (dependencies, config, etc.)

### Examples

**Feature:**

```
feat(api): add retry logic for failed API requests

- Implement exponential backoff
- Add max retry configuration
- Log retry attempts

Closes #123
```

**Bug Fix:**

```
fix(login): correct timeout handling

Increase login timeout to prevent false failures on slow networks.

Fixes #456
```

**Documentation:**

```
docs(readme): update installation instructions

- Add Windows-specific setup steps
- Clarify Node.js version requirements
```

**Refactor:**

```
refactor(auth): extract login logic into separate function

Improves code maintainability and testability.
```

### Scope

Optional, but recommended. Examples:

- `api` - API-related changes
- `auth` - Authentication changes
- `pdf` - PDF generation changes
- `config` - Configuration changes
- `deps` - Dependency updates

## Pull Request Process

### Before Submitting

- [ ] Code follows project style guidelines
- [ ] Self-review completed
- [ ] Comments added for complex code
- [ ] Documentation updated
- [ ] Tests pass locally
- [ ] No console errors or warnings

### PR Title

Use same format as commit messages:

```
feat(api): add endpoint retry mechanism
```

### PR Description Template

```markdown
## Description

[Describe what this PR does]

## Type of Change

- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Changes Made

- [Change 1]
- [Change 2]
- [Change 3]

## Testing Done

- [Test 1]
- [Test 2]

## Screenshots (if applicable)

[Add screenshots]

## Related Issues

Closes #[issue number]

## Checklist

- [ ] Code follows style guidelines
- [ ] Self-reviewed
- [ ] Commented complex code
- [ ] Updated documentation
- [ ] No breaking changes (or documented)
- [ ] Tests pass
```

### Review Process

1. Maintainer reviews code
2. Automated checks run
3. Discussion/feedback provided
4. Changes requested (if needed)
5. Approval granted
6. PR merged

### After Merge

- Delete your feature branch
- Pull latest changes from main
- Update CHANGELOG.md (if needed)

## Testing

### Manual Testing

Always test your changes manually:

```bash
# Run the scraper
node paldo-scraper.js

# Check output files
ls -la summary-*/
```

### Testing Checklist

- [ ] Script runs without errors
- [ ] Login succeeds
- [ ] All 3 endpoints fetch successfully
- [ ] JSON file created with correct structure
- [ ] PDF file created and viewable
- [ ] Folder structure correct
- [ ] Console output clear and helpful
- [ ] Error handling works (test with invalid credentials)

### Edge Cases to Test

- Invalid credentials
- Network timeout
- API endpoint failures
- Missing environment variables
- Insufficient disk space
- Permission issues

## Questions?

Feel free to:

- Open an issue for discussion
- Reach out to maintainers
- Check existing documentation

## Recognition

Contributors will be recognized in:

- README.md contributors section
- Release notes
- GitHub contributors page

Thank you for contributing! 🚀
