# Daily Win/Loss API

Read-only FastAPI service exposing `daily_winloss` data from a PostgreSQL database. Uses asyncpg for async DB access.

## Project Layout

```text
app/
    api/
        routes/
    core/
        features.py
        service_registry.py
    db/
    features/
        daily_winloss/
            router.py
            repository.py
            service.py
            schemas.py
    main.py
tests/
requirements.txt
requirements-dev.txt
```

The application auto-discovers feature packages under `app/features`. A new API feature can follow the same package shape and be picked up by the app without touching the central router or app bootstrap.

## Endpoints

- `GET /health`
- `GET /api/v1/daily-winloss`
- `GET /api/v1/daily-winloss/latest`
- `GET /api/v1/daily-winloss/summary`
- `GET /api/v1/daily-winloss/{report_date}`

The list and summary endpoints default to the latest scrape per `date` and `currency`, which avoids duplicate rows created by repeated scraper runs.

## Setup

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Open the API docs at `http://localhost:8000/docs`.

## Tests

```bash
pip install -r requirements-dev.txt
python -m pytest
```

The tests isolate the HTTP layer from the database by injecting fake services and repositories, which makes them fast and repeatable.

## CI

The project includes a GitHub Actions workflow at `.github/workflows/daily-winloss-api-ci.yml`:

- dependency installation
- `pytest`
- `compileall` for `app` and `tests`

## Query Parameters

- `start_date`: filter from a specific report date
- `end_date`: filter up to a specific report date
- `currency`: filter by currency code
- `latest_only`: keep only the most recent scrape per date and currency, default `true`
- `limit`: page size for list endpoint
- `offset`: page offset for list endpoint
- `include_raw`: include the `raw_data` JSON payload in responses

## Environment

Required database variables (accepts either `YUME_` prefix or unprefixed):

- `YUME_DB_HOST` or `DB_HOST`
- `YUME_DB_PORT` or `DB_PORT`
- `YUME_DB_NAME` or `DB_NAME`
- `YUME_DB_USER` or `DB_USER`
- `YUME_DB_PASSWORD` or `DB_PASSWORD`

Optional SSL variables:

- `YUME_DB_SSL` or `DB_SSL`
- `YUME_DB_SSL_CA_PATH` or `DB_SSL_CA_PATH`
- `YUME_DB_SSL_REJECT_UNAUTHORIZED` or `DB_SSL_REJECT_UNAUTHORIZED`

When SSL is enabled, the API defaults `*_SSL_REJECT_UNAUTHORIZED` to `false` so it can connect to PostgreSQL instances that use a self-signed certificate chain. Set it to `true` only when the server certificate can be validated by the system trust store or the CA path you provide.

Optional API-specific overrides:

- `DAILY_WINLOSS_API_DB_POOL_MIN_SIZE`
- `DAILY_WINLOSS_API_DB_POOL_MAX_SIZE`
- `DAILY_WINLOSS_API_DEFAULT_PAGE_SIZE`
- `DAILY_WINLOSS_API_MAX_PAGE_SIZE`
