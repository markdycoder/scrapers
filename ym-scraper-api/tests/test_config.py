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