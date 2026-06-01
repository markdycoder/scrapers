# GRS Member Report API

A read-only Python FastAPI microservice that exposes member report data scraped from `grs.nigaxo.com`. Data is written by a separate Node.js scraper service into a PostgreSQL database. This service only reads from it.

---

## Tech Stack

| Package           | Purpose                                |
| ----------------- | -------------------------------------- |
| **FastAPI**       | Async web framework                    |
| **asyncpg**       | Async PostgreSQL driver                |
| **Pydantic v2**   | Request/response models and validation |
| **python-dotenv** | Environment variable loading           |
| **uvicorn**       | ASGI server                            |

---

## Project Structure

```
grs-backend-api/
├── app/
│   ├── main.py                  ← FastAPI app, lifespan, router registration
│   ├── database.py              ← asyncpg pool setup + teardown
│   ├── models.py                ← Pydantic response models
│   ├── routers/
│   │   └── member_report.py     ← all /member-report endpoints
│   └── services/
│       └── member_report.py     ← DB query logic (no FastAPI imports here)
├── .env                         ← environment variables (not committed)
├── requirements.txt
└── README.md
```

---

## Setup

### 1. Create and activate virtual environment

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
```

### 2. Install dependencies

```powershell
pip install -r requirements.txt
```

### 3. Configure environment variables

Copy the example values below into `.env` and fill in your actual database credentials:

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

## Running the Server

### Development (with auto-reload)

**Option A — activate venv first, then run:**

```powershell
.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

**Option B — run directly without activating:**

```powershell
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Production (multi-worker)

```powershell
.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4
```

Interactive API docs are available at: `http://localhost:8000/docs`

---

## API Endpoints

| Method | Path                                 | Description                        |
| ------ | ------------------------------------ | ---------------------------------- |
| `GET`  | `/api/grs/member-report/top`         | Top members, sortable + paginated  |
| `GET`  | `/api/grs/member-report/summary`     | Aggregate totals for today         |
| `GET`  | `/api/grs/member-report/snapshots`   | Recent snapshots + age in minutes  |
| `GET`  | `/api/grs/member-report/member/{id}` | Single member from latest snapshot |

### `/top` Query Parameters

| Param     | Default          | Options                                                                                  |
| --------- | ---------------- | ---------------------------------------------------------------------------------------- |
| `sort_by` | `deposit_amount` | `deposit_amount`, `withdraw_amount`, `stake`, `winloss`, `bonus_amount`, `rebate_amount` |
| `order`   | `desc`           | `asc`, `desc`                                                                            |
| `limit`   | `50`             | 1–500                                                                                    |
| `offset`  | `0`              | For pagination                                                                           |
| `site`    | `grs`            | `grs`, `yume`, `psm`                                                                     |

### HTTP Status Codes

| Code  | When                                                 |
| ----- | ---------------------------------------------------- |
| `200` | Success                                              |
| `400` | Invalid `sort_by` or `order` param                   |
| `404` | Member ID not found in latest snapshot               |
| `503` | No complete snapshot exists yet (scraper hasn't run) |
| `500` | Unexpected DB error                                  |

---

## Snapshot Pattern

The database uses a **snapshot pattern** to prevent partial/stale reads.

The Node.js scraper inserts rows under a snapshot with `status = 'writing'`. Only when all rows are committed does it flip to `status = 'complete'`. This API **always resolves the latest `complete` snapshot first** before querying `member_report` — never querying it directly without a `snapshot_id` filter.

---

## Related Services

- **Node.js Scraper** — writes data every 2 minutes into `grs_scraper_dev`
- **Database** — PostgreSQL on `localhost:5432`
  - `member_report_snapshots` — snapshot metadata and status
  - `member_report` — per-member rows linked to a snapshot
