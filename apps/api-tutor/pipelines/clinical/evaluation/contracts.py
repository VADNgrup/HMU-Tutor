from pydantic import BaseModel, Field, model_validator
from models.clinical.case_minicex_config import CaseMiniCEXCriterion
from models.clinical.case_cbd_config import CaseCBDCriterion
from models.clinical.enums import AssessmentType, CriterionLevelStatus

class EvaluationEvidence(BaseModel): # Một đơn vị bằng chứng đã được chuẩn hóa
    evidence_id: str
    source_id: str
    source_type: str
    content: str
    citable: bool = False # Có làm bằng chứng hay ko (True if LEARNER else False)
    metadata: dict = Field(default_factory=dict)

class EvaluationInput(BaseModel): # Snapshot hoàn chỉnh của một lần chấm
    session_id: str
    assessment_type: AssessmentType
    rubric_id: str
    rubric_version: str
    input_revision: str
    policy_version: str
    criteria: list[CaseMiniCEXCriterion | CaseCBDCriterion] = Field(default_factory=list)
    evidence: list[EvaluationEvidence] = Field(default_factory=list)
    reference_data: dict = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_identifiers(self):
        codes = [item.criterion_code for item in self.criteria]
        if len(codes) != len(set(codes)):
            raise ValueError("Duplicate criterion codes")
        ids = [item.evidence_id for item in self.evidence]
        if len(ids) != len(set(ids)):
            raise ValueError("Duplicate evidence ids")
        for criterion in self.criteria:
            levels = [item.level for item in criterion.levels]
            if len(levels) != len(set(levels)):
                raise ValueError(f"Duplicate levels: {criterion.criterion_code}")
        return self

class CriterionInput(BaseModel): #Dữ liệu dành riêng cho một criterion
    criterion: CaseMiniCEXCriterion | CaseCBDCriterion
    evidence: list[EvaluationEvidence] = Field(default_factory=list)
    reference_data: dict = Field(default_factory=dict)
    rule_findings: dict = Field(default_factory=dict) #Các kết luận deterministic
    assessable: bool = True
    limitation: str | None = None

class CriterionDecision(BaseModel): #Cấu trúc LLM trả về
    status: CriterionLevelStatus
    level: int | None = None
    comment: str | None = None
    evidence_ids: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_shape(self):
        if self.status == CriterionLevelStatus.ASSESSED:
            if self.level is None or not self.comment or not self.comment.strip():
                raise ValueError("ASSESSED requires level and comment")
            if not self.evidence_ids:
                raise ValueError("ASSESSED requires evidence")
        elif self.level is not None or self.evidence_ids:
            raise ValueError("Unassessed criterion must not include level or evidence")
        return self

class CriterionEvaluation(CriterionDecision): #Kết quả đã được backend gắn thêm code để tránh LLM nhầm
    criterion_code: str

class EvaluationOutput(BaseModel):
    evaluations: list[CriterionEvaluation] = Field(default_factory=list)
