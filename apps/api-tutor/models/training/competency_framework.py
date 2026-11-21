from models.learning_irt import ContentStatus
from models.learning_irt import IRTNode, IRTPolicy
from datetime import datetime, timezone
from typing import Literal
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field
from pymongo import IndexModel

class Milestone(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)
    level: str = Field(min_length=1)
    description: str = Field(min_length=1)

CompetencyType = Literal["SKILL", "KNOWLEDGE"]

class Competency(BaseModel):
    irt: IRTNode | None = None
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)
    code: str = Field(min_length=1)
    name: str = Field(min_length=1)
    # Keep frameworks created before competency types readable.
    type: CompetencyType = "SKILL"
    milestones: list[Milestone] = Field(default_factory=list)

class DomainCompetency(BaseModel):
    irt: IRTNode | None = None
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)
    code: str = Field(min_length=1)
    name: str = Field(min_length=1)
    competencies: list[Competency] = Field(default_factory=list)

class CompetencyRef(BaseModel):
    model_config = ConfigDict(extra="ignore")
    framework_id: PydanticObjectId
    framework_version: int = Field(ge=1)
    competency_code: str = Field(min_length=1)
    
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
