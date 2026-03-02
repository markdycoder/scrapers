# GRS Member Report API — Copilot Instructions

## Purpose

This service is a **read-only Python FastAPI** microservice that exposes member
report data scraped from `grs.nigaxo.com`. Data is written by a separate Node.js
scraper service into a PostgreSQL database. This service only reads from it.

---

## Tech Stack

- **Python 3.11+**
- **FastAPI** — async web framework
- **asyncpg** — async PostgreSQL driver (never use `psycopg2` here; always `asyncpg`)
- **Pydantic v2** — request/response models and validation
- **python-dotenv** — environment variable loading
- **uvicorn** — ASGI server
- **aiofiles** — required for FastAPI `StaticFiles` mounting

---

## Critical Rule: Always Read Only `status = 'complete'` Snapshots

The database uses a **snapshot pattern** to prevent partial/stale reads.

The Node.js scraper inserts thousands of rows per run. During insertion the
snapshot has `status = 'writing'`. Only when all rows are committed does it
flip to `status = 'complete'`. A failed run is marked `status = 'failed'`.

**NEVER query `member_report` directly without filtering through a complete snapshot.**

### Wrong ❌

```python
# DO NOT do this — may return rows from an incomplete write
rows = await conn.fetch("SELECT * FROM member_report ORDER BY deposit_amount DESC")
```

### Correct ✅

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
├── .github/
│   └── copilot-instructions.md    ← this file
├── app/
│   ├── main.py                    ← FastAPI app, lifespan, router + static mount
│   ├── database.py                ← asyncpg pool setup + teardown
│   ├── models.py                  ← Pydantic response models
│   ├── routers/
│   │   └── member_report.py       ← all /member-report endpoints
│   └── services/
│       └── member_report.py       ← DB query logic (no FastAPI imports here)
├── static/
│   └── dashboard.html             ← single-page dashboard (all 4 report tables)
├── docs/
│   └── report-queries.md          ← dashboard query reference
├── .env                           ← local credentials (git-ignored)
├── .gitignore
├── requirements.txt
└── README.md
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
- Router mounted at `/api/grs/member-report`
- Static files served from `/static/` (dashboard at `/dashboard`)

```python
app.include_router(member_report.router, prefix="/api/grs/member-report")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

@app.get("/dashboard", include_in_schema=False)
async def dashboard():
    return FileResponse(STATIC_DIR / "dashboard.html")
```

---

## Service Layer (`app/services/member_report.py`)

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
  negative numbers** in the database. Without `ABS()`, sorting DESC would place
  members with zero withdrawals above those with large withdrawals.
- When `sort_by == "wd_dp_ratio"`, always auto-apply `withdraw_count > 0` filter
  to exclude members who have never withdrawn.

### `get_top_members` Parameters

| Param         | Type          | Default          | Notes                           |
| ------------- | ------------- | ---------------- | ------------------------------- |
| `sort_by`     | str           | `deposit_amount` | Must be in `ALLOWED_SORT`       |
| `order`       | str           | `desc`           | `asc` or `desc` only            |
| `limit`       | int           | `50`             | 1–500                           |
| `offset`      | int           | `0`              | Pagination                      |
| `active_only` | bool          | `False`          | Adds `deposit_count > 0` filter |
| `min_winloss` | float \| None | `None`           | Adds `winloss >= value` filter  |
| `report_date` | date \| None  | `None`           | Defaults to today               |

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

## Router (`app/routers/member_report.py`)

All query params use Pydantic `Query()` with `enum=` for Swagger dropdowns.
Do **not** use `example=` (deprecated in FastAPI) — use `examples=` if needed.

---

## Endpoints Summary

| Method | Path                                 | Description                            |
| ------ | ------------------------------------ | -------------------------------------- |
| `GET`  | `/api/grs/member-report/top`         | Top members, sortable + paginated      |
| `GET`  | `/api/grs/member-report/summary`     | Aggregate totals for today             |
| `GET`  | `/api/grs/member-report/snapshots`   | Recent snapshots + age in minutes      |
| `GET`  | `/api/grs/member-report/member/{id}` | Single member from latest snapshot     |
| `GET`  | `/dashboard`                         | HTML dashboard (not in OpenAPI schema) |

### Dashboard Report Queries

| Table | Purpose                               | Query                                                      |
| ----- | ------------------------------------- | ---------------------------------------------------------- |
| 1     | Top WD/DP ratio — active players      | `sort_by=wd_dp_ratio&order=desc&active_only=true&limit=20` |
| 2     | Top winners by WinLoss                | `sort_by=winloss&order=desc&limit=20`                      |
| 3     | Top losers by WinLoss                 | `sort_by=winloss&order=asc&limit=20`                       |
| 4     | Top 3 positive WinLoss (winners only) | `sort_by=winloss&order=desc&min_winloss=0&limit=3`         |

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

1. **Always filter by `status = 'complete'`** — never query `member_report` without resolving a complete `snapshot_id` first.
2. **Never accept raw SQL sort columns from the user** — always validate against `ALLOWED_SORT`.
3. **Use `_SORT_EXPR` for computed sorts** — never interpolate computed expressions from user input.
4. **Withdrawals are negative in the DB** — always use `ABS(withdraw_amount)` when computing ratios or displaying withdrawal figures.
5. **One pool, shared** — create once in `lifespan`, inject via `get_pool()`. Never create a new pool per request.
6. **Return `503` not empty array** when no snapshot is available — helps frontend distinguish "no data yet" from "truly empty result set".
7. **`numeric` columns from asyncpg are `Decimal`** — cast to `float()` in service layer or let Pydantic handle via `Decimal` field type.
8. **No writes** — this service is strictly read-only. Never `INSERT`, `UPDATE`, or `DELETE`.
9. **No `example=` in `Query()`** — use `enum=` for dropdowns; `example=` is deprecated in current FastAPI.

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

- **Node.js Scraper** (`yume-scraper`) — writes data every 2 minutes; see `GRS_MEMBER_REPORT_API.md` for the full snapshot design.
- **Database** — `grs_scraper_dev` on `localhost:5432`.
  - `member_report_snapshots` — snapshot metadata and status
  - `member_report` — per-member rows linked to a snapshot
