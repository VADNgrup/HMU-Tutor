from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

class MiniCEXCommandRequest(BaseModel):
    """
    Base request cho command làm thay đổi session.
    expected_version chống hai tab/request cùng cập nhật session.
    client_request_id dùng làm runtime idempotency key.
    """
    expected_version: int = Field(ge=1)
    client_request_id: str = Field(min_length=1, max_length=100)

class StartEncounterRequest(MiniCEXCommandRequest):
    pass

class PatientMessageRequest(MiniCEXCommandRequest):
    content: str = Field(min_length=1, max_length=5000)

class PhysicalExamRequest(MiniCEXCommandRequest):
    examination: str = Field(min_length=1, max_length=2000)

class InvestigationRequest(MiniCEXCommandRequest):
    investigation_name: str = Field(min_length=1, max_length=500)

class FinishEncounterRequest(MiniCEXCommandRequest):
    pass

class CasePresentationRequest(MiniCEXCommandRequest):
    content: str = Field(
        min_length=1, max_length=10000,
        description="Tóm tắt ca, chẩn đoán phân biệt, biện luận và kế hoạch xử trí/theo dõi.",
    )

class GenerateFeedbackRequest(MiniCEXCommandRequest):
    pass

class ActionPlanDecisionRequest(MiniCEXCommandRequest):
    accepted: bool
    result_expected_version: int | None = Field(default=None, ge=1)
    revised_action_plan: str | None = Field(
        default=None,
        min_length=1,
        max_length=10000,
    )
    @model_validator(mode="after")
    def validate_revision(self):
        if not self.accepted and not (
            self.revised_action_plan
            and self.revised_action_plan.strip()
        ):
            raise ValueError("A revised action plan is required when the plan is rejected")
        
        if not self.accepted and self.result_expected_version is None:
            raise ValueError("result_expected_version is required when revising the plan")
        return self

    # IMPORTANT:
    # Nếu không đồng ý thì learner phải cung cấp nội dung chỉnh sửa.
    # Có thể dùng model_validator để ràng buộc điều này.

class MiniCEXDraftRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    key: Literal["case_presentation", "self_assessment", "reflection"]
    values: dict[str, str]
    expected_revision: int = Field(ge=0)

    @model_validator(mode="after")
    def validate_values(self):
        fields = {
            "case_presentation": {"content"},
            "self_assessment": {"performed_well", "needs_improvement", "missed_points", "would_change"},
            "reflection": {"lessons_learned", "performed_well", "needs_improvement"},
        }
        if set(self.values) - fields[self.key] or any(len(value) > 20000 for value in self.values.values()):
            raise ValueError("Invalid draft fields or content exceeds 20000 characters")
        return self

class MiniCEXDraftResponse(BaseModel):
    revision: int
    saved_at: datetime
