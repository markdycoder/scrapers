from fastapi import APIRouter

from app.core.features import FeatureDefinition


def build_api_router(features: tuple[FeatureDefinition, ...]) -> APIRouter:
	router = APIRouter()
	for feature in features:
		router.include_router(feature.router)
	return router