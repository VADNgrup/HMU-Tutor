from models.learning_irt import ContentStatus
from models.learning_irt import IRTNode
from datetime import datetime, timezone
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field
from pymongo import IndexModel

class TopicPrerequisite(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    topic_code: str = Field(min_length=1)
    weight: float = Field(default=1, ge=0, allow_inf_nan=False)
    rationale: str = ""
    status: str = Field(default="ACTIVE", min_length=1)

class TopicSimilar(TopicPrerequisite):
    pass

class TopicCompetencyKey(BaseModel):
    topic_code: str
    competency_code: str

class TopicCompetency(BaseModel):
    key: TopicCompetencyKey
    irt: IRTNode | None = None

class TrainingKnowledgeTopic(Document):
    status: ContentStatus = "DRAFT"
    code: str
    name: str
    specialty_code: str
    description: str = ""
    keywords: list[str] = Field(default_factory=list)
    competencies: list[TopicCompetency] = Field(default_factory=list)
    prerequisites: list[TopicPrerequisite] = Field(default_factory=list)
    similars: list[TopicSimilar] = Field(default_factory=list)
    graph_version: int = Field(default=1, ge=1)
    created_by: PydanticObjectId
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None

    class Settings:
        name = "training_knowledge_topics"
        indexes = [IndexModel([("code", 1)], unique=True)]
