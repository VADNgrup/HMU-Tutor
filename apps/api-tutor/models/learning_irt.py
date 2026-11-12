from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

ContentStatus = Literal["DRAFT", "PUBLISHED", "ARCHIVED"]

class IRTNode(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, extra="forbid")
    loading: float = Field(default=1.0, gt=0)
    mean: float = 0.0
    sd: float = Field(default=1.0, gt=0)
    cutpoints: list[float] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_cutpoints(self):
        if self.cutpoints and (len(self.cutpoints) != 5 or any(
                left >= right for left, right in zip(self.cutpoints, self.cutpoints[1:]))):
            raise ValueError("Provide five increasing milestone cutpoints")
        return self

class IRTPolicy(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, extra="forbid")
    model_version: str = Field(min_length=1)
    k: int = Field(default=30, ge=1)
    min_evidence: int = Field(default=5, ge=1)
    q: float = Field(default=0.8, gt=0.5, lt=1)
    max_sd: float = Field(default=1.0, gt=0)

class IRTItem(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, extra="forbid")
    model_version: str = Field(min_length=1)
    measurement_topic_code: str = Field(min_length=1)
    model: Literal["2pl", "gpcm"] = "2pl"
    a: float = Field(gt=0)
    b: float = 0.0  
    eta: float = 0.0
    tau: list[float] = Field(default_factory=list)
    score_values: list[int] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_categories(self):
        if self.model == "gpcm":
            if (len(self.score_values) < 2 or len(self.tau) != len(self.score_values) - 1
                    or any(a >= b for a, b in zip(self.score_values, self.score_values[1:]))):
                raise ValueError("GPCM requires ordered score_values and one tau per category step")
            if abs(sum(self.tau)) > 1e-6:
                raise ValueError("GPCM tau must sum to zero (eta is the item location)")
        return self

class IRTEstimate(BaseModel):
    theta: float | None = None
    sd: float | None = None
    evidence_count: int = 0
    milestone_probabilities: list[float] = Field(default_factory=list)
    status: Literal["uncalibrated", "insufficient_evidence", "insufficient_precision", "below_first_milestone", "estimated"] = "uncalibrated"
