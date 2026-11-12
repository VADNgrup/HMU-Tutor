from pydantic import BaseModel, ConfigDict
from models.clinical.assessment_rubric import AssessmentCriterion
from models.learning_irt import IRTItem
from models.training.competency_framework import CompetencyRef


class CaseCriterion(AssessmentCriterion):
    irt: IRTItem | None = None
    topic_codes: list[str] | None = None
    competency_refs: list[CompetencyRef] | None = None


class CaseCriterionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    criterion_code: str
    topic_codes: list[str] | None = None
    competency_refs: list[CompetencyRef] | None = None
    irt: IRTItem | None = None


class CaseCriteriaMixin:
    @property
    def topic_codes(self):
        return sorted({code for criterion in self.criterias for code in criterion.topic_codes or []})
