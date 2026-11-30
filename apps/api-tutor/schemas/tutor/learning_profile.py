from pydantic import BaseModel, field_validator
from typing import Optional, List, Any, Literal
from datetime import datetime
from beanie import PydanticObjectId
from models.tutor.learning_profile import FrameworkProgress
from pydantic import Field

class UserInfo(BaseModel):
    id: str
    full_name: str
    role: str

    @field_validator('id', mode='before')
    @classmethod
    def convert_id_to_str(cls, v):
        if v is not None:
            return str(v)
        return v

class LearningProfileResponse(BaseModel):
    id: str
    user_id: str
    specialty_code: str | None = None
    user_info: UserInfo
    framework_progress: list[FrameworkProgress] = Field(default_factory=list)
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True
    
    @field_validator('id', 'user_id', mode='before')
    @classmethod
    def convert_id_to_str(cls, v):
        if v is not None:
            return str(v)
        return v


class LearningPathStepResponse(BaseModel):
    id: str
    step_order: int
    section: Literal["reinforcement", "unassessed"] = "reinforcement"
    reason: Optional[str] = None
    content: Optional[dict[str, Any]] = None
    created_at: datetime

    class Config:
        from_attributes = True
    
    @field_validator('id', mode='before')
    @classmethod
    def convert_id_to_str(cls, v):
        if v is not None:
            return str(v)
        return v

class ProfileWithPathResponse(BaseModel):
    profile: LearningProfileResponse
    current_path: List[LearningPathStepResponse]

class ClassLearningPathAggregateResponse(BaseModel):
    class_id: str
    total_residents: int
    profiles_with_paths: List[ProfileWithPathResponse]

    @field_validator('class_id', mode='before')
    @classmethod
    def convert_id_to_str(cls, v):
        if v is not None:
            return str(v)
        return v


class TopicCompetencyDetail(BaseModel):
    code: str
    name: str = ""


class TopicActivityItem(BaseModel):
    id: str
    code: str
    title: str
    type: str  # "theory_test" | "mini_cex" | "cbd"

class TopicInCurriculum(BaseModel):
    code: str
    name: str
    description: str = ""
    status: str = "DRAFT"
    competency_codes: list[str] = Field(default_factory=list)
    competencies: list[TopicCompetencyDetail] = Field(default_factory=list)
    current_level: Optional[int] = None
    is_mastered: bool = False
    is_in_progress: bool = False
    is_locked: bool = False
    prerequisite_codes: list[str] = Field(default_factory=list)
    prerequisite_names: list[str] = Field(default_factory=list)
    theory_tests: list[TopicActivityItem] = Field(default_factory=list)
    minicex_cases: list[TopicActivityItem] = Field(default_factory=list)
    cbd_cases: list[TopicActivityItem] = Field(default_factory=list)


class CourseInCurriculum(BaseModel):
    code: str
    name: str
    round: int
    topics: list[TopicInCurriculum] = Field(default_factory=list)
    completed_topics: int = 0
    total_topics: int = 0
    progress_percentage: float = 0.0


class AICurriculumAdvice(BaseModel):
    priority_order: list[str] = Field(
        default_factory=list,
        description="Danh sách mã các học phần hoặc mã chuyên đề được AI đề xuất ưu tiên học trước"
    )
    analysis_summary: str = Field(
        description="Nhận xét tổng quan của AI về tiến độ và năng lực của học viên"
    )
    semester_recommendations: list[dict[str, Any]] = Field(
        default_factory=list,
        description="Lộ trình gợi ý phân bổ theo các kỳ hoặc giai đoạn (năm 1, năm 2, năm 3)"
    )
    weak_areas_highlight: list[str] = Field(
        default_factory=list,
        description="Các mảng kiến thức trọng tâm cần củng cố xuyên suốt khóa học"
    )


class CompetencyTreeNode(BaseModel):
    id: str
    code: str
    name: str
    type: str  # "framework" | "domain" | "competency" | "topic"
    competency_type: Optional[str] = None  # "KNOWLEDGE" | "SKILL"
    level: Optional[int] = None
    topics_count: int = 0
    theory_tests_count: int = 0
    minicex_count: int = 0
    cbd_count: int = 0
    children: list["CompetencyTreeNode"] = Field(default_factory=list)


class LongTermCurriculumPathResponse(BaseModel):
    curriculum_id: str
    curriculum_code: str
    curriculum_name: str
    specialty_code: str
    version: int
    total_courses: int
    total_topics: int
    completed_topics: int
    overall_progress_percentage: float
    courses: list[CourseInCurriculum] = Field(default_factory=list)
    ai_advice: Optional[AICurriculumAdvice] = None
    competency_tree: Optional[CompetencyTreeNode] = None


