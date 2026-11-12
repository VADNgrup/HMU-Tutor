from models.learning_irt import ContentStatus
from models.learning_irt import IRTNode
from datetime import datetime
from typing import Annotated
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from models.training.knowledge_topic import TopicPrerequisite, TopicSimilar
from models.training.competency_framework import CompetencyRef

class KnowledgeTopicContent(BaseModel):
    irt: IRTNode | None = None
    measurement_competency_ref: CompetencyRef | None = None
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    code: str = Field(min_length=1)
    name: str = Field(min_length=1)
    is_active: bool = True
    specialty_code: str
    description: str = ""
    keywords: list[Annotated[str, Field(min_length=1)]] = Field(default_factory=list)
    competency_refs: list[CompetencyRef] = Field(default_factory=list)
    prerequisites: list[TopicPrerequisite] = Field(default_factory=list)
    similars: list[TopicSimilar] = Field(default_factory=list)
    graph_version: int = Field(default=1, ge=1)

    @model_validator(mode="after")
    def validate_relations(self):
        refs = [(item.framework_id, item.framework_version, item.competency_code) for item in self.competency_refs]
        if len(refs) != len(set(refs)):
            raise ValueError("Duplicate competency reference")
        for relations in (self.prerequisites, self.similars):
            codes = [item.topic_code for item in relations]
            if any(not code.strip() for code in codes) or len(codes) != len(set(codes)):
                raise ValueError("Related topic codes must be non-blank and unique")
            if any(item.topic_code == self.code for item in relations):
                raise ValueError("A topic cannot reference itself")
        return self

class KnowledgeTopicCreateRequest(KnowledgeTopicContent):
    pass

class KnowledgeTopicReplaceRequest(KnowledgeTopicContent):
    pass

class KnowledgeTopicDetailResponse(KnowledgeTopicContent):
    status: ContentStatus
    model_config = ConfigDict(from_attributes=True)
    id: str
    created_by: str
    created_at: datetime
    updated_at: datetime | None = None

    @field_validator("id", "created_by", mode="before")
    @classmethod
    def convert_ids(cls, value):
        return str(value)


class KnowledgeTopicListResponse(BaseModel):
    items: list[KnowledgeTopicDetailResponse]
    total: int = Field(ge=0)
    offset: int = Field(ge=0)
    limit: int = Field(ge=1)
