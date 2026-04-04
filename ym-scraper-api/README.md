# Daily Win/Loss API

FastAPI service for exposing the `daily_winloss` data already stored by the Node.js scraper.

The API is read-only and connects to the same PostgreSQL database configured for the main scraper. As a sibling project, it loads environment variables from its own `.env` first and then falls back to the sibling `yume-scraper/.env` file automatically.

## Project Layout

```text
daily-winloss-api/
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

The application now auto-discovers feature packages under `app/features`. That means the next API can follow the same package shape and be picked up by the app without touching the central router or app bootstrap.

## Endpoints

- `GET /health`
- `GET /api/v1/daily-winloss`
- `GET /api/v1/daily-winloss/latest`
- `GET /api/v1/daily-winloss/summary`
- `GET /api/v1/daily-winloss/{report_date}`

The list and summary endpoints default to the latest scrape per `date` and `currency`, which avoids duplicate rows created by repeated minute-by-minute scraper runs.

## Setup

```powershell
cd C:\Users\SK\Documents\PD888\scrapers\daily-winloss-api
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Open the API docs at `http://localhost:8000/docs`.

## Tests

```powershell
cd C:\Users\SK\Documents\PD888\scrapers\daily-winloss-api
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.venv\Scripts\python.exe -m pytest
```

The tests isolate the HTTP layer from the database by injecting fake services and repositories, which makes them fast and repeatable.

## CI

The project includes a GitHub Actions workflow file at `.github/workflows/daily-winloss-api-ci.yml`. Because the API now lives outside the scraper repository, that workflow belongs with this API project and is meant to run when this folder is its own repository.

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

Required database variables come from either this project's `.env` or the sibling `yume-scraper/.env` file:

- `YUME_DB_HOST` or `DB_HOST`
- `YUME_DB_PORT` or `DB_PORT`
- `YUME_DB_NAME` or `DB_NAME`
- `YUME_DB_USER` or `DB_USER`
- `YUME_DB_PASSWORD` or `DB_PASSWORD`

Optional SSL variables:

- `YUME_DB_SSL` or `DB_SSL`
- `YUME_DB_SSL_CA_PATH` or `DB_SSL_CA_PATH`
- `YUME_DB_SSL_REJECT_UNAUTHORIZED` or `DB_SSL_REJECT_UNAUTHORIZED`

When SSL is enabled, the API defaults `*_SSL_REJECT_UNAUTHORIZED` to `false` so it can connect to PostgreSQL instances that use a self-signed certificate chain, matching the Node scraper's behavior. Set it to `true` only when the server certificate can be validated by the system trust store or the CA path you provide.

Optional API-specific overrides:

- `DAILY_WINLOSS_API_DB_POOL_MIN_SIZE`
- `DAILY_WINLOSS_API_DB_POOL_MAX_SIZE`
- `DAILY_WINLOSS_API_DEFAULT_PAGE_SIZE`
- `DAILY_WINLOSS_API_MAX_PAGE_SIZE`
