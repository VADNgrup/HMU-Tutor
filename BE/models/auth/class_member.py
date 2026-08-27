from sqlalchemy import String, Boolean, DateTime, ForeignKey, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from core.database import Base
from sqlalchemy.dialects.postgresql import UUID
import uuid

class ClassMember(Base):
    __tablename__ = "class_members"

    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    class_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("classes.id"), nullable=False)
    joined_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    # Relationships
    user = relationship("User", back_populates="class_memberships")
    class_ = relationship("Class", back_populates="class_memberships")
    
    __table_args__ = (
        UniqueConstraint("user_id", "class_id", name="uq_user_class"),
    )