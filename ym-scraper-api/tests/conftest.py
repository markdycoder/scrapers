from datetime import date, datetime, timezone
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from app.core.application import create_app
from app.core.config import Settings
from app.features.daily_winloss.service import DailyWinlossService
from app.services.health import HealthService


def build_record_payload() -> dict:
    timestamp = datetime(2026, 3, 21, 4, 31, tzinfo=timezone.utc)
    return {
        "id": 1,
        "date": date(2026, 3, 21),
        "currency": "PHP",
        "register": 8,
        "active": 26,
        "online": 61,
        "deposit": Decimal("12350.0"),
        "withdraw": Decimal("-2543.0"),
        "bonus": Decimal("0"),
        "turnover": Decimal("18640.4"),
        "winloss": Decimal("-2509.405"),
        "ngr": Decimal("-2509.405"),
        "turnover_demo": Decimal("0"),
        "winloss_demo": Decimal("0"),
        "status": "Pending",
        "firstdep": "2 / 200.00",
        "raw_data": {"redeposit": "26 / 12,150.00"},
        "created_at": timestamp,
        "updated_at": timestamp,
        "scraped_at": timestamp,
    }


def build_summary_payload() -> dict:
    return {
        "date_from": date(2026, 3, 1),
        "date_to": date(2026, 3, 31),
        "total_records": 1,
        "register": 8,
        "active": 26,
        "online": 61,
        "deposit": Decimal("12350.0"),
        "withdraw": Decimal("-2543.0"),
        "bonus": Decimal("0"),
        "turnover": Decimal("18640.4"),
        "winloss": Decimal("-2509.405"),
        "ngr": Decimal("-2509.405"),
        "turnover_demo": Decimal("0"),
        "winloss_demo": Decimal("0"),
        "latest_scraped_at": datetime(2026, 3, 21, 4, 31, tzinfo=timezone.utc),
    }


class FakeDatabase:
    def __init__(self) -> None:
        self.ping_calls = 0

    async def ping(self):
        self.ping_calls += 1
        return 1


class FakeDailyWinlossRepository:
    def __init__(self) -> None:
        self.records = [build_record_payload()]
        self.summary_payload = build_summary_payload()
        self.list_calls: list[dict] = []
        self.latest_calls: list[dict] = []
        self.by_date_calls: list[dict] = []
        self.summary_calls: list[dict] = []
        self.latest_record = self.records[0]
        self.record_by_date = self.records[0]

    async def list_records(
        self,
        *,
        start_date,
        end_date,
        currency,
        latest_only,
        limit,
        offset,
    ):
        self.list_calls.append(
            {
                "start_date": start_date,
                "end_date": end_date,
                "currency": currency,
                "latest_only": latest_only,
                "limit": limit,
                "offset": offset,
            }
        )
        sliced = self.records[offset : offset + limit]
        return len(self.records), sliced

    async def get_latest_record(self, *, currency):
        self.latest_calls.append({"currency": currency})
        return self.latest_record

    async def get_record_by_date(self, *, report_date, currency):
        self.by_date_calls.append({"report_date": report_date, "currency": currency})
        return self.record_by_date

    async def get_summary(self, *, start_date, end_date, currency, latest_only):
        self.summary_calls.append(
            {
                "start_date": start_date,
                "end_date": end_date,
                "currency": currency,
                "latest_only": latest_only,
            }
        )
        return self.summary_payload


@pytest.fixture
def settings() -> Settings:
    return Settings(
        _env_file=None,
        db_host="localhost",
        db_port=5432,
        db_name="yume_scraper",
        db_user="postgres",
        db_password="secret",
        default_page_size=25,
        max_page_size=100,
    )


@pytest.fixture
def fake_database() -> FakeDatabase:
    return FakeDatabase()


@pytest.fixture
def fake_repository() -> FakeDailyWinlossRepository:
    return FakeDailyWinlossRepository()


@pytest.fixture
def app(settings: Settings, fake_database: FakeDatabase, fake_repository: FakeDailyWinlossRepository):
    application = create_app(settings=settings, enable_lifespan=False)

    daily_winloss_service = DailyWinlossService(fake_repository, settings)
    health_service = HealthService(fake_database, settings.api_title)

    application.state.service_registry.register("daily_winloss", daily_winloss_service)
    application.state.health_service = health_service
    return application


@pytest.fixture
def client(app):
    with TestClient(app) as test_client:
        yield test_client