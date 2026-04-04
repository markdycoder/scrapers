import ssl

from app.core.config import Settings


def test_build_ssl_context_returns_false_when_ssl_disabled():
    settings = Settings(
        _env_file=None,
        db_host="localhost",
        db_port=5432,
        db_name="yume_scraper",
        db_user="postgres",
        db_password="secret",
        db_ssl=False,
    )

    assert settings.build_ssl_context() is False


def test_build_ssl_context_disables_verification_by_default():
    settings = Settings(
        _env_file=None,
        db_host="localhost",
        db_port=5432,
        db_name="yume_scraper",
        db_user="postgres",
        db_password="secret",
        db_ssl=True,
    )

    context = settings.build_ssl_context()

    assert isinstance(context, ssl.SSLContext)
    assert context.check_hostname is False
    assert context.verify_mode == ssl.CERT_NONE


def test_build_ssl_context_keeps_verification_when_requested():
    settings = Settings(
        _env_file=None,
        db_host="localhost",
        db_port=5432,
        db_name="yume_scraper",
        db_user="postgres",
        db_password="secret",
        db_ssl=True,
        db_ssl_reject_unauthorized=True,
    )

    context = settings.build_ssl_context()

    assert isinstance(context, ssl.SSLContext)
    assert context.check_hostname is True
    assert context.verify_mode == ssl.CERT_REQUIRED


def test_later_env_file_overrides_earlier_env_file(tmp_path):
    fallback_env = tmp_path / "fallback.env"
    primary_env = tmp_path / "primary.env"

    fallback_env.write_text(
        "\n".join(
            [
                "YUME_DB_HOST=fallback-host",
                "YUME_DB_PORT=5432",
                "YUME_DB_NAME=fallback-db",
                "YUME_DB_USER=fallback-user",
                "YUME_DB_PASSWORD=fallback-password",
            ]
        ),
        encoding="utf-8",
    )
    primary_env.write_text(
        "\n".join(
            [
                "YUME_DB_HOST=primary-host",
                "YUME_DB_PORT=6543",
                "YUME_DB_NAME=primary-db",
                "YUME_DB_USER=primary-user",
                "YUME_DB_PASSWORD=primary-password",
            ]
        ),
        encoding="utf-8",
    )

    settings = Settings(_env_file=(str(fallback_env), str(primary_env)))

    assert settings.db_host == "primary-host"
    assert settings.db_port == 6543
    assert settings.db_name == "primary-db"
    assert settings.db_user == "primary-user"
    assert settings.db_password == "primary-password"