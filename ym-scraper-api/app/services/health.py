from typing import Protocol

from app.schemas.health import HealthResponse


class DatabaseHealthcheckProtocol(Protocol):
    async def ping(self): ...


class HealthService:
    def __init__(self, database: DatabaseHealthcheckProtocol, app_name: str) -> None:
        self.database = database
        self.app_name = app_name

    async def get_health(self) -> HealthResponse:
        await self.database.ping()
        return HealthResponse(
            status="ok",
            database="connected",
            app=self.app_name,
        )