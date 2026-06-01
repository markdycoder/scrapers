from typing import Generic, TypeVar

from pydantic import BaseModel, ConfigDict


ItemType = TypeVar("ItemType")


class ApiSchema(BaseModel):
    model_config = ConfigDict(
        populate_by_name=True,
    )


class PaginatedResponse(ApiSchema, Generic[ItemType]):
    items: list[ItemType]
    total: int
    limit: int
    offset: int