from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator
from models.clinical.enums import AssessmentPhase, InteractionActor, InteractionType

### Clinical Assessment | Assessment = CA
class CAInteractionPublicResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    session_id: str
    sequence_number: int
    phase: AssessmentPhase
    source_type: InteractionActor
    interaction_type: InteractionType
    content: str
    image_urls: list[str] = Field(default_factory=list)
    created_at: datetime

    @field_validator("id", "session_id", mode="before")
    @classmethod
    def convert_object_ids_to_str(cls, value):
        return str(value) if value is not None else value

class CAInteractionReviewResponse(
    CAInteractionPublicResponse
):
    source_user_id: str | None = None
    is_evidence: bool
    criterion_codes: list[str] = Field(default_factory=list)

    @field_validator("source_user_id", mode="before")
    @classmethod
    def convert_source_user_id_to_str(cls, value):
        return str(value) if value is not None else value

class CAInteractionPublicListResponse(BaseModel):
    items: list[CAInteractionPublicResponse]
    total: int = Field(ge=0)
    offset: int = Field(ge=0)
    limit: int = Field(ge=1)
    last_sequence_number: int | None = Field(default=None, ge=1)

class CAInteractionReviewListResponse(BaseModel):
    items: list[CAInteractionReviewResponse]
    total: int = Field(ge=0)
    offset: int = Field(ge=0)
    limit: int = Field(ge=1)
    last_sequence_number: int | None = Field(default=None, ge=1)
