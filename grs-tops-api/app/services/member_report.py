import asyncpg
from datetime import date


ALLOWED_SORT = frozenset({
    "deposit_amount",
    "withdraw_amount",
    "stake",
    "winloss",
    "bonus_amount",
    "rebate_amount",
    "wd_dp_ratio",
})

# Computed SQL expressions for special sort keys (internal map — never raw user input)
# ABS(withdraw_amount) is used because withdrawals are stored as negative values in the DB.
_SORT_EXPR: dict[str, str] = {
    "wd_dp_ratio": "ABS(withdraw_amount) / NULLIF(deposit_amount, 0)",
}


async def get_latest_snapshot_id(
    conn: asyncpg.Connection,
    site: str = "grs",
    report_date: date | None = None,
) -> int | None:
    """
    Returns the id of the latest complete snapshot for the given site and date.
    Defaults to today. Returns None if no complete snapshot exists.
    """
    target_date = report_date or date.today()
    row = await conn.fetchrow(
        """
        SELECT id
        FROM member_report_snapshots
        WHERE site = $1
          AND report_date = $2
          AND status = 'complete'
        ORDER BY scraped_at DESC
        LIMIT 1
        """,
        site,
        target_date,
    )
    return row["id"] if row else None


async def get_snapshot_meta(
    conn: asyncpg.Connection,
    snapshot_id: int,
) -> dict | None:
    row = await conn.fetchrow(
        """
        SELECT id, site, report_date, record_count, scraped_at
        FROM member_report_snapshots
        WHERE id = $1
        """,
        snapshot_id,
    )
    if not row:
        return None
    return {
        "id": row["id"],
        "site": row["site"],
        "report_date": row["report_date"].isoformat(),
        "record_count": row["record_count"],
        "scraped_at": row["scraped_at"].isoformat(),
    }


async def get_top_members(
    conn: asyncpg.Connection,
    site: str = "grs",
    sort_by: str = "deposit_amount",
    order: str = "desc",
    limit: int = 50,
    offset: int = 0,
    report_date: date | None = None,
    active_only: bool = False,
    min_winloss: float | None = None,
    max_winloss: float | None = None,
    withdraw_only: bool = False,
) -> dict:
    if sort_by not in ALLOWED_SORT:
        raise ValueError(f"Invalid sort_by '{sort_by}'. Allowed: {sorted(ALLOWED_SORT)}")
    if order not in ("asc", "desc"):
        raise ValueError("order must be 'asc' or 'desc'")

    snapshot_id = await get_latest_snapshot_id(conn, site, report_date)
    if snapshot_id is None:
        return {"data": [], "snapshot": None, "total": 0}

    snapshot = await get_snapshot_meta(conn, snapshot_id)

    # Build WHERE clause dynamically
    params: list = [snapshot_id]
    filters = ["snapshot_id = $1"]

    if active_only:
        filters.append("deposit_count > 0")
    if withdraw_only:
        filters.append("withdraw_count > 0")
    # For wd_dp_ratio, only include members who have actually withdrawn;
    # without this, members with 0 withdrawals float to top (ratio = 0 > negatives).
    if sort_by == "wd_dp_ratio":
        filters.append("withdraw_count > 0")
    if min_winloss is not None:
        params.append(float(min_winloss))
        filters.append(f"winloss >= ${len(params)}")
    if max_winloss is not None:
        params.append(float(max_winloss))
        filters.append(f"winloss <= ${len(params)}")

    where_clause = " AND ".join(filters)

    params.append(limit)
    params.append(offset)
    n = len(params)
    limit_ph  = f"${n - 1}"
    offset_ph = f"${n}"

    # Resolve sort expression (computed columns use SQL expression, others use column name)
    sort_expr = _SORT_EXPR.get(sort_by, sort_by)

    rows = await conn.fetch(
        f"""
        SELECT
            member_id, username, email, vip_level, currency,
            deposit_count,  deposit_amount,
            withdraw_count, withdraw_amount,
            bonus_count,    bonus_amount,
            rebate_count,   rebate_amount,
            stake, winloss,
            register, lastlogin, lastdeposit,
            ABS(withdraw_amount) / NULLIF(deposit_amount, 0) AS wd_dp_ratio
        FROM member_report
        WHERE {where_clause}
        ORDER BY {sort_expr} {order} NULLS LAST
        LIMIT {limit_ph} OFFSET {offset_ph}
        """,
        *params,
    )

    # Recount total when filters reduce the result set
    total = snapshot["record_count"]
    if active_only or withdraw_only or min_winloss is not None or max_winloss is not None or sort_by == "wd_dp_ratio":
        count_params: list = [snapshot_id]
        count_filters = ["snapshot_id = $1"]
        if active_only:
            count_filters.append("deposit_count > 0")
        if withdraw_only:
            count_filters.append("withdraw_count > 0")
        if sort_by == "wd_dp_ratio":
            count_filters.append("withdraw_count > 0")
        if min_winloss is not None:
            count_params.append(float(min_winloss))
            count_filters.append(f"winloss >= ${len(count_params)}")
        if max_winloss is not None:
            count_params.append(float(max_winloss))
            count_filters.append(f"winloss <= ${len(count_params)}")
        count_row = await conn.fetchrow(
            f"SELECT COUNT(*) AS cnt FROM member_report WHERE {' AND '.join(count_filters)}",
            *count_params,
        )
        total = count_row["cnt"]

    return {
        "data": [dict(r) for r in rows],
        "snapshot": snapshot,
        "total": total,
    }


