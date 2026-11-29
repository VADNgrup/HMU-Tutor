import os
from typing import Optional

from pydantic import ConfigDict
from pydantic_settings import BaseSettings

_ENV_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env")


class Settings(BaseSettings):
    model_config = ConfigDict(env_file=_ENV_PATH, extra="ignore")
    
    DATABASE_URL: Optional[str] = None
    MONGO_URI: Optional[str] = None
    DB_NAME: Optional[str] = None
    MONGO_MAX_POOL_SIZE: int = 50  
    MONGO_MIN_POOL_SIZE: int = 10
    
    MODEL_NAME: Optional[str] = None
    MODEL_BASE_URL: Optional[str] = None
    MODEL_API_KEY: Optional[str] = None
    

    secret_key: str = "secret"
    algorithm: str = "HS256"

    GOOGLE_CLIENT_ID: Optional[str] = None
    GOOGLE_CLIENT_SECRET: Optional[str] = None
    GOOGLE_REDIRECT_URI: Optional[str] = None
    SESSION_COOKIE_NAME: str = "session_id"
    SESSION_EXPIRE_HOURS: int = 7
    ALLOWED_ORIGINS: str = "http://localhost:3000,http://localhost:5175"

    MINIO_ENDPOINT: Optional[str] = None
    MINIO_PUBLIC_URL: Optional[str] = None
    MINIO_REGION: str = "us-east-1"
    MINIO_ROOT_USER: Optional[str] = None
    MINIO_ROOT_PASSWORD: Optional[str] = None
    MINIO_BUCKET: Optional[str] = None

    AUDIO_STT_BASE_URL: Optional[str] = "https://api.groq.com/openai/v1"
    AUDIO_STT_API_KEY: Optional[str] = None
    GROQ_API_KEY: Optional[str] = None
    AUDIO_STT_MODEL: Optional[str] = None
    AUDIO_STT_TRANSCRIPT_PATH: str = "/audio/transcriptions"
    AUDIO_STT_TIMEOUT: float = 180.0
    AUDIO_TTS_BASE_URL: Optional[str] = None
    AUDIO_TTS_API_KEY: Optional[str] = None
    AUDIO_TTS_MODEL: Optional[str] = None
    AUDIO_TTS_VOICE: Optional[str] = None
    AUDIO_TTS_TIMEOUT: float = 60.0
    ENABLE_VOICE_TTS: bool = True
    KAFKA_BOOTSTRAP_SERVERS: str = "localhost:8003"

