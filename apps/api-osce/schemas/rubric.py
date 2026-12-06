from typing import List, Optional

from beanie import PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field, model_validator


class RubricLevelIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    min_score: float = Field(ge=0, allow_inf_nan=False)
    max_score: float = Field(ge=0, allow_inf_nan=False)
    description: str = Field(min_length=1)

    @model_validator(mode="after")
    def validate_range(self):
        if self.max_score < self.min_score:
            raise ValueError("max_score must be greater than or equal to min_score")
        return self


class RubricCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    station_id: PydanticObjectId
    display_order: int = Field(default=0, ge=0)
    title: str = Field(min_length=1)
    description: Optional[str] = None
    levels: List[RubricLevelIn] = Field(min_length=1)


class RubricPut(RubricCreate):
    pass
