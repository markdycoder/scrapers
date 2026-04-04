from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from pydantic import Field

from app.schemas.common import ApiSchema, PaginatedResponse


@dataclass(frozen=True)
class DailyWinlossFilters:
    start_date: date | None = None
    end_date: date | None = None
    currency: str | None = None
    latest_only: bool = True


@dataclass(frozen=True)
class ListDailyWinlossQuery(DailyWinlossFilters):
    limit: int | None = None
    offset: int = 0
    include_raw: bool = False


@dataclass(frozen=True)
class LatestDailyWinlossQuery:
    currency: str | None = None
    include_raw: bool = False


@dataclass(frozen=True)
class DailyWinlossSummaryQuery(DailyWinlossFilters):
    pass


@dataclass(frozen=True)
class DailyWinlossLookupQuery:
    report_date: date
    currency: str | None = None
    include_raw: bool = False


class DailyWinlossRecord(ApiSchema):
    id: int
    date: date
    currency: str
    register_count: int = Field(validation_alias="register", serialization_alias="register")
    active: int
    online: int
    deposit: Decimal
    withdraw: Decimal
    bonus: Decimal
    turnover: Decimal
    winloss: Decimal
    ngr: Decimal
    turnover_demo: Decimal
    winloss_demo: Decimal
    status: str | None
    firstdep: str | None
    raw_data: dict[str, Any] | list[Any] | None = None
    created_at: datetime
    updated_at: datetime
    scraped_at: datetime


class DailyWinlossListResponse(PaginatedResponse[DailyWinlossRecord]):
    latest_only: bool


class DailyWinlossSummary(ApiSchema):
    date_from: date | None
    date_to: date | None
    total_records: int
    register_count: int = Field(validation_alias="register", serialization_alias="register")
    active: int
    online: int
    deposit: Decimal
    withdraw: Decimal
    bonus: Decimal
    turnover: Decimal
    winloss: Decimal
    ngr: Decimal
    turnover_demo: Decimal
    winloss_demo: Decimal
    latest_scraped_at: datetime | None
    latest_only: bool
    currency: str | None