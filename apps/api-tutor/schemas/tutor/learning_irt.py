from pydantic import BaseModel, ConfigDict
from models.learning_irt import ContentStatus, IRTItem, IRTNode, IRTPolicy


class IRTConfigRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    node_code: str | None = None
    irt: IRTPolicy | IRTNode | None
    competency_code: str | None = None


class IRTItemConfigRequest(BaseModel):
    irt: IRTItem | None


class ContentStatusRequest(BaseModel):
    status: ContentStatus


class CopyVersionRequest(BaseModel):
    code: str | None = None
    version: int | str | None = None
