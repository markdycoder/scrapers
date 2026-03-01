import asyncpg
import os

_pool: asyncpg.Pool | None = None


async def create_pool() -> asyncpg.Pool:
    ssl_val = os.getenv("GRS_DB_SSL", "false").lower()
    return await asyncpg.create_pool(
        host=os.getenv("GRS_DB_HOST", "localhost"),
        port=int(os.getenv("GRS_DB_PORT", 5432)),
        database=os.getenv("GRS_DB_NAME", "grs_scraper_dev"),
        user=os.getenv("GRS_DB_USER", "postgres"),
        password=os.getenv("GRS_DB_PASSWORD"),
        ssl=True if ssl_val == "true" else None,
        min_size=2,
        max_size=10,
        command_timeout=30,
    )


async def get_pool() -> asyncpg.Pool:
    global _pool
    if _pool is None:
        raise RuntimeError("Database pool not initialized")
    return _pool


async def init_pool():
    global _pool
    _pool = await create_pool()


async def close_pool():
    global _pool
    if _pool:
        await _pool.close()
        _pool = None
