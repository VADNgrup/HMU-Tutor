from models.training.knowledge_topic import TopicCompetencyKey
from datetime import datetime, timezone
from typing import Literal
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field, model_validator
from pymongo import IndexModel
from models.theory_test.question import SAAnswerPoint
from math import isfinite
from models.learning_irt import IRTItem

class CaseCBDConfigRef(BaseModel):
    config_id: PydanticObjectId
    version: int = Field(ge=1)

class CBDTimingPolicy(BaseModel):
    model_config = ConfigDict(extra="forbid")
    case_discussion_seconds: int = Field(default=900, ge=60, le=14400, strict=True)
    self_assessment_seconds: int = Field(default=180, ge=60, le=14400, strict=True)

class CBDQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    code: str = Field(min_length=1)
    prompt: str = Field(min_length=1, max_length=10000)
    difficulty_level: str = Field(default="Medium", min_length=1)
    reference_answer: str = Field(min_length=1, max_length=20000)
    answer_points: list[SAAnswerPoint] = Field(min_length=1)
    topic_competency: list[TopicCompetencyKey] = Field(default_factory=list)
    irt: IRTItem | None = None

    @model_validator(mode="after")
    def validate_points(self):
        for point in self.answer_points:
            if (not point.description.strip() or not point.accepted_answer
                    or any(not answer.strip() for answer in point.accepted_answer)
                    or not isfinite(point.weight) or point.weight <= 0):
                raise ValueError("Answer points require descriptions, accepted answers and finite positive weights")
        return self

class ClinicalCaseCBDConfig(Document):
    code: str
    version: int = Field(default=1, ge=1)
    title: str
    medical_record_id: PydanticObjectId
    medical_record_version: int
    mode: Literal["basic", "advance"] = "basic"
    max_generate_question: int = Field(default=3, ge=1, strict=True)
    timing: CBDTimingPolicy = Field(default_factory=CBDTimingPolicy)
    skills: dict[str, IRTItem | None] = Field(default_factory=dict)
    questions: list[CBDQuestion] = Field(default_factory=list)
    status: Literal["DRAFT", "PUBLISHED", "ARCHIVED"] = "DRAFT"
    bank_revision: int = 0
    is_used: bool = False
    created_by: PydanticObjectId
    approved_by: PydanticObjectId | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None
    approved_at: datetime | None = None

    class Settings:
        name = "clinical_case_cbd_config"
        indexes = [IndexModel([("code", 1), ("version", 1)], unique=True)]
