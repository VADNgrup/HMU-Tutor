from motor.motor_asyncio import AsyncIOMotorClient
from beanie import init_beanie
from core.config import settings
from models.lecture import InteractiveLecture

_client = None


async def init_db():
    global _client
    _client = AsyncIOMotorClient(settings.DATABASE_URL)
    db = _client[settings.DATABASE_NAME] if settings.DATABASE_NAME else _client.get_default_database()
    await init_beanie(database=db, document_models=[InteractiveLecture])
    return db


def get_mongo_db():
    if _client is None:
        return None
    return _client[settings.DATABASE_NAME] if settings.DATABASE_NAME else _client.get_default_database()
