# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

A read-only FastAPI service exposing `daily_winloss` data from a PostgreSQL database. Uses asyncpg for async DB access.

## Commands

```bash
# Install dependencies
pip install -r requirements-dev.txt

# Run dev server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Run all tests (no database needed — tests use fakes)
python -m pytest

# Run a single test file
python -m pytest tests/test_daily_winloss.py

# Run a specific test
python -m pytest tests/test_daily_winloss.py::test_list_daily_winloss_returns_paginated_records

# Validate imports compile
python -m compileall app tests
```

## Architecture

**Feature auto-discovery**: The app scans `app/features/` for packages at startup (`app/core/features.py`). Each feature package must expose a `router` (APIRouter) and a `build_service(database, settings)` factory. Adding a new feature means creating a new package under `app/features/` with `router.py`, `service.py`, `repository.py`, and `schemas.py` — no changes to central wiring needed.

**Layered structure per feature**:
- `router.py` — FastAPI route definitions, query parameter parsing via Depends
- `service.py` — business logic, validation; depends on a repository protocol (not the concrete class)
- `repository.py` — raw SQL queries against PostgreSQL via `DatabaseClient`
- `schemas.py` — Pydantic models for request/response

**Service registry**: Services are created during lifespan startup and registered by feature name in `ServiceRegistry` (`app/core/service_registry.py`). Routes retrieve services via `build_service_dependency(name)` in `app/api/dependencies.py`.

**Configuration**: `app/core/config.py` uses pydantic-settings with `AliasChoices` to accept env vars prefixed with either `YUME_` or unprefixed (e.g., `YUME_DB_HOST` or `DB_HOST`). Loads from the project's own `.env` file.

**Testing approach**: Tests disable the lifespan (`enable_lifespan=False`) and inject fake repositories/services directly into `app.state.service_registry`. No database required. Uses `fastapi.testclient.TestClient` with `httpx`.

## Key Conventions

- SQL uses asyncpg positional parameters (`$1`, `$2`, ...) — not `%s` or named params
- The `daily_winloss` table has duplicate rows from repeated scraper runs; queries use `ROW_NUMBER() OVER (PARTITION BY date, currency ORDER BY scraped_at DESC)` to deduplicate via `latest_only` flag
- Python 3.13, no type stub packages — uses native `X | None` union syntax
