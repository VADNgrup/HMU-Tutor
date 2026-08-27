# app/models/auth/class.py
from sqlalchemy import String, Boolean, DateTime, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from core.database import Base

class Class(Base):
    __tablename__ = "classes"

    name: Mapped[str] = mapped_column(String(255), nullable=False)  
    academic_year: Mapped[str] = mapped_column(String(50), nullable=False)  
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    
    created_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[DateTime | None] = mapped_column(DateTime(timezone=True), onupdate=func.now(), nullable=True)
    
    # Relationships
    class_memberships = relationship("ClassMember", back_populates="class_", cascade="all, delete-orphan")
