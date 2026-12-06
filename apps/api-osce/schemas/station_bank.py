from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class StationBankCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(min_length=1)
    specialty_code: str = Field(min_length=1)
    subject: str = ""
    description: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def explain_legacy_payload(cls, value):
        if isinstance(value, dict) and ("specialty" in value or "type" in value):
            raise ValueError("Tạo kho bằng specialty_code từ danh mục Tutor; không dùng specialty/type cũ")
        return value


class StationBankUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: Optional[str] = Field(default=None, min_length=1)
    specialty_code: Optional[str] = Field(default=None, min_length=1)
    subject: Optional[str] = None
    description: Optional[str] = None

    @field_validator("title", "specialty_code", "subject")
    @classmethod
    def reject_null(cls, value):
        if value is None:
            raise ValueError("field cannot be null")
        return value


class SpecialtyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    code: str
    major_specialty: str

    @field_validator("id", mode="before")
    @classmethod
    def convert_id_to_str(cls, value):
        return str(value) if value is not None else value
