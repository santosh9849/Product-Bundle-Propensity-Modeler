from typing import Optional
from pymongo import MongoClient
from pymongo.database import Database

from app.core.config import settings
from app.core.logging_config import logger

_client: Optional[MongoClient] = None
_db: Optional[Database] = None


def connect_to_mongo() -> Database:
    global _client, _db
    if _db is None:
        _client = MongoClient(settings.MONGO_URI, serverSelectionTimeoutMS=5000)
        _db = _client[settings.MONGO_DB_NAME]
        logger.info(f"Connected to MongoDB database '{settings.MONGO_DB_NAME}'.")
    return _db


def get_database() -> Database:
    if _db is None:
        return connect_to_mongo()
    return _db


def close_mongo_connection() -> None:
    global _client, _db
    if _client is not None:
        _client.close()
        _client = None
        _db = None
        logger.info("Closed MongoDB connection.")


def check_mongo_health() -> bool:
    try:
        db = get_database()
        db.command("ping")
        return True
    except Exception as exc:
        logger.warning(f"MongoDB health check failed: {exc}")
        return False