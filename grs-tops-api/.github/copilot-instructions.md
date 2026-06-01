# GRS Member Report API  Copilot Instructions

## Purpose

This service is a **read-only Python FastAPI** microservice that exposes member
report data scraped from `grs.nigaxo.com`. Data is written by a separate Node.js
scraper service into a PostgreSQL database. This service only reads from it.

---

## Tech Stack

### Backend
- **Python 3.11+**
- **FastAPI**  async web framework
- **asyncpg**  async PostgreSQL driver (never use `psycopg2` here; always `asyncpg`)
- **Pydantic v2**  request/response models and validation
- **python-dotenv**  environment variable loading
- **uvicorn**  ASGI server
- **aiofiles**  required for FastAPI `StaticFiles` mounting

### Frontend
- **Vanilla JS with ES Modules** (`type="module"`)  no bundler
- **Tailwind CSS CDN**  utility-first styling
- **Material Symbols Outlined**  icon font
- Static files served at `/static/`, dashboard at `/dashboard`

---

## Critical Rule: Always Read Only `status = 'complete'` Snapshots

The database uses a **snapshot pattern** to prevent partial/stale reads.

The Node.js scraper inserts thousands of rows per run. During insertion the
snapshot has `status = 'writing'`. Only when all rows are committed does it
flip to `status = 'complete'`. A failed run is marked `status = 'failed'`.

**NEVER query `member_report` directly without filtering through a complete snapshot.**

### Wrong 

```python
# DO NOT do this  may return rows from an incomplete write
rows = await conn.fetch("SELECT * FROM member_report ORDER BY deposit_amount DESC")
```

### Correct 

```python
# Always resolve snapshot first, then filter by snapshot_id
snapshot_id = await get_latest_snapshot_id(conn, site="grs")
rows = await conn.fetch(
    "SELECT * FROM member_report WHERE snapshot_id = $1 ORDER BY deposit_amount DESC",
    snapshot_id,
)
```

---

## Project Structure

```
grs-backend-api/
 .github/
    copilot-instructions.md     this file
 app/
    main.py                     FastAPI app, lifespan, routers + static mount
    database.py                 asyncpg pool setup + teardown
    models.py                   Pydantic response models
    routers/
       member_report.py        /member-report endpoints
       daily_report.py         /daily-report endpoints
    services/
        member_report.py        member report DB query logic
        daily_report.py         daily winloss DB query logic
 static/
    dashboard.html              SPA shell (6-tab mobile dashboard)
    js/
        app.js                  routing, view switching, auto-refetch
        api.js                  BASE URLs, apiFetch, loadTableView
        utils.js                formatters, style helpers, snapMetaHtml
        tabs/
            winners.js
            losers.js
            deposits.js
            withdrawals.js
            players.js
            reports.js
 docs/
    report-queries.md
 .env                            local credentials (git-ignored)
 .gitignore
 requirements.txt
 README.md
```

---

## Environment Variables

```env
GRS_DB_HOST=localhost
GRS_DB_PORT=5432
GRS_DB_NAME=grs_scraper_dev
GRS_DB_USER=postgres
GRS_DB_PASSWORD=postgres12345
GRS_DB_SSL=false
APP_HOST=0.0.0.0
APP_PORT=8000
```

---

## Database Pool Pattern (`app/database.py`)

Always use a **shared connection pool** created once at startup and closed at
shutdown. Never open a new connection per request.

```python
async def init_pool():   # called in lifespan startup
async def close_pool():  # called in lifespan shutdown
async def get_pool() -> asyncpg.Pool:  # injected into every router handler
```

---

## App Entry (`app/main.py`)

- `load_dotenv()` is called **before** any app imports
- Pool is created/destroyed via `lifespan` context manager
- Routers mounted at `/api/grs/member-report` and `/api/grs/daily-report`
- Static files served from `/static/` (dashboard at `/dashboard`)

```python
app.include_router(member_report.router, prefix="/api/grs/member-report")
app.include_router(daily_report.router,  prefix="/api/grs/daily-report")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

@app.get("/dashboard", include_in_schema=False)
async def dashboard():
    return FileResponse(STATIC_DIR / "dashboard.html")
```

---

## Service Layer  Member Report (`app/services/member_report.py`)

No FastAPI imports. Pure async functions accepting a connection.

### Sort Whitelist

```python
ALLOWED_SORT = frozenset({
    "deposit_amount",
    "withdraw_amount",
    "stake",
    "winloss",
    "bonus_amount",
    "rebate_amount",
    "wd_dp_ratio",      # computed: ABS(withdraw_amount) / NULLIF(deposit_amount, 0)
})
```

**Never interpolate `sort_by` directly into SQL without checking `ALLOWED_SORT` first.**

### Computed Sort Expressions

```python
_SORT_EXPR: dict[str, str] = {
    "wd_dp_ratio": "ABS(withdraw_amount) / NULLIF(deposit_amount, 0)",
}
```

- `wd_dp_ratio` uses `ABS(withdraw_amount)` because **withdrawals are stored as
  negative numbers** in the database.
- When `sort_by == "wd_dp_ratio"`, always auto-apply `withdraw_count > 0` filter.

### `get_top_members` Parameters

| Param           | Type          | Default          | Notes                                  |
| --------------- | ------------- | ---------------- | -------------------------------------- |
| `sort_by`       | str           | `deposit_amount` | Must be in `ALLOWED_SORT`              |
| `order`         | str           | `desc`           | `asc` or `desc` only                   |
| `limit`         | int           | `50`             | 1500                                  |
| `offset`        | int           | `0`              | Pagination                             |
| `active_only`   | bool          | `False`          | Adds `deposit_count > 0` filter        |
| `withdraw_only` | bool          | `False`          | Adds `withdraw_count > 0` filter       |
| `min_winloss`   | float \| None | `None`           | Adds `winloss >= value` filter         |
| `max_winloss`   | float \| None | `None`           | Adds `winloss <= value` filter         |
| `report_date`   | date \| None  | `None`           | Defaults to today                      |

### Response Shape

```json
{
  "data": [ ...member rows... ],
  "snapshot": { "id": 135, "site": "grs", "report_date": "...", "record_count": 130, "scraped_at": "..." },
  "total": 130
}
```

Every row includes a computed `wd_dp_ratio` field (`ABS(withdraw_amount) / deposit_amount`).

---

## Service Layer  Daily Report (`app/services/daily_report.py`)

Reads from `daily_winloss` table. Each row is independently scraped per day.

- **Running Today** = raw latest scraped row for today (no subtraction/calculation)
- **MTD** = `DISTINCT ON (date) ORDER BY scraped_at DESC` per day, then `SUM` across all days this month

### Wrong 

```python
# DO NOT sum all rows  will double-count re-scraped days
rows = await conn.fetch("SELECT SUM(deposit_amount) FROM daily_winloss WHERE ...")
```

### Correct 

```python
# Get latest row per day, then sum
"""
SELECT SUM(deposit_amount) FROM (
    SELECT DISTINCT ON (date) deposit_amount
    FROM daily_winloss
    WHERE site = $1 AND date >= date_trunc('month', $2::date)
    ORDER BY date, scraped_at DESC
) sub
"""
```

---

## Router (`app/routers/member_report.py`)

All query params use Pydantic `Query()` with `enum=` for Swagger dropdowns.
Do **not** use `example=` (deprecated in FastAPI)  use `examples=` if needed.

---

## Endpoints Summary

| Method | Path                                    | Description                                    |
| ------ | --------------------------------------- | ---------------------------------------------- |
| `GET`  | `/api/grs/member-report/top`            | Top members, sortable + paginated              |
| `GET`  | `/api/grs/member-report/summary`        | Aggregate totals for today                     |
| `GET`  | `/api/grs/member-report/snapshots`      | Recent snapshots + age in minutes              |
| `GET`  | `/api/grs/member-report/member/{id}`    | Single member from latest snapshot             |
| `GET`  | `/api/grs/daily-report/summary`         | Running Today + MTD metrics from daily_winloss |
| `GET`  | `/api/grs/daily-report/history`         | Per-day rows for charting/history              |
| `GET`  | `/dashboard`                            | HTML dashboard (not in OpenAPI schema)         |

---

## Frontend Architecture (`static/js/`)

The dashboard is a mobile-first SPA with 6 tabs served from a single HTML file.
All JS is split into ES modules  **no bundler, no build step**.

### Static file URL rule

The page lives at `/dashboard` (served by FastAPI). All JS imports must use
**absolute paths from root** to avoid resolution errors:

```html
<!-- Correct -->
<script type="module" src="/static/js/app.js"></script>

<!-- Wrong  resolves to /js/app.js (404) -->
<script type="module" src="js/app.js"></script>
```

### `static/js/utils.js`

Pure helper functions  no DOM access except inside template strings.

| Export         | Purpose                                               |
| -------------- | ----------------------------------------------------- |
| `fmt`          | Format number with 2 decimal places                   |
| `fmtI`         | Format integer with locale commas                     |
| `fmtR`         | Format ratio to 4 decimal places                      |
| `fmtWinloss`   | Format winloss as `+1,234.00` / `-1,234.00`        |
| `winlossColor` | Tailwind class: green/red/slate based on sign         |
| `ratioColor`   | Tailwind class: orange/yellow/slate based on ratio    |
| `rowBg`        | Alternating row background classes                    |
| `rankStyle`    | Rank cell text style for positions 14+               |
| `rankBadgeCls` | Badge background for positions 14+                   |
| `cell`         | Player card stat cell HTML                            |
| `spinnerRow`   | Full-width loading spinner `<tr>`                     |
| `errorRow`     | Full-width error `<tr>`                               |
| `snapMetaHtml` | "Last updated  LIVE  Snapshot #  N records  Xm ago" HTML |

### `static/js/api.js`

```js
export const BASE       = "http://localhost:8000/api/grs/member-report";
export const BASE_DAILY = "http://localhost:8000/api/grs/daily-report";

// Fetches BASE/top?{params}, throws on non-OK
export async function apiFetch(params)

// Generic table loader. silent=true skips the loading spinner (background refresh).
// Returns snapshot.report_date string or null.
export async function loadTableView(tbodyId, cols, apiParams, rowMapper, metaId, silent)
```

### `static/js/tabs/*.js`

Each tab exports a single async function `load{Tab}(silent = false)` that:
1. Shows spinner (unless `silent`)
2. Fetches data via `apiFetch` or `loadTableView`
3. Renders HTML into the DOM
4. Returns `snapshot.report_date` (string or null) for staleness tracking in `app.js`

### `static/js/app.js`

Manages routing, caching, and auto-refresh.

**Caching behaviour:**

| Scenario                              | Spinner? | Fetch?           |
| ------------------------------------- | -------- | ---------------- |
| First visit to a tab                  | yes      | yes              |
| Switch back to fresh tab              | no       | no (show DOM)    |
| Switch back to stale tab (prev. day)  | no       | yes, silent      |
| 60 s elapsed on current tab           | no       | yes, silent      |
| Manual refresh button                 | yes      | yes              |

**Auto-refresh:** `setInterval` checks every 15 s; fires silent refetch only if
 60 s have elapsed since `lastFetchedAt[tabName]`.

---

## Dashboard Tabs & Queries

| Tab         | Query                                                                            | Notes                               |
| ----------- | -------------------------------------------------------------------------------- | ----------------------------------- |
| Winners     | `sort_by=winloss&order=desc&limit=20&min_winloss=0.01`                           | Excludes players with winloss  0   |
| Losers      | `sort_by=winloss&order=asc&limit=20&max_winloss=-0.01`                           | Excludes players with winloss  0   |
| Deposits    | `sort_by=deposit_amount&order=desc&limit=20&active_only=true`                    | Excludes zero-deposit players       |
| Withdrawals | `sort_by=withdraw_amount&order=asc&limit=20&withdraw_only=true`                  | `asc` because withdrawals negative  |
| Players     | `sort_by=deposit_amount&order=desc&limit=50&active_only=true&withdraw_only=true` | Card grid with PNL                  |
| Reports     | `GET /daily-report/summary` + `sort_by=winloss&order=desc&min_winloss=0&limit=3` | Running Today/MTD + Top 3 winners   |

> **Withdrawal sort note:** `withdraw_amount` is stored as a negative number.
> `order=asc` sorts most-negative first = highest withdrawal amount first.
> Always use `ABS(withdraw_amount)` when displaying the value.

---

## HTTP Status Codes

| Code  | When                                   |
| ----- | -------------------------------------- |
| `200` | Success                                |
| `400` | Invalid `sort_by` or `order` param     |
| `404` | Member ID not found in latest snapshot |
| `503` | No complete snapshot exists yet        |
| `500` | Unexpected DB error                    |

---

## Key Rules (Always Follow)

1. **Always filter by `status = 'complete'`**  never query `member_report` without resolving a complete `snapshot_id` first.
2. **Never accept raw SQL sort columns from the user**  always validate against `ALLOWED_SORT`.
3. **Use `_SORT_EXPR` for computed sorts**  never interpolate computed expressions from user input.
4. **Withdrawals are negative in the DB**  always use `ABS(withdraw_amount)` when computing ratios or displaying withdrawal figures.
5. **One pool, shared**  create once in `lifespan`, inject via `get_pool()`. Never create a new pool per request.
6. **Return `503` not empty array** when no snapshot is available  helps frontend distinguish "no data yet" from "truly empty result set".
7. **`numeric` columns from asyncpg are `Decimal`**  cast to `float()` in service layer or let Pydantic handle via `Decimal` field type.
8. **No writes**  this service is strictly read-only. Never `INSERT`, `UPDATE`, or `DELETE`.
9. **No `example=` in `Query()`**  use `enum=` for dropdowns; `example=` is deprecated in current FastAPI.
10. **Daily winloss MTD**  never `SUM` all rows; use `DISTINCT ON (date) ORDER BY scraped_at DESC` per day first, then aggregate.
11. **Frontend static paths**  always use absolute paths (`/static/js/...`), not relative; the page is served at `/dashboard`, not a directory.
12. **Frontend silent refresh**  pass `silent=true` to tab loaders for background auto-refresh; never show a spinner if the tab already has data rendered.

---

## Running the Service

```powershell
# Create and activate virtual environment (first time only)
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Development (auto-reload)
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Without activating venv
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Production
.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4
```

- Interactive API docs: `http://localhost:8000/docs`
- Dashboard: `http://localhost:8000/dashboard`

---

## Related Services

- **Node.js Scraper** (`yume-scraper`)  writes data every 2 minutes; see `GRS_MEMBER_REPORT_API.md` for the full snapshot design.
- **Database**  `grs_scraper_dev` on `localhost:5432`.
  - `member_report_snapshots`  snapshot metadata and status
  - `member_report`  per-member rows linked to a snapshot
  - `daily_winloss`  per-day aggregated metrics (re-scraped; always use latest row per day)
