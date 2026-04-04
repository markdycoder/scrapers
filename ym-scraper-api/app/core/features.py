from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from importlib import import_module
import pkgutil
from typing import Any, Callable

from fastapi import APIRouter

import app.features as feature_package
from app.core.config import Settings
from app.db.client import DatabaseClient


FeatureServiceFactory = Callable[[DatabaseClient, Settings], Any]


@dataclass(slots=True, frozen=True)
class FeatureDefinition:
    name: str
    router: APIRouter
    service_factory: FeatureServiceFactory


def _load_feature_definition(feature_name: str) -> FeatureDefinition:
    module_base = f"app.features.{feature_name}"
    router_module = import_module(f"{module_base}.router")
    service_module = import_module(f"{module_base}.service")

    try:
        router = getattr(router_module, "router")
        service_factory = getattr(service_module, "build_service")
    except AttributeError as error:
        raise RuntimeError(
            f"Feature '{feature_name}' must expose 'router' and 'build_service'"
        ) from error

    return FeatureDefinition(
        name=feature_name,
        router=router,
        service_factory=service_factory,
    )


@lru_cache
def discover_feature_definitions() -> tuple[FeatureDefinition, ...]:
    features: list[FeatureDefinition] = []

    for module_info in pkgutil.iter_modules(feature_package.__path__):
        if not module_info.ispkg or module_info.name.startswith("_"):
            continue
        features.append(_load_feature_definition(module_info.name))

    return tuple(sorted(features, key=lambda feature: feature.name))