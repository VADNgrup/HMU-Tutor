from models.learning_irt import ContentStatus
from models.learning_irt import IRTNode, IRTPolicy
from datetime import datetime, timezone
from typing import Literal
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field
from pymongo import IndexModel
import unicodedata


def framework_code(major_specialty: str, version: int) -> str:
    major = "".join(character for character in unicodedata.normalize("NFKD", major_specialty)
                    if not unicodedata.combining(character)).strip().lower()
    prefix = {"noi khoa": "I", "ngoai khoa": "S", "i": "I", "s": "S"}.get(major)
    if prefix is None:
        raise ValueError("Framework major_specialty must be Nội khoa or Ngoại khoa")
    return f"CF-{prefix}-v{version}"

class Milestone(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)
    level: str = Field(min_length=1)
    description: str = Field(min_length=1)

CompetencyType = Literal["SKILL", "KNOWLEDGE"]

class Competency(BaseModel):
    irt: IRTNode | None = None
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)
    code: str = ""
    name: str = Field(min_length=1)
    type: CompetencyType = "SKILL"
    milestones: list[Milestone] = Field(default_factory=list)

class DomainCompetency(BaseModel):
    irt: IRTNode | None = None
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)
    code: str = ""
    name: str = Field(min_length=1)
    competencies: list[Competency] = Field(default_factory=list)

class TrainingCompetencyFramework(Document):
    status: ContentStatus = "DRAFT"
    irt: IRTPolicy | None = None
    code: str
    name: str
    version: int = Field(default=1, ge=1)
    major_specialty: str
    domain_competencies: list[DomainCompetency] = Field(default_factory=list)
    created_by: PydanticObjectId
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None

    class Settings:
        name = "training_competency_frameworks"
        indexes = [IndexModel([("code", 1), ("version", 1)], unique=True)]
