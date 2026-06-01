# Yume Scraper - Workspace Instructions

## Purpose

Yume Scraper is a Playwright-based Node.js scraper for the Yume gaming platform. The codebase uses ES modules, a modular SOLID-style structure, PostgreSQL for persistence, optional Backblaze B2 uploads, and scheduled execution through cron-driven runners.

This file should stay short and high-signal. Prefer repo docs for deep implementation detail.

## Source Of Truth

- Active scheduler: `scheduler-parallel.js`
- Legacy fallback scheduler: `scheduler.js`
- Primary runtime pattern: shared browser + shared session + parallel scraper tabs
- Package scripts in `package.json` are the source of truth for commands
- PM2 ecosystem files are the source of truth for production process names

## Architecture

- Entry points at repo root initialize `Config`, `Logger`, and a scraper, then call `run()`
- All scraper implementations live in `src/scrapers/` and extend `BaseScraper`
- Shared infrastructure lives in:
  - `src/config/config.js`
  - `src/core/auth.js`
  - `src/core/browser.js`
  - `src/core/csrf.js`
  - `src/core/logger.js`
  - `src/core/session.js`
  - `src/core/lock-manager.js`
  - `src/core/parallel-scraper.js`
- Storage backends live in `src/storage/`

## Implementation Rules

- Preserve ES module style: use `import`, not `require`, and include `.js` extensions
- Keep changes minimal and consistent with the current code style
- Fix root causes instead of layering one-off patches
- Do not bypass shared abstractions when an existing module already handles the concern
- When changing behavior, update only the directly affected docs instead of expanding this file

## Scraper Rules

- New scrapers must extend `BaseScraper`
- Preserve the existing template-method flow in `run()` and `runParallel()`
- Implement scraper-specific logic in methods like:
  - `getScraperName()`
  - `getCsrfPath()` when needed
  - `fetchData()`
  - `processData()`
  - `saveToDatabase()` when persistence is required
- Reuse existing auth, session, CSRF, logging, and storage helpers
- Keep retry handling aligned with current patterns for `419` CSRF expiry and session refresh
- Do not duplicate login coordination logic; use the existing lock-based flow
- Preserve graceful degradation: JSON and HTML output should still be saved even if database writes fail during execution

## Parallel Scheduler Rules

- Register new scheduled scrapers in `scheduler-parallel.js` first
- Only mirror them into `scheduler.js` if legacy sequential mode also needs them
- Keep the interval-to-folder mapping aligned when schedules change
- Account for persistent browser reuse, shared session state, and browser recycling
- Do not re-enable the betlist scraper in `scheduler-parallel.js` unless the user explicitly asks for it

## Current Schedule Baseline

- `summary`: every minute, high priority
- `daily-winloss`: every minute, high priority
- `online-member`: every 3 minutes, high priority
- `agent-winloss`: every 5 minutes
- `member-banks`: every 15 minutes
- `member-inquiry`: every 15 minutes
- `betlist`: currently disabled in the parallel scheduler and run manually or as a dedicated backfill process

## Data And State Conventions

- Output layout: `output/YYYY/MM/DD/{scraper}/{interval}/{json,html}/`
- Session state files:
  - `session-cookies.json`
  - `session-info.json`
- Common checkpoint files:
  - `member-banks-checkpoint.json`
  - `online-member-checkpoint.json`
  - `betlist-checkpoint-YYYYMMDD-YYYYMMDD.json`
- Keep checkpoint behavior intact for long-running or paginated scrapers

## Performance And Reliability Expectations

- Respect the coordinated authentication flow to avoid concurrent logins and CPU spikes
- Preserve CSRF token caching behavior unless the task specifically requires changing it
- Preserve browser recycling in the parallel scheduler to avoid long-run memory growth
- Preserve graceful shutdown behavior where schedulers stop accepting new work and clean up browser resources
- For large datasets, prefer batching, checkpointing, and database-level duplicate protection over in-memory accumulation

## Betlist-Specific Guidance

- Betlist is high-volume and designed for batch inserts, checkpointing, and gap detection
- Prefer the existing npm scripts for standard runs:
  - `npm run betlist`
  - `npm run betlist:backfill`
- Manual ranges still use `node betlist.js "YYYY-MM-DD HH:mm:ss" "YYYY-MM-DD HH:mm:ss"`
- Keep duplicate prevention and checkpoint filename scoping intact

## Commands

```bash
# Standalone scrapers
npm start
npm run summary
npm run member-banks
npm run online-member
npm run member-inquiry
node daily-winloss.js
npm run betlist
npm run betlist:backfill

# Schedulers
npm run scheduler
npm run scheduler:parallel

# PM2
npm run pm2:start
npm run pm2:start:prod
npm run pm2:start:parallel
npm run pm2:start:betlist-backfill
npm run pm2:start:betlist-backfill:prod
```

## Production Notes

- PM2 is the recommended production runner
- Parallel PM2 process uses `ecosystem-parallel.config.cjs`
- Legacy sequential PM2 process uses `ecosystem.config.cjs`
- Betlist backfill PM2 process uses `ecosystem-betlist-backfill.config.cjs`
- Windows Task Scheduler exists as a fallback for Windows-only environments

## Documentation Policy

- Keep this file concise and durable
- Do not paste large operational guides into this file
- If detailed behavior changes, update the relevant repo docs such as:
  - `BETLIST_GUIDE.md`
  - `BETLIST_QUICKREF.md`
  - `MEMBER_BANKS_GUIDE.md`
  - `ONLINE-MEMBER-OPTIMIZATIONS.md`
  - `PM2_DEPLOYMENT.md`
  - `SCHEDULER_GUIDE.md`
  - `DATABASE_GUIDE.md`

## When Copilot Works In This Repo

- Prefer the active parallel architecture in suggestions
- Keep instructions aligned with real scripts, schedules, and ecosystem configs
- Treat existing scraper abstractions as intentional design, not boilerplate to bypass
- Avoid speculative refactors across all scrapers unless the user asks for them
- When changing scheduling, session, auth, or storage behavior, verify the change against the active scheduler and current scripts
