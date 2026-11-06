from pydantic import BaseModel, ConfigDict, Field


class AssessmentTimingPolicy(BaseModel):
    model_config = ConfigDict(extra="forbid")
    case_presentation_seconds: int = Field(default=420, ge=60, le=14400, strict=True)
    self_assessment_seconds: int = Field(default=180, ge=60, le=14400, strict=True)
    reflection_seconds: int = Field(default=180, ge=60, le=14400, strict=True)


class CBDTimingPolicy(AssessmentTimingPolicy):
    pass
