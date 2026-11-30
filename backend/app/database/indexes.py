from pymongo import ASCENDING, DESCENDING
from pymongo.database import Database

from app.database.collections import (
    USERS_COLLECTION,
    DATASETS_COLLECTION,
    ANALYSES_COLLECTION,
    ASSOCIATION_RULES_COLLECTION,
    INVENTORY_COLLECTION,
    AUDIT_LOGS_COLLECTION,
)


def create_indexes(db: Database) -> None:
    db[USERS_COLLECTION].create_index([("email", ASCENDING)], unique=True)
    db[DATASETS_COLLECTION].create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    db[ANALYSES_COLLECTION].create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    db[ASSOCIATION_RULES_COLLECTION].create_index([("user_id", ASCENDING), ("dataset_id", ASCENDING)])
    db[INVENTORY_COLLECTION].create_index([("user_id", ASCENDING), ("dataset_id", ASCENDING)])
    db[AUDIT_LOGS_COLLECTION].create_index([("timestamp", DESCENDING)])