from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from beanie import Document
from pydantic import BaseModel, Field, model_validator
from pymongo import IndexModel


class SlideElement(BaseModel):
    id: str
    type: str
    x: float = 4.0
    y: float = 20.0
    w: float = 92.0
    h: float = 30.0
    content: str = ""
    style: Dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="before")
    @classmethod
    def normalize_fields(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if "x" not in data and "left" in data:
                data["x"] = data["left"]
            if "y" not in data and "top" in data:
                data["y"] = data["top"]
            if "w" not in data and "width" in data:
                data["w"] = data["width"]
            if "h" not in data and "height" in data:
                data["h"] = data["height"]
            if "content" not in data:
                data["content"] = data.get("text") or ""
        return data


class QuizOption(BaseModel):
    key: str
    text: str


class SceneQuiz(BaseModel):
    question: str
    options: List[QuizOption] = Field(default_factory=list)
    correct_key: str
    explanation: str


class SceneAction(BaseModel):
    type: str
    target_element_id: Optional[str] = None
    speaker: Optional[str] = "Giảng viên lâm sàng"
    text: Optional[str] = None
    quiz: Optional[SceneQuiz] = None


class LectureScene(BaseModel):
    scene_id: str
    scene_type: str = "slide"
    title: str
    subtitle: Optional[str] = None
    background: str = "#FFFFFF"
    interactive_html: Optional[str] = None
    interactive_spec: Optional[Dict[str, Any]] = None
    elements: List[SlideElement] = Field(default_factory=list)
    actions: List[SceneAction] = Field(default_factory=list)


class InteractiveLecture(Document):
    topic_code: str
    topic_name: str
    title: str
    summary: str
    duration_minutes: int = 10
    source_type: str = "WIKIPAGE"
    source_refs: List[str] = Field(default_factory=list)
    scenes: List[LectureScene] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "interactive_lectures"
        indexes = [
            IndexModel([("topic_code", 1)]),
            IndexModel([("created_at", 1)], expireAfterSeconds=86400),
        ]
