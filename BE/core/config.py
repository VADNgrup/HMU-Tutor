from pydantic_settings import BaseSettings
from typing import Optional

class Settings(BaseSettings):
    # ===== Database =====
    DATABASE_URL: str
    DATABASE_NAME: Optional[str] = None
    
    # ===== Security =====
    SECRET_KEY: str  
    BCRYPT_ROUNDS: int = 12
    SESSION_COOKIE_NAME: str = "session_id"
    SESSION_EXPIRE_HOURS: int = 7
    
    # ===== Google OAuth =====
    GOOGLE_CLIENT_ID: str
    GOOGLE_CLIENT_SECRET: str
    GOOGLE_REDIRECT_URI: str
    
    # ===== CORS =====
    ALLOWED_ORIGINS: str = "http://localhost:3000"

    DEBUG: bool = True

    class Config:
        env_file = ".env"
        case_sensitive = True

settings = Settings()
