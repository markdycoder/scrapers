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
