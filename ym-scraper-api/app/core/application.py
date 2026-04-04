from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.router import build_api_router
from app.api.routes.system import router as system_router
from app.core.config import Settings, get_settings
from app.core.features import FeatureDefinition, discover_feature_definitions
from app.core.service_registry import ServiceRegistry
from app.db.client import DatabaseClient
from app.services.health import HealthService


def _build_lifespan(settings: Settings, features: tuple[FeatureDefinition, ...]):
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        database = DatabaseClient(settings)
        service_registry = ServiceRegistry()

        app.state.settings = settings
        app.state.database = database
        app.state.service_registry = service_registry
        app.state.health_service = HealthService(database, settings.api_title)

        await database.connect()
        try:
            for feature in features:
                service_registry.register(
                    feature.name,
                    feature.service_factory(database, settings),
                )
            yield
        finally:
            await database.disconnect()

    return lifespan


def create_app(
    *,
    settings: Settings | None = None,
    enable_lifespan: bool = True,
    features: tuple[FeatureDefinition, ...] | None = None,
) -> FastAPI:
    resolved_settings = settings or get_settings()
    resolved_features = features or discover_feature_definitions()

    app = FastAPI(
        title=resolved_settings.api_title,
        version=resolved_settings.api_version,
        description=resolved_settings.api_description,
        lifespan=(
            _build_lifespan(resolved_settings, resolved_features)
            if enable_lifespan
            else None
        ),
    )

    app.state.settings = resolved_settings
    app.state.database = None
    app.state.service_registry = ServiceRegistry()
    app.state.health_service = None
    app.state.feature_definitions = resolved_features

    app.include_router(system_router)
    app.include_router(
        build_api_router(resolved_features),
        prefix=resolved_settings.api_prefix,
    )
    return app