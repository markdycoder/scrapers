from fastapi import APIRouter, Query, HTTPException
from app.database import get_pool
from app.services import member_report as member_report_service

router = APIRouter(tags=["Member Report"])


@router.get("/top")
async def top_members(
    sort_by: str = Query(
        default="deposit_amount",
        description=(
            "Column to sort by.\n\n"
            "- `deposit_amount` — total deposits\n"
            "- `withdraw_amount` — total withdrawals\n"
            "- `winloss` — net win/loss (desc = top winners, asc = top losers)\n"
            "- `stake` — turnover / VTO\n"
            "- `bonus_amount` — total bonus received\n"
            "- `rebate_amount` — total rebate received\n"
            "- `wd_dp_ratio` — withdrawal ÷ deposit ratio (highest = withdrew most relative to deposits)"
        ),
        enum=["deposit_amount", "withdraw_amount", "stake", "winloss", "bonus_amount", "rebate_amount", "wd_dp_ratio"],
    ),
    order: str = Query(
        default="desc",
        description="Sort direction: `asc` or `desc`",
        enum=["asc", "desc"],
    ),
    limit:       int            = Query(default=50, ge=1, le=500),
    offset:      int            = Query(default=0, ge=0),
    site:        str            = Query(default="grs", description="Site identifier", enum=["grs", "yume", "psm"]),
    active_only:   bool           = Query(default=False, description="Filter to active players only (deposit_count > 0)"),
    withdraw_only: bool           = Query(default=False, description="Filter to players who have at least one withdrawal (withdraw_count > 0)"),
    min_winloss: float | None     = Query(default=None, description="Only include members with winloss >= this value. Use `0` to get positive winloss (winners) only."),
    max_winloss: float | None     = Query(default=None, description="Only include members with winloss <= this value. Use `-0.01` to get negative winloss (losers) only."),
):
    pool = await get_pool()
    try:
        async with pool.acquire() as conn:
            return await member_report_service.get_top_members(
                conn, site, sort_by, order, limit, offset,
                active_only=active_only,
                withdraw_only=withdraw_only,
                min_winloss=min_winloss,
                max_winloss=max_winloss,
            )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/summary")
async def summary(site: str = Query(default="grs")):
    pool = await get_pool()
    async with pool.acquire() as conn:
        result = await member_report_service.get_summary(conn, site)
    if result is None:
        raise HTTPException(status_code=503, detail="No complete snapshot available yet")
    return result


@router.get("/snapshots")
async def snapshots(site: str = Query(default="grs")):
    pool = await get_pool()
    async with pool.acquire() as conn:
        return await member_report_service.list_snapshots(conn, site)


@router.get("/member/{member_id}")
async def get_member(member_id: int, site: str = Query(default="grs")):
    pool = await get_pool()
    async with pool.acquire() as conn:
        result = await member_report_service.get_member(conn, member_id, site)
    if result is None:
        raise HTTPException(status_code=404, detail=f"Member {member_id} not found in latest snapshot")
    return result