async def get_member(
    conn: asyncpg.Connection,
    member_id: int,
    site: str = "grs",
    report_date: date | None = None,
) -> dict | None:
    snapshot_id = await get_latest_snapshot_id(conn, site, report_date)
    if snapshot_id is None:
        return None

    row = await conn.fetchrow(
        """
        SELECT
            member_id, username, email, vip_level, currency,
            deposit_count,  deposit_amount,
            withdraw_count, withdraw_amount,
            bonus_count,    bonus_amount,
            rebate_count,   rebate_amount,
            stake, winloss,
            register, lastlogin, lastdeposit
        FROM member_report
        WHERE snapshot_id = $1 AND member_id = $2
        """,
        snapshot_id,
        member_id,
    )
    return dict(row) if row else None


async def get_summary(
    conn: asyncpg.Connection,
    site: str = "grs",
    report_date: date | None = None,
) -> dict | None:
    snapshot_id = await get_latest_snapshot_id(conn, site, report_date)
    if snapshot_id is None:
        return None

    snapshot = await get_snapshot_meta(conn, snapshot_id)

    row = await conn.fetchrow(
        """
        SELECT
            COUNT(*)                    AS total_members,
            SUM(deposit_amount)         AS total_deposit,
            SUM(withdraw_amount)        AS total_withdraw,
            SUM(stake)                  AS total_stake,
            SUM(winloss)                AS total_winloss,
            SUM(bonus_amount)           AS total_bonus,
            SUM(rebate_amount)          AS total_rebate
        FROM member_report
        WHERE snapshot_id = $1
        """,
        snapshot_id,
    )

    return {
        "snapshot": snapshot,
        "totals": {
            "total_members":  row["total_members"],
            "total_deposit":  float(row["total_deposit"]  or 0),
            "total_withdraw": float(row["total_withdraw"] or 0),
            "total_stake":    float(row["total_stake"]    or 0),
            "total_winloss":  float(row["total_winloss"]  or 0),
            "total_bonus":    float(row["total_bonus"]    or 0),
            "total_rebate":   float(row["total_rebate"]   or 0),
        },
    }


async def list_snapshots(
    conn: asyncpg.Connection,
    site: str = "grs",
    limit: int = 5,
) -> list[dict]:
    rows = await conn.fetch(
        """
        SELECT
            id, status, record_count, scraped_at,
            EXTRACT(EPOCH FROM (NOW() - scraped_at)) / 60 AS age_minutes
        FROM member_report_snapshots
        WHERE site = $1
          AND report_date = CURRENT_DATE
        ORDER BY scraped_at DESC
        LIMIT $2
        """,
        site,
        limit,
    )
    return [
        {
            "id":           r["id"],
            "status":       r["status"],
            "record_count": r["record_count"],
            "scraped_at":   r["scraped_at"].isoformat(),
            "age_minutes":  round(float(r["age_minutes"]), 1),
        }
        for r in rows
    ]
