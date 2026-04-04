from app.schemas.common import ApiSchema


class HealthResponse(ApiSchema):
    status: str
    database: str
    app: str