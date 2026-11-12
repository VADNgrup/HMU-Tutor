from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

ContentStatus = Literal["DRAFT", "PUBLISHED", "ARCHIVED"]

class IRTNode(BaseModel):
    # Topic/competency: theta_con = loading * theta_cha + epsilon,
    # epsilon ~ Normal(mean, sd^2). epsilon là biến ngẫu nhiên; sd là sigma_epsilon.
    # Domain: theta_D ~ Normal(mean, sd^2), tức mean = mu_D, sd = sigma_D.
    model_config = ConfigDict(allow_inf_nan=False, extra="forbid")
    loading: float = Field(default=1.0, gt=0)  # lambda_T hoặc lambda_C; không dùng ở domain.
    mean: float = 0.0  # Trung bình epsilon (thường bằng 0), hoặc trung bình prior domain.
    sd: float = Field(default=1.0, gt=0)  # Độ lệch chuẩn, không phải phương sai hay epsilon.
    cutpoints: list[float] = Field(default_factory=list)  # c_1,...,c_5: ngưỡng latent của milestone.

    @model_validator(mode="after")
    def validate_cutpoints(self):
        if self.cutpoints and (len(self.cutpoints) != 5 or any(
                left >= right for left, right in zip(self.cutpoints, self.cutpoints[1:]))):
            raise ValueError("Provide five increasing milestone cutpoints")
        return self

class IRTPolicy(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, extra="forbid")
    model_version: str = Field(min_length=1)  # Phiên bản hiệu chuẩn; evidence phải cùng phiên bản.
    k: int = Field(default=30, ge=1)  # K evidence hợp lệ gần nhất cho mỗi cặp topic–competency.
    min_evidence: int = Field(default=5, ge=1)  # N_min: chỉ chặn phân loại level ở tầng topic.
    q: float = Field(default=0.8, gt=0.5, lt=1)  # Yêu cầu P(theta >= c_l | evidence) >= q.
    max_sd: float = Field(default=1.0, gt=0)  # SD posterior tối đa để kết luận level.

class IRTItem(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, extra="forbid")
    model_version: str = Field(min_length=1)
    measurement_topic_code: str = Field(min_length=1)  # Topic kiểm tra cấu hình; không giới hạn phân phối evidence.
    model: Literal["2pl", "gpcm"] = "2pl"
    a: float = Field(gt=0)  # a_i: độ phân biệt, dùng cho cả 2PL và GPCM.
    b: float = 0.0  # b_i: intercept 2PL, P(đúng | theta) = sigmoid(a * theta - b).
    eta: float = 0.0  # eta_i: vị trí/độ khó chung của item GPCM.
    tau: list[float] = Field(default_factory=list)  # tau_is: bước GPCM; tổng bằng 0, số bước = số mức - 1.
    score_values: list[int] = Field(default_factory=list)  # Điểm gốc tăng dần; chỉ số là category k = 0,...,m.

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
    theta: float | None = None  # EAP = E[theta | evidence].
    sd: float | None = None  # SD posterior; khác sd cấu hình trong IRTNode.
    evidence_count: int = 0  # Số evidence trong cửa sổ; ở cha là tổng từ các nhánh con.
    milestone_probabilities: list[float] = Field(default_factory=list)  # P(theta >= c_l | evidence), l = 1,...,5.
    status: Literal["uncalibrated", "insufficient_evidence", "insufficient_precision", "below_first_milestone", "estimated"] = "uncalibrated"
