from datetime import datetime

from pydantic import BaseModel, ConfigDict

from runtime.execution import ExecutionStatus


class ExecutionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    execution_id: str
    session_id: str
    capability_name: str
    action: str
    status: ExecutionStatus
    created_at: datetime
    started_at: datetime | None = None
    finished_at: datetime | None = None
