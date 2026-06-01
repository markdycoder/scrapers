from __future__ import annotations

import json
from typing import Any

import asyncpg

from app.core.config import Settings


class DatabaseClient:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.pool: asyncpg.Pool | None = None

    async def connect(self) -> None:
        self.pool = await asyncpg.create_pool(
            host=self.settings.db_host,
            port=self.settings.db_port,
            database=self.settings.db_name,
            user=self.settings.db_user,
            password=self.settings.db_password,
            min_size=self.settings.db_pool_min_size,
            max_size=self.settings.db_pool_max_size,
            ssl=self.settings.build_ssl_context(),
        )

    async def disconnect(self) -> None:
        if self.pool is not None:
            await self.pool.close()
            self.pool = None

    async def ping(self) -> Any:
        return await self.fetch_value("SELECT 1")

    async def fetch_all(self, query: str, *params: Any) -> list[dict[str, Any]]:
        pool = self._require_pool()
        async with pool.acquire() as connection:
            rows = await connection.fetch(query, *params)
        return [self._normalize_record(row) for row in rows]

    async def fetch_one(self, query: str, *params: Any) -> dict[str, Any] | None:
        pool = self._require_pool()
        async with pool.acquire() as connection:
            row = await connection.fetchrow(query, *params)
        if row is None:
            return None
        return self._normalize_record(row)

    async def fetch_value(self, query: str, *params: Any) -> Any:
        pool = self._require_pool()
        async with pool.acquire() as connection:
            return await connection.fetchval(query, *params)

    def _require_pool(self) -> asyncpg.Pool:
        if self.pool is None:
            raise RuntimeError("Database pool is not initialized")
        return self.pool

    @staticmethod
    def _normalize_record(row: asyncpg.Record) -> dict[str, Any]:
        payload = dict(row)
        raw_data = payload.get("raw_data")
        if isinstance(raw_data, str):
            try:
                payload["raw_data"] = json.loads(raw_data)
            except json.JSONDecodeError:
                payload["raw_data"] = raw_data
        return payload