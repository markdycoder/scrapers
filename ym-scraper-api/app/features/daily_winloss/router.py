from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import build_service_dependency
from app.features.daily_winloss.schemas import (
    DailyWinlossListResponse,
    DailyWinlossLookupQuery,
    DailyWinlossRecord,
    DailyWinlossSummary,
    DailyWinlossSummaryQuery,
    LatestDailyWinlossQuery,
    ListDailyWinlossQuery,
)
from app.features.daily_winloss.service import DailyWinlossService


get_daily_winloss_service = build_service_dependency("daily_winloss")
router = APIRouter(prefix="/daily-winloss", tags=["daily-winloss"])


def build_list_query(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    currency: str | None = Query(default=None, min_length=1, max_length=10),
    latest_only: bool = Query(default=True),
    limit: int | None = Query(default=None, ge=1),
    offset: int = Query(default=0, ge=0),
    include_raw: bool = Query(default=False),
) -> ListDailyWinlossQuery:
    return ListDailyWinlossQuery(
        start_date=start_date,
        end_date=end_date,
        currency=currency,
        latest_only=latest_only,
        limit=limit,
        offset=offset,
        include_raw=include_raw,
    )


def build_summary_query(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    currency: str | None = Query(default=None, min_length=1, max_length=10),
    latest_only: bool = Query(default=True),
) -> DailyWinlossSummaryQuery:
    return DailyWinlossSummaryQuery(
        start_date=start_date,
        end_date=end_date,
        currency=currency,
        latest_only=latest_only,
    )


def build_latest_query(
    currency: str | None = Query(default=None, min_length=1, max_length=10),
    include_raw: bool = Query(default=False),
) -> LatestDailyWinlossQuery:
    return LatestDailyWinlossQuery(currency=currency, include_raw=include_raw)


def build_lookup_query(
    report_date: date,
    currency: str | None = Query(default=None, min_length=1, max_length=10),
    include_raw: bool = Query(default=False),
) -> DailyWinlossLookupQuery:
    return DailyWinlossLookupQuery(
        report_date=report_date,
        currency=currency,
        include_raw=include_raw,
    )


@router.get("", response_model=DailyWinlossListResponse)
async def list_daily_winloss(
    query: Annotated[ListDailyWinlossQuery, Depends(build_list_query)],
    service: Annotated[DailyWinlossService, Depends(get_daily_winloss_service)],
) -> DailyWinlossListResponse:
    return await service.list_records(query)


@router.get("/latest", response_model=DailyWinlossRecord)
async def get_latest_daily_winloss(
    query: Annotated[LatestDailyWinlossQuery, Depends(build_latest_query)],
    service: Annotated[DailyWinlossService, Depends(get_daily_winloss_service)],
) -> DailyWinlossRecord:
    return await service.get_latest_record(query)


@router.get("/summary", response_model=DailyWinlossSummary)
async def get_daily_winloss_summary(
    query: Annotated[DailyWinlossSummaryQuery, Depends(build_summary_query)],
    service: Annotated[DailyWinlossService, Depends(get_daily_winloss_service)],
) -> DailyWinlossSummary:
    return await service.get_summary(query)


@router.get("/{report_date}", response_model=DailyWinlossRecord)
async def get_daily_winloss_by_date(
    query: Annotated[DailyWinlossLookupQuery, Depends(build_lookup_query)],
    service: Annotated[DailyWinlossService, Depends(get_daily_winloss_service)],
) -> DailyWinlossRecord:
    return await service.get_record_by_date(query)