from models.learning_irt import ContentStatus, IRTItem
from models.training.competency_framework import CompetencyRef
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from models.clinical.enums import AssessmentType, InteractionType

# ---------------------------------------------------------------------
# Embedded payloads
# ---------------------------------------------------------------------

class PerformanceLevelPayload(BaseModel):
    level: int = Field(ge=1)
    label: str = Field(min_length=1)
    descriptor: str = Field(min_length=1)


class EvidenceRequirementPayload(BaseModel):
    requirement_code: str = Field(min_length=1)
    evidence_type: InteractionType
    description: str = Field(min_length=1)
    required: bool = True

class AssessmentCriterionPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    criterion_code: str = Field(min_length=1)
    name: str = Field(min_length=1)
    description: str = Field(min_length=1)
    weight: float = Field(ge=0)
    is_required: bool = True
    is_global: bool = False
    assessable_in_text: bool = True
    question_addressable: bool = False
    irt: IRTItem | None = None
    competency_refs: list[CompetencyRef] = Field(default_factory=list)
    focus_areas: list[str] = Field(default_factory=list)
    evidence_requirements: list[EvidenceRequirementPayload] = Field(
        default_factory=list
    )
    levels: list[PerformanceLevelPayload] = Field(min_length=1)

    @model_validator(mode="after")
    def validate_unique_levels(self):
        levels = [item.level for item in self.levels]
        if len(levels) != len(set(levels)):
            raise ValueError("Performance levels must be unique within a criterion")
        requirement_codes = [
            item.requirement_code for item in self.evidence_requirements
        ]
        if len(requirement_codes) != len(set(requirement_codes)):
            raise ValueError(
                "Evidence requirement codes must be unique within a criterion"
            )
        return self

# ---------------------------------------------------------------------
# Shared rubric content
# ---------------------------------------------------------------------
### Clincal Assessment | Assessment = CA

class CARubricContent(BaseModel):
    name: str = Field(min_length=1)
    assessment_type: AssessmentType
    description: str = Field(min_length=1)
    is_active: bool = True
    criterias: list[AssessmentCriterionPayload] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_criteria(self):
        if self.is_active and not self.criterias:
            raise ValueError("An active rubric must include at least one criterion")

        criterion_codes = [item.criterion_code for item in self.criterias]
        if len(criterion_codes) != len(set(criterion_codes)):
            raise ValueError("Criterion codes must be unique within a rubric")
        return self

# ---------------------------------------------------------------------
# Requests
# ---------------------------------------------------------------------

class CARubricStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_active: bool = Field(strict=True)


class CARubricCreateRequest(CARubricContent):
    code: str = Field(min_length=1)
    version: str = Field(min_length=1)


class CARubricReplaceRequest(CARubricContent):
    """Thay toàn bộ nội dung editable của một phiên bản rubric."""

# ---------------------------------------------------------------------
# Responses
# ---------------------------------------------------------------------

class CARubricSummaryResponse(BaseModel):
    status: ContentStatus
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    name: str
    assessment_type: AssessmentType
    description: str
    version: str
    is_active: bool
    created_at: datetime
    updated_at: datetime | None = None

    @field_validator("id", mode="before")
    @classmethod
    def convert_id_to_str(cls, value):
        return str(value) if value is not None else value

class CARubricDetailResponse(CARubricContent):
    status: ContentStatus
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    version: str
    created_by: str | None = None
    created_at: datetime
    updated_at: datetime | None = None

    @field_validator("id", "created_by", mode="before")
    @classmethod
    def convert_object_ids_to_str(cls, value):
        return str(value) if value is not None else value

class RubricExpectationCriterionResponse(BaseModel):
    criterion_code: str
    name: str
    description: str
    levels: list[PerformanceLevelPayload] = Field(default_factory=list)

class CARubricExpectationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    code: str
    name: str
    assessment_type: AssessmentType
    description: str
    version: str
    criterias: list[RubricExpectationCriterionResponse] = Field(
        default_factory=list
    )

class CARubricListResponse(BaseModel):
    items: list[CARubricSummaryResponse]
    total: int = Field(ge=0)
    offset: int = Field(ge=0)
    limit: int = Field(ge=1)
