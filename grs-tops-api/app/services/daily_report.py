import asyncpg
from datetime import date


async def get_daily_report(
    conn: asyncpg.Connection,
    report_date: date | None = None,
) -> dict | None:
    """
    Returns:
      - today   : the latest scraped row for today, raw values, no calculation
      - mtd     : SUM of the latest-scraped-per-day rows for each day in the
                  current month up to report_date
    """
    target_date = report_date or date.today()
    month_start = target_date.replace(day=1)

    # ── Latest scraped row for today ─────────────────────────────────────────
    today_row = await conn.fetchrow(
        """
        SELECT
            date, currency, deposit, withdraw, bonus, turnover,
            winloss, ngr, register, online, active, firstdep, scraped_at,
            COALESCE((raw_data->>'deposit_count')::int,  0) AS deposit_count,
            COALESCE((raw_data->>'withdraw_count')::int, 0) AS withdraw_count,
            COALESCE(raw_data->>'redeposit', '')            AS redeposit
        FROM daily_winloss
        WHERE date = $1
        ORDER BY scraped_at DESC
        LIMIT 1
        """,
        target_date,
    )
    if not today_row:
        return None

    def _float(row, col):
        return float(row[col] or 0)

    def _int(row, col):
        return int(row[col] or 0)

    today_metrics = {
        "deposit_amount":  _float(today_row, "deposit"),
        "deposit_count":   _int(today_row,   "deposit_count"),
        "withdraw_amount": abs(_float(today_row, "withdraw")),
        "withdraw_count":  _int(today_row,   "withdraw_count"),
        "bonus":           _float(today_row, "bonus"),
        "valid_stake":     _float(today_row, "turnover"),
        "winloss":         _float(today_row, "winloss"),
        "ngr":             _float(today_row, "ngr"),
        "register":        _int(today_row,   "register"),
        "online":          _int(today_row,   "online"),
        "active":          _int(today_row,   "active"),
        "firstdep":        today_row["firstdep"]  or "",
        "redeposit":       today_row["redeposit"] or "",
    }

    # ── MTD: latest row per day, then SUM those rows ──────────────────────────
    # DISTINCT ON picks the latest scraped_at per date, then we SUM across days.
    mtd_row = await conn.fetchrow(
        """
        SELECT
            SUM(deposit)                                        AS deposit,
            SUM(ABS(withdraw))                                  AS withdraw,
            SUM(bonus)                                          AS bonus,
            SUM(turnover)                                       AS turnover,
            SUM(winloss)                                        AS winloss,
            SUM(ngr)                                            AS ngr,
            SUM(register)                                       AS register,
            SUM(COALESCE((raw_data->>'deposit_count')::int, 0)) AS deposit_count,
            SUM(COALESCE((raw_data->>'withdraw_count')::int,0)) AS withdraw_count,
            MAX(online)                                         AS online,
            MAX(active)                                         AS active
        FROM (
            SELECT DISTINCT ON (date)
                date, deposit, withdraw, bonus, turnover, winloss, ngr,
                register, online, active, raw_data
            FROM daily_winloss
            WHERE date >= $1 AND date <= $2
            ORDER BY date, scraped_at DESC
        ) latest_per_day
        """,
        month_start,
        target_date,
    )

    def _mfloat(col):
        return float(mtd_row[col] or 0) if mtd_row else 0.0

    def _mint(col):
        return int(mtd_row[col] or 0) if mtd_row else 0

    mtd_metrics = {
        "deposit_amount":  _mfloat("deposit"),
        "deposit_count":   _mint("deposit_count"),
        "withdraw_amount": _mfloat("withdraw"),   # already ABS'd in SQL
        "withdraw_count":  _mint("withdraw_count"),
        "bonus":           _mfloat("bonus"),
        "valid_stake":     _mfloat("turnover"),
        "winloss":         _mfloat("winloss"),
        "ngr":             _mfloat("ngr"),
        "register":        _mint("register"),
        "online":          _mint("online"),
        "active":          _mint("active"),
    }

    return {
        "report_date": target_date.isoformat(),
        "scraped_at":  today_row["scraped_at"].isoformat(),
        "currency":    today_row["currency"],
        "today":       today_metrics,
        "mtd":         mtd_metrics,
    }


async def get_daily_history(
    conn: asyncpg.Connection,
    from_date: date,
    to_date: date,
) -> list[dict]:
    """
    Returns one row per day in the given range, ordered ascending.
    Useful for trend charts.
    """
    rows = await conn.fetch(
        """
        SELECT
            date,
            currency,
            deposit,
            ABS(withdraw)                                                AS withdraw,
            bonus,
            turnover,
            winloss,
            ngr,
            register,
            online,
            active,
            COALESCE((raw_data->>'deposit_count')::int,  0)             AS deposit_count,
            COALESCE((raw_data->>'withdraw_count')::int, 0)             AS withdraw_count,
            scraped_at
        FROM daily_winloss
        WHERE date >= $1
          AND date <= $2
        ORDER BY date ASC
        """,
        from_date,
        to_date,
    )

    return [
        {
            "date":            r["date"].isoformat(),
            "currency":        r["currency"],
            "deposit_amount":  float(r["deposit"] or 0),
            "deposit_count":   int(r["deposit_count"] or 0),
            "withdraw_amount": float(r["withdraw"] or 0),
            "withdraw_count":  int(r["withdraw_count"] or 0),
            "bonus":           float(r["bonus"] or 0),
            "valid_stake":     float(r["turnover"] or 0),
            "winloss":         float(r["winloss"] or 0),
            "ngr":             float(r["ngr"] or 0),
            "register":        int(r["register"] or 0),
            "online":          int(r["online"] or 0),
            "active":          int(r["active"] or 0),
        }
        for r in rows
    ]
