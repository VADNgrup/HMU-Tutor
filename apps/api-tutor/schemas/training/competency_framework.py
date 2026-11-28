from models.learning_irt import ContentStatus
from models.learning_irt import IRTPolicy
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from models.training.competency_framework import DomainCompetency
from services.training.competency_framework_service import framework_code

class CompetencyFrameworkContent(BaseModel):
    irt: IRTPolicy | None = None
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    code: str = ""
    name: str = Field(min_length=1)
    version: int = Field(default=1, ge=1)
    major_specialty: str = Field(min_length=1)
    domain_competencies: list[DomainCompetency] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_codes(self):
        self.code = framework_code(self.major_specialty, self.version)
        code_groups = [([domain.code for domain in self.domain_competencies], "Domain codes"),
                       ([competency.code for domain in self.domain_competencies
                         for competency in domain.competencies], "Competency codes")]
        code_groups.extend(
            ([item.level for item in competency.milestones], "Milestone levels")
            for domain in self.domain_competencies for competency in domain.competencies
        )
        for codes, label in code_groups:
            if any(not code.strip() for code in codes) or len(codes) != len(set(codes)):
                raise ValueError(f"{label} must be non-blank and unique")
        return self

class CompetencyFrameworkCreateRequest(CompetencyFrameworkContent):
    pass

class CompetencyFrameworkReplaceRequest(CompetencyFrameworkContent):
    pass

class CompetencyFrameworkDetailResponse(CompetencyFrameworkContent):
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

class CompetencyFrameworkListResponse(BaseModel):
    items: list[CompetencyFrameworkDetailResponse]
    total: int = Field(ge=0)
    offset: int = Field(ge=0)
    limit: int = Field(ge=1)
