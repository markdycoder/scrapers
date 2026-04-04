from functools import lru_cache
from pathlib import Path
import ssl

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


API_ROOT_DIR = Path(__file__).resolve().parents[2]
ENV_FILES = (
    str(API_ROOT_DIR.parent / "yume-scraper" / ".env"),
    str(API_ROOT_DIR / ".env"),
)


class Settings(BaseSettings):
    api_title: str = "Daily Win/Loss API"
    api_version: str = "0.2.0"
    api_description: str = "Read-only API for Yume daily win/loss records."
    api_prefix: str = "/api/v1"

    db_host: str = Field(validation_alias=AliasChoices("YUME_DB_HOST", "DB_HOST"))
    db_port: int = Field(
        default=5432,
        validation_alias=AliasChoices("YUME_DB_PORT", "DB_PORT"),
    )
    db_name: str = Field(validation_alias=AliasChoices("YUME_DB_NAME", "DB_NAME"))
    db_user: str = Field(validation_alias=AliasChoices("YUME_DB_USER", "DB_USER"))
    db_password: str = Field(
        validation_alias=AliasChoices("YUME_DB_PASSWORD", "DB_PASSWORD")
    )
    db_ssl: bool = Field(
        default=False,
        validation_alias=AliasChoices("YUME_DB_SSL", "DB_SSL"),
    )
    db_ssl_ca_path: str | None = Field(
        default=None,
        validation_alias=AliasChoices("YUME_DB_SSL_CA_PATH", "DB_SSL_CA_PATH"),
    )
    db_ssl_reject_unauthorized: bool = Field(
        default=False,
        validation_alias=AliasChoices(
            "YUME_DB_SSL_REJECT_UNAUTHORIZED",
            "DB_SSL_REJECT_UNAUTHORIZED",
        ),
    )

    db_pool_min_size: int = Field(default=1, alias="DAILY_WINLOSS_API_DB_POOL_MIN_SIZE")
    db_pool_max_size: int = Field(default=10, alias="DAILY_WINLOSS_API_DB_POOL_MAX_SIZE")
    default_page_size: int = Field(default=50, alias="DAILY_WINLOSS_API_DEFAULT_PAGE_SIZE")
    max_page_size: int = Field(default=200, alias="DAILY_WINLOSS_API_MAX_PAGE_SIZE")

    model_config = SettingsConfigDict(
        env_file=ENV_FILES,
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
        populate_by_name=True,
    )

    def build_ssl_context(self) -> ssl.SSLContext | bool:
        if not self.db_ssl:
            return False

        context = (
            ssl.create_default_context(cafile=self.db_ssl_ca_path)
            if self.db_ssl_ca_path
            else ssl.create_default_context()
        )

        if not self.db_ssl_reject_unauthorized:
            context.check_hostname = False
            context.verify_mode = ssl.CERT_NONE

        return context


@lru_cache
def get_settings() -> Settings:
    return Settings()