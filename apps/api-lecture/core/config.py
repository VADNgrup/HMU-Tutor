from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    PORT: int = 8004
    DATABASE_URL: str
    DATABASE_NAME: Optional[str] = None

    LLM_MODEL: str = "gpt-4o-mini"
    LLM_BASE_URL: str
    LLM_API_KEY: str
    LLM_TIMEOUT_SECONDS: float = 90.0

    MINIO_ENDPOINT: str = ""
    MINIO_ROOT_USER: str = ""
    MINIO_ROOT_PASSWORD: str = ""
    MINIO_BUCKET: str = ""

    NEO4J_URI: str = ""
    NEO4J_USER: str = ""
    NEO4J_PASSWORD: str = ""

    ALLOWED_ORIGINS: str = "http://localhost:3000"

    class Config:
        env_file = ".env"
        extra = "ignore"
        case_sensitive = True


settings = Settings()
