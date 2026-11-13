from pydantic import BaseModel, ConfigDict
from models.learning_irt import ContentStatus, IRTItem, IRTNode, IRTPolicy
from models.training.competency_framework import CompetencyRef


class IRTConfigRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    node_code: str | None = None
    irt: IRTPolicy | IRTNode | None
    competency_ref: CompetencyRef | None = None


class IRTItemConfigRequest(BaseModel):
    irt: IRTItem | None


class ContentStatusRequest(BaseModel):
    status: ContentStatus


class CopyVersionRequest(BaseModel):
    code: str | None = None
    version: int | str | None = None
