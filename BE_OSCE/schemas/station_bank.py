from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from models.enums import StationType


class StationBankCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(min_length=1)
    specialty: str = Field(min_length=1)
    subject: str = Field(min_length=1)
    type: StationType
    description: Optional[str] = None


class StationBankUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: Optional[str] = Field(default=None, min_length=1)
    specialty: Optional[str] = Field(default=None, min_length=1)
    subject: Optional[str] = Field(default=None, min_length=1)
    description: Optional[str] = None

    @field_validator("title", "specialty", "subject")
    @classmethod
    def reject_null(cls, value):
        if value is None:
            raise ValueError("field cannot be null")
        return value
