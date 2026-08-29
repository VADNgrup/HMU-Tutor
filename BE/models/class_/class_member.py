from sqlalchemy import String, Boolean, DateTime, ForeignKey, UniqueConstraint, Enum, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from core.database import Base
from sqlalchemy.dialects.postgresql import UUID
import uuid
import enum
class ClassRole(str, enum.Enum):
    TEACHER = "TEACHER"
    RESIDENT = "RESIDENT"

class ClassMember(Base):
    __tablename__ = "class_members"

    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True, nullable=False)
    class_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("classes.id"), primary_key=True, nullable=False)
    class_role: Mapped[ClassRole] = mapped_column(Enum(ClassRole), default=ClassRole.RESIDENT)
    joined_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    # Relationships
    user = relationship("User", back_populates="class_memberships")
    class_ = relationship("Class", back_populates="class_memberships")
    
    __table_args__ = (
        UniqueConstraint("user_id", "class_id", name="uq_user_class"),
    )