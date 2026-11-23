from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator
from schemas.clinical.assessment_timing import AssessmentDraftResponse as CBDDraftResponse
from schemas.clinical.assessment_session import CASessionDetailResponse
from models.clinical.medical_record import PatientInfo, HPI


class CBDCommandRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    expected_version: int = Field(ge=1)
    client_request_id: str = Field(min_length=1, max_length=100)


class CBDAnswerRequest(CBDCommandRequest):
    question_code: str = Field(min_length=1)
    content: str = Field(min_length=1, max_length=10000)


class CBDDraftRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    key: Literal["case_discussion", "self_assessment"]
    values: dict[str, str]
    expected_revision: int = Field(ge=0)

    @model_validator(mode="after")
    def validate_values(self):
        fields = ({"question_code", "content"} if self.key == "case_discussion"
                  else {"performed_well", "needs_improvement"})
        limit = 10000 if self.key == "case_discussion" else 20000
        if set(self.values) - fields or any(len(value) > limit for value in self.values.values()):
            raise ValueError(f"Invalid CBD draft fields or content exceeds {limit} characters")
        if self.key == "case_discussion" and (
            set(self.values) != fields or not self.values["question_code"].strip()
        ):
            raise ValueError("Discussion draft requires question_code and content")
        return self


class CBDQuestionResponse(BaseModel):
    code: str
    prompt: str
    difficulty_level: str
    index: int
    total: int | None


class CBDCaseResponse(BaseModel):
    patient_info: PatientInfo
    hpi: HPI
    clinical_examination: dict


class CBDCaseStateResponse(BaseModel):
    session: CASessionDetailResponse
    case: CBDCaseResponse
    question: CBDQuestionResponse | None = None
