from pydantic import BaseModel, Field
from typing import Annotated
from beanie import Indexed, Document, PydanticObjectId
from datetime import datetime, timezone
from models.clinical.enums import AssessmentPhase, InteractionActor, InteractionType

class ClinicalAssessmentInteraction(Document):
    session_id: PydanticObjectId
    sequence_number: int
    phase: AssessmentPhase
    source_type: InteractionActor
    source_user_id: PydanticObjectId | None = None
    interaction_type: InteractionType
    content: str
    metadata: dict = Field(default_factory=dict)
    is_evidence: bool = False
    criterion_codes: list[str] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "clinical_assessment_interactions"
