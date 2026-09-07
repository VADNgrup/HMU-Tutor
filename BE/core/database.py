from typing import AsyncGenerator
from beanie import init_beanie
from core.config import settings
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
import models

client: AsyncIOMotorClient | None = None
database: AsyncIOMotorDatabase | None = None

# def _database_name_from_url() -> str:
#     if settings.DATABASE_NAME:
#         return settings.DATABASE_NAME
#     parsed = urlparse(settings.DATABASE_URL)
#     db_name = parsed.path.lstrip("/")
#     if not db_name:
#         raise ValueError("DATABASE_NAME is required when DATABASE_URL has no database path")
#     return db_name

async def init_db() -> None:
    global client, database
    client = AsyncIOMotorClient(settings.DATABASE_URL)
    database = client[settings.DATABASE_NAME]
    await init_beanie(
        database=database,
        document_models=models.__all__
    )

async def close_db() -> None:
    if client:
        client.close()

async def get_db() -> AsyncGenerator[AsyncIOMotorDatabase, None]:
    if database is None:
        raise RuntimeError("Database is not initialized")
    yield database
