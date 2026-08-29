# app/models/auth/specialty.py
from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column, relationship
from core.database import Base

class Specialty(Base):
    __tablename__ = "specialties"

    name: Mapped[str] = mapped_column(String(255), nullable=False)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    major_specialty: Mapped[str] = mapped_column(String(255), nullable=False)  
    
    # Relationships
    users = relationship("User", back_populates="specialty")
    