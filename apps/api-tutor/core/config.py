from pydantic_settings import BaseSettings
from pydantic import Field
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

    # ===== LLM =====
    LLM_MODEL: str
    LLM_BASE_URL: str
    LLM_API_KEY: str

    LLM_TIMEOUT_SECONDS: float
    LLM_MAX_RETRIES: int
    LLM_MAX_CONCURRENCY: int
    LLM_CONTEXT_WINDOW: int
    LLM_DEFAULT_MAX_TOKENS: int
    LLM_DEFAULT_TEMPERATURE: float

    LLM_SUPPORTS_STREAMING: bool
    LLM_SUPPORTS_TOOLS: bool
    LLM_SUPPORTS_JSON_OBJECT: bool
    LLM_SUPPORTS_JSON_SCHEMA: bool

    # ===== MinIO =====
    MINIO_ENDPOINT: str = ""
    MINIO_ROOT_USER: str = ""
    MINIO_ROOT_PASSWORD: str = ""
    MINIO_BUCKET: str = ""

    NEO4J_URI: str
    NEO4J_USER: str
    NEO4J_PASSWORD: str
    
    # ===== CORS =====
    ALLOWED_ORIGINS: str = "http://localhost:3000"

    KAFKA_BOOTSTRAP_SERVERS: str = "localhost:8003"
    ADVISOR_API_URL: str = "http://localhost:8002"

    DEBUG: bool = True


    class Config:
        env_file = ".env"
        case_sensitive = True

settings = Settings()
