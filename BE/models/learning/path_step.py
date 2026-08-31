import enum
from sqlalchemy import String, ForeignKey, Integer, Text, DateTime, func, Enum, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from core.database import Base
import uuid

class StepStatus(str, enum.Enum):
    PENDING = "PENDING"
    IN_PROGRESS = "IN_PROGRESS"
    MASTERED = "MASTERED"

class LearningPathStep(Base):
    __tablename__ = "lp_path_steps"

    profile_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("learning_profiles.id"), nullable=False)
    
    step_order: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[StepStatus] = mapped_column(Enum(StepStatus), default=StepStatus.PENDING)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True) 
    content: Mapped[str | None] = mapped_column(Text, nullable=True) 

    created_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[DateTime | None] = mapped_column(DateTime(timezone=True), onupdate=func.now(), nullable=True)
        
    profile = relationship("LearningProfile", back_populates="path_steps")