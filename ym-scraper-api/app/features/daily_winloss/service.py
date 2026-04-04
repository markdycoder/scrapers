from __future__ import annotations

from typing import Any, Protocol

from fastapi import HTTPException

from app.core.config import Settings
from app.db.client import DatabaseClient
from app.features.daily_winloss.repository import DailyWinlossRepository
from app.features.daily_winloss.schemas import (
    DailyWinlossFilters,
    DailyWinlossListResponse,
    DailyWinlossLookupQuery,
    DailyWinlossRecord,
    DailyWinlossSummary,
    DailyWinlossSummaryQuery,
    LatestDailyWinlossQuery,
    ListDailyWinlossQuery,
)


class DailyWinlossRepositoryProtocol(Protocol):
    async def list_records(
        self,
        *,
        start_date,
        end_date,
        currency,
        latest_only,
        limit,
        offset,
    ) -> tuple[int, list[dict[str, Any]]]: ...

    async def get_latest_record(self, *, currency) -> dict[str, Any] | None: ...

    async def get_record_by_date(
        self,
        *,
        report_date,
        currency,
    ) -> dict[str, Any] | None: ...

    async def get_summary(
        self,
        *,
        start_date,
        end_date,
        currency,
        latest_only,
    ) -> dict[str, Any]: ...


class DailyWinlossService:
    def __init__(
        self,
        repository: DailyWinlossRepositoryProtocol,
        settings: Settings,
    ) -> None:
        self.repository = repository
        self.settings = settings

    async def list_records(self, query: ListDailyWinlossQuery) -> DailyWinlossListResponse:
        self._validate_date_range(query)

        currency = self._normalize_currency(query.currency)
        effective_limit = min(
            query.limit or self.settings.default_page_size,
            self.settings.max_page_size,
        )

        total, rows = await self.repository.list_records(
            start_date=query.start_date,
            end_date=query.end_date,
            currency=currency,
            latest_only=query.latest_only,
            limit=effective_limit,
            offset=query.offset,
        )

        return DailyWinlossListResponse(
            items=[self._build_record(row, include_raw=query.include_raw) for row in rows],
            total=total,
            limit=effective_limit,
            offset=query.offset,
            latest_only=query.latest_only,
        )

    async def get_latest_record(
        self,
        query: LatestDailyWinlossQuery,
    ) -> DailyWinlossRecord:
        record = await self.repository.get_latest_record(
            currency=self._normalize_currency(query.currency)
        )
        if record is None:
            raise HTTPException(status_code=404, detail="No daily win/loss records found")
        return self._build_record(record, include_raw=query.include_raw)

    async def get_record_by_date(
        self,
        query: DailyWinlossLookupQuery,
    ) -> DailyWinlossRecord:
        record = await self.repository.get_record_by_date(
            report_date=query.report_date,
            currency=self._normalize_currency(query.currency),
        )
        if record is None:
            raise HTTPException(
                status_code=404,
                detail=f"No daily win/loss record found for {query.report_date}",
            )
        return self._build_record(record, include_raw=query.include_raw)

    async def get_summary(self, query: DailyWinlossSummaryQuery) -> DailyWinlossSummary:
        self._validate_date_range(query)

        currency = self._normalize_currency(query.currency)
        summary = await self.repository.get_summary(
            start_date=query.start_date,
            end_date=query.end_date,
            currency=currency,
            latest_only=query.latest_only,
        )

        return DailyWinlossSummary(
            **summary,
            latest_only=query.latest_only,
            currency=currency,
        )

    @staticmethod
    def _validate_date_range(filters: DailyWinlossFilters) -> None:
        if (
            filters.start_date is not None
            and filters.end_date is not None
            and filters.start_date > filters.end_date
        ):
            raise HTTPException(
                status_code=400,
                detail="start_date cannot be after end_date",
            )

    @staticmethod
    def _normalize_currency(currency: str | None) -> str | None:
        if currency is None:
            return None
        normalized = currency.strip().upper()
        return normalized or None

    @staticmethod
    def _build_record(record: dict[str, Any], *, include_raw: bool) -> DailyWinlossRecord:
        payload = dict(record)
        if not include_raw:
            payload["raw_data"] = None
        return DailyWinlossRecord(**payload)


def build_service(database: DatabaseClient, settings: Settings) -> DailyWinlossService:
    repository = DailyWinlossRepository(database)
    return DailyWinlossService(repository, settings)