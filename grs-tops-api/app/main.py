from contextlib import asynccontextmanager
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from app.database import init_pool, close_pool
from app.routers import member_report, daily_report

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_pool()
    yield
    await close_pool()


app = FastAPI(
    title="GRS Member Report API",
    version="1.0.0",
    lifespan=lifespan,
)

app.include_router(member_report.router, prefix="/api/grs/member-report")
app.include_router(daily_report.router,  prefix="/api/grs/daily-report")

# Serve static dashboard
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/dashboard", include_in_schema=False)
async def dashboard():
    return FileResponse(STATIC_DIR / "dashboard.html")
