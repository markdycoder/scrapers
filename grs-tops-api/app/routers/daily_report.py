from fastapi import APIRouter, Query, HTTPException
from datetime import date
from app.database import get_pool
from app.services import daily_report as daily_report_service

router = APIRouter(tags=["Daily Report"])


@router.get(
    "/summary",
    summary="Daily report summary — today + MTD",
    description=(
        "Returns all metrics from the `daily_winloss` table for a given date "
        "(default: today) plus month-to-date aggregated totals.\n\n"
        "**Metrics included:** deposit amount & count, withdrawal amount & count, "
        "valid stake (VTO/turnover), win/loss (GGR), NGR, bonus, new registrations, "
        "online players, active players, first deposit info."
    ),
)
async def daily_summary(
    report_date: date | None = Query(
        default=None,
        description="Target date (YYYY-MM-DD). Defaults to today.",
    ),
):
    pool = await get_pool()
    async with pool.acquire() as conn:
        result = await daily_report_service.get_daily_report(conn, report_date)

    if result is None:
        raise HTTPException(
            status_code=503,
            detail="No daily report data available for the requested date.",
        )
    return result


@router.get(
    "/history",
    summary="Daily report history — per-day rows for a date range",
    description=(
        "Returns one aggregated row per day for the given date range, ordered "
        "by date ascending. Useful for trend charts. "
        "Max range: 366 days."
    ),
)
async def daily_history(
    from_date: date = Query(description="Start date (YYYY-MM-DD, inclusive)"),
    to_date:   date = Query(description="End date   (YYYY-MM-DD, inclusive)"),
):
    if to_date < from_date:
        raise HTTPException(status_code=400, detail="to_date must be >= from_date")
    if (to_date - from_date).days > 366:
        raise HTTPException(status_code=400, detail="Date range cannot exceed 366 days")

    pool = await get_pool()
    async with pool.acquire() as conn:
        rows = await daily_report_service.get_daily_history(conn, from_date, to_date)

    return {"data": rows, "count": len(rows)}
