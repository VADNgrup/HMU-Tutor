from models.learning_irt import ContentStatus
from models.learning_irt import IRTNode
from datetime import datetime, timezone
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field
from pymongo import IndexModel
from models.training.competency_framework import CompetencyRef

class TopicPrerequisite(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    topic_code: str = Field(min_length=1)
    weight: float = Field(default=1, ge=0, allow_inf_nan=False)
    rationale: str = ""
    status: str = Field(default="ACTIVE", min_length=1)

class TopicSimilar(TopicPrerequisite):
    pass

class TrainingKnowledgeTopic(Document):
    status: ContentStatus = "DRAFT"
    irt: IRTNode | None = None
    measurement_competency_ref: CompetencyRef | None = None
    code: str
    name: str
    specialty_code: str
    description: str = ""
    keywords: list[str] = Field(default_factory=list)
    competency_refs: list[CompetencyRef] = Field(default_factory=list)
    prerequisites: list[TopicPrerequisite] = Field(default_factory=list)
    similars: list[TopicSimilar] = Field(default_factory=list)
    is_active: bool = True
    graph_version: int = Field(default=1, ge=1)
    created_by: PydanticObjectId
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None

    class Settings:
        name = "training_knowledge_topics"
        indexes = [IndexModel([("code", 1)], unique=True)]
