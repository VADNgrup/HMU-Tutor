from typing import Optional

from beanie import init_beanie
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic_settings import BaseSettings
from pydantic import ConfigDict
import models as models


class Settings(BaseSettings):
    model_config = ConfigDict(env_file=".env", extra="ignore")
    
    DATABASE_URL: Optional[str] = None
    MONGO_URI: Optional[str] = None
    DB_NAME: Optional[str] = None
    MONGO_MAX_POOL_SIZE: int = 50  
    MONGO_MIN_POOL_SIZE: int = 10
    
    HTTP_MAX_CONNECTIONS: int = 100
    HTTP_TIMEOUT: float = 60.0
    MOCK_TUTOR_MODEL: bool = False

    MODEL_NAME: Optional[str] = None
    MODEL_BASE_URL: Optional[str] = None
    MODEL_API_KEY: Optional[str] = None
    

    # JWT
    secret_key: str = "secret"
    algorithm: str = "HS256"
    
    minio_endpoint: Optional[str] = None
    minio_root_user: Optional[str] = None
    minio_root_password: Optional[str] = None


async def initiate_database():
    client = AsyncIOMotorClient(Settings().DATABASE_URL or Settings().MONGO_URI)
    await init_beanie(
       #database=client.get_default_database(), document_models=models.__all__
       database=client[Settings().DB_NAME], document_models=models.__all__
    )
    

