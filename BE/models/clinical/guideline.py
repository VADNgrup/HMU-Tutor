from datetime import datetime, timezone
from typing import Literal
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, Field
from pymongo import IndexModel

class GuidelineRef(BaseModel):
    guideline_id: PydanticObjectId
    revision: int = Field(ge=1)

class GuidelineSource(BaseModel):
    authors: list[str] = Field(default_factory=list)
    publisher: str | None = None
    publication_year: int | None = Field(default=None, ge=1)

class GuidelineItem(BaseModel):
    description: str
    applicability: str | None = None

class GuidelineAction(BaseModel):
    action_code: str
    type: Literal["PHYSICAL_EXAM", "VITAL_SIGN", "INVESTIGATION"]
    name: str
    aliases: list[str] = Field(default_factory=list) 
    description: str
    applicability: str | None = None #điều kiện áp dụng
    qualifiers: dict[str, list[str]] = Field(default_factory=dict) # các thuộc tính bổ sung

class GuidelineDiagnosis(GuidelineItem):
    category: Literal["CONFIRMED", "DIFFERENTIAL", "SEVERITY", "COMPLICATION"] | None = None
                    # Xác định, phân biệt, mức độ, biến chứng

class ClinicalGuideline(Document):
    code: str
    revision: int = Field(default=1, ge=1)
    title: str
    specialty: str
    source: GuidelineSource
    status: Literal["DRAFT", "PUBLISHED", "ARCHIVED"] = "DRAFT"
    history_items: list[GuidelineItem] = Field(default_factory=list)
    actions: list[GuidelineAction] = Field(default_factory=list)
    diagnoses: list[GuidelineDiagnosis] = Field(default_factory=list)
    management_items: list[GuidelineItem] = Field(default_factory=list)
    created_by: PydanticObjectId
    approved_by: PydanticObjectId | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None
    approved_at: datetime | None = None

    class Settings:
        name = "clinical_guidelines"
        indexes = [IndexModel([("code", 1), ("revision", 1)], unique=True)]
