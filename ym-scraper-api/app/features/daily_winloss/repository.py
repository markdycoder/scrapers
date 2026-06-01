from __future__ import annotations

from datetime import date
from typing import Any

from app.db.client import DatabaseClient


SELECT_COLUMNS = """
    id,
    date,
    currency,
    register,
    active,
    online,
    deposit,
    withdraw,
    bonus,
    turnover,
    winloss,
    ngr,
    turnover_demo,
    winloss_demo,
    status,
    firstdep,
    raw_data,
    created_at,
    updated_at,
    scraped_at
"""

ROW_NUMBER_SQL = """
    ROW_NUMBER() OVER (
        PARTITION BY date, currency
        ORDER BY scraped_at DESC, id DESC
    ) AS row_num
"""


class DailyWinlossRepository:
    def __init__(self, database: DatabaseClient) -> None:
        self.database = database

    async def list_records(
        self,
        *,
        start_date: date | None,
        end_date: date | None,
        currency: str | None,
        latest_only: bool,
        limit: int,
        offset: int,
    ) -> tuple[int, list[dict[str, Any]]]:
        filters_sql, params = self._build_filters(
            start_date=start_date,
            end_date=end_date,
            currency=currency,
        )
        row_filter = "row_num = 1" if latest_only else "TRUE"
        ranked_cte = self._build_ranked_cte(filters_sql)

        count_query = f"""
            {ranked_cte}
            SELECT COUNT(*)
            FROM ranked
            WHERE {row_filter}
        """

        data_query = f"""
            {ranked_cte}
            SELECT {SELECT_COLUMNS}
            FROM ranked
            WHERE {row_filter}
            ORDER BY date DESC, scraped_at DESC, id DESC
            LIMIT ${len(params) + 1}
            OFFSET ${len(params) + 2}
        """

        total = await self.database.fetch_value(count_query, *params)
        rows = await self.database.fetch_all(data_query, *params, limit, offset)
        return int(total or 0), rows

    async def get_latest_record(
        self,
        *,
        currency: str | None,
    ) -> dict[str, Any] | None:
        filters_sql, params = self._build_filters(currency=currency)
        query = f"""
            {self._build_ranked_cte(filters_sql)}
            SELECT {SELECT_COLUMNS}
            FROM ranked
            WHERE row_num = 1
            ORDER BY date DESC, scraped_at DESC, id DESC
            LIMIT 1
        """
        return await self.database.fetch_one(query, *params)

    async def get_record_by_date(
        self,
        *,
        report_date: date,
        currency: str | None,
    ) -> dict[str, Any] | None:
        filters_sql, params = self._build_filters(
            start_date=report_date,
            end_date=report_date,
            currency=currency,
        )
        query = f"""
            {self._build_ranked_cte(filters_sql)}
            SELECT {SELECT_COLUMNS}
            FROM ranked
            WHERE row_num = 1
            ORDER BY scraped_at DESC, id DESC
            LIMIT 1
        """
        return await self.database.fetch_one(query, *params)

    async def get_summary(
        self,
        *,
        start_date: date | None,
        end_date: date | None,
        currency: str | None,
        latest_only: bool,
    ) -> dict[str, Any]:
        filters_sql, params = self._build_filters(
            start_date=start_date,
            end_date=end_date,
            currency=currency,
        )
        row_filter = "row_num = 1" if latest_only else "TRUE"
        query = f"""
            {self._build_ranked_cte(filters_sql)}
            , filtered AS (
                SELECT *
                FROM ranked
                WHERE {row_filter}
            )
            SELECT
                MIN(date) AS date_from,
                MAX(date) AS date_to,
                COUNT(*) AS total_records,
                COALESCE(SUM(register), 0) AS register,
                COALESCE(SUM(active), 0) AS active,
                COALESCE(SUM(online), 0) AS online,
                COALESCE(SUM(deposit), 0) AS deposit,
                COALESCE(SUM(withdraw), 0) AS withdraw,
                COALESCE(SUM(bonus), 0) AS bonus,
                COALESCE(SUM(turnover), 0) AS turnover,
                COALESCE(SUM(winloss), 0) AS winloss,
                COALESCE(SUM(ngr), 0) AS ngr,
                COALESCE(SUM(turnover_demo), 0) AS turnover_demo,
                COALESCE(SUM(winloss_demo), 0) AS winloss_demo,
                MAX(scraped_at) AS latest_scraped_at
            FROM filtered
        """

        summary = await self.database.fetch_one(query, *params)
        return summary or {
            "date_from": None,
            "date_to": None,
            "total_records": 0,
            "register": 0,
            "active": 0,
            "online": 0,
            "deposit": 0,
            "withdraw": 0,
            "bonus": 0,
            "turnover": 0,
            "winloss": 0,
            "ngr": 0,
            "turnover_demo": 0,
            "winloss_demo": 0,
            "latest_scraped_at": None,
        }

    @staticmethod
    def _build_ranked_cte(filters_sql: str) -> str:
        return f"""
            WITH ranked AS (
                SELECT
                    {SELECT_COLUMNS},
                    {ROW_NUMBER_SQL}
                FROM daily_winloss
                WHERE {filters_sql}
            )
        """

    @staticmethod
    def _build_filters(
        *,
        start_date: date | None = None,
        end_date: date | None = None,
        currency: str | None = None,
    ) -> tuple[str, list[Any]]:
        clauses: list[str] = []
        params: list[Any] = []

        if start_date is not None:
            params.append(start_date)
            clauses.append(f"date >= ${len(params)}")
        if end_date is not None:
            params.append(end_date)
            clauses.append(f"date <= ${len(params)}")
        if currency is not None:
            params.append(currency)
            clauses.append(f"currency = ${len(params)}")

        return (" AND ".join(clauses) if clauses else "TRUE"), params