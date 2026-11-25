from pydantic import BaseModel, Field, model_validator
from models.clinical.enums import CompetencyAssessmentStatus

class CompetencyDecision(BaseModel): #Cấu trúc LLM trả về
    status: CompetencyAssessmentStatus
    level: int | None = None
    comment: str | None = None
    evidence_ids: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_shape(self):
        if self.status == CompetencyAssessmentStatus.ASSESSED:
            if self.level is None or not self.comment or not self.comment.strip():
                raise ValueError("ASSESSED requires level and comment")
            if not self.evidence_ids:
                raise ValueError("ASSESSED requires evidence")
        elif self.level is not None or self.evidence_ids:
            raise ValueError("Unassessed competency must not include level or evidence")
        return self
