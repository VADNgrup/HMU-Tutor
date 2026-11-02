from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from models.training.curriculum import Course

class CurriculumContent(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    code: str = Field(min_length=1)
    name: str = Field(min_length=1)
    is_active: bool = True
    version: int = Field(default=1, ge=1)
    specialty_code: str
    courses: list[Course] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_codes(self):
        code_groups = [([course.code for course in self.courses], "Course codes")]
        code_groups.extend((course.topic_codes, "Topic codes") for course in self.courses)
        for codes, label in code_groups:
            if any(not code.strip() for code in codes) or len(codes) != len(set(codes)):
                raise ValueError(f"{label} must be non-blank and unique")
        return self

class CurriculumCreateRequest(CurriculumContent):
    pass

class CurriculumReplaceRequest(CurriculumContent):
    pass

class CurriculumDetailResponse(CurriculumContent):
    model_config = ConfigDict(from_attributes=True)
    id: str
    created_by: str
    created_at: datetime
    updated_at: datetime | None = None

    @field_validator("id", "created_by", mode="before")
    @classmethod
    def convert_ids(cls, value):
        return str(value)

class CurriculumListResponse(BaseModel):
    items: list[CurriculumDetailResponse]
    total: int = Field(ge=0)
    offset: int = Field(ge=0)
    limit: int = Field(ge=1)
