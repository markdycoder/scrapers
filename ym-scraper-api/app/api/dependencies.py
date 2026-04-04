from collections.abc import Callable
from typing import Any

from fastapi import Request

from app.core.config import Settings
from app.core.service_registry import ServiceRegistry
from app.services.health import HealthService


def _get_state_value(request: Request, attribute: str):
    value = getattr(request.app.state, attribute, None)
    if value is None:
        raise RuntimeError(f"Application state '{attribute}' is not configured")
    return value


def get_settings(request: Request) -> Settings:
    return _get_state_value(request, "settings")


def get_service_registry(request: Request) -> ServiceRegistry:
    return _get_state_value(request, "service_registry")


def get_health_service(request: Request) -> HealthService:
    return _get_state_value(request, "health_service")


def build_service_dependency(service_name: str) -> Callable[[Request], Any]:
    def get_service(request: Request) -> Any:
        registry = get_service_registry(request)
        return registry.get(service_name)

    return get_service