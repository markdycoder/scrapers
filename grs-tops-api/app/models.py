from pydantic import BaseModel
from datetime import datetime, date
from decimal import Decimal


class SnapshotMeta(BaseModel):
    id: int
    site: str
    report_date: date
    record_count: int | None
    scraped_at: datetime


class MemberRecord(BaseModel):
    member_id: int
    username: str
    email: str | None
    vip_level: str | None
    currency: str
    deposit_count: int
    deposit_amount: Decimal
    withdraw_count: int
    withdraw_amount: Decimal
    bonus_count: int
    bonus_amount: Decimal
    rebate_count: int
    rebate_amount: Decimal
    stake: Decimal
    winloss: Decimal
    register: datetime | None
    lastlogin: datetime | None
    lastdeposit: datetime | None


class TopMembersResponse(BaseModel):
    data: list[MemberRecord]
    snapshot: SnapshotMeta | None
    total: int | None


class DailyMetrics(BaseModel):
    deposit_amount:  float
    deposit_count:   int
    withdraw_amount: float  # always positive (ABS applied in service layer)
    withdraw_count:  int
    bonus:           float
    valid_stake:     float  # turnover / VTO
    winloss:         float  # GGR (negative = house lost money)
    ngr:             float
    register:        int    # new registrations for the period
    online:          int
    active:          int
    # Today-only fields (absent in MTD)
    firstdep:        str | None = None
    redeposit:       str | None = None


class DailyReportResponse(BaseModel):
    report_date: str
    scraped_at:  str
    currency:    str
    today:       DailyMetrics
    mtd:         DailyMetrics


class DailyHistoryRow(BaseModel):
    date:            str
    currency:        str
    deposit_amount:  float
    deposit_count:   int
    withdraw_amount: float
    withdraw_count:  int
    bonus:           float
    valid_stake:     float
    winloss:         float
    ngr:             float
    register:        int
    online:          int
    active:          int


class DailyHistoryResponse(BaseModel):
    data:  list[DailyHistoryRow]
    count: int
