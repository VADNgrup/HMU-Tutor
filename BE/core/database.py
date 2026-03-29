from motor.motor_asyncio import AsyncIOMotorClient
from beanie import init_beanie
import models as models
from config.config import Settings


class Database:
    client: AsyncIOMotorClient = None
    db = None

db = Database()

async def connect_to_mongo():
    if db.client is None:
        settings = Settings()
        db.client = AsyncIOMotorClient(
            settings.DATABASE_URL or settings.MONGO_URI,
            maxPoolSize=settings.MONGO_MAX_POOL_SIZE,
            minPoolSize=settings.MONGO_MIN_POOL_SIZE,
        )
        db.db = db.client[settings.DB_NAME]
        await init_beanie(database=db.db, document_models=models.__all__)
        print("MongoDB Connected & Beanie initialized")

async def close_mongo():
    if db.client:
        db.client.close()
        db.client = None
        db.db = None
        print("MongoDB Closed")

def get_database():
    return db.db
