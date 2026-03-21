from pymongo import MongoClient
from pymongo.database import Database
from config.config import Settings

_settings = Settings()
_client: MongoClient = MongoClient(_settings.DATABASE_URL or _settings.MONGO_URI)
mongo_db: Database = _client["HMU-test"]
