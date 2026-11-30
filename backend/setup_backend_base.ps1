function Write-Utf8NoBom {
    param([string]$RelPath, [string]$Content)
    $fullPath = Join-Path (Get-Location) $RelPath
    $dir = Split-Path $fullPath -Parent
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    [System.IO.File]::WriteAllText($fullPath, $Content, [System.Text.UTF8Encoding]::new($false))
}

Write-Utf8NoBom "app\__init__.py" ""
Write-Utf8NoBom "app\core\__init__.py" ""
Write-Utf8NoBom "app\database\__init__.py" ""
Write-Utf8NoBom "app\models\__init__.py" ""

Write-Utf8NoBom "app\core\config.py" @'
import os
from pathlib import Path
from typing import List


class Settings:
    APP_NAME: str = os.getenv("APP_NAME", "Product Bundle Propensity Modeler")
    APP_ENV: str = os.getenv("APP_ENV", "development")
    API_V1_PREFIX: str = os.getenv("API_V1_PREFIX", "/api/v1")

    MONGO_URI: str = os.getenv("MONGO_URI", "mongodb://localhost:27017")
    MONGO_DB_NAME: str = os.getenv("MONGO_DB_NAME", "bundle_propensity_db")

    JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY", "dev-secret-key-change-in-production")
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))

    CORS_ORIGINS: str = os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://192.168.1.11:5173",
    )

    UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", "uploads")
    LOG_DIR: str = os.getenv("LOG_DIR", "logs")

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def upload_path(self) -> Path:
        p = Path(self.UPLOAD_DIR)
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def log_path(self) -> Path:
        p = Path(self.LOG_DIR)
        p.mkdir(parents=True, exist_ok=True)
        return p


settings = Settings()
'@

Write-Utf8NoBom "app\core\logging_config.py" @'
import logging
import sys
from pathlib import Path

LOG_DIR = Path("logs")
LOG_DIR.mkdir(parents=True, exist_ok=True)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler(LOG_DIR / "app.log", encoding="utf-8"),
    ],
)

logger = logging.getLogger("bundle_propensity")
'@

Write-Utf8NoBom "app\database\collections.py" @'
USERS_COLLECTION = "users"
DATASETS_COLLECTION = "datasets"
ANALYSES_COLLECTION = "analyses"
ASSOCIATION_RULES_COLLECTION = "association_rules"
INVENTORY_COLLECTION = "inventory_items"
AUDIT_LOGS_COLLECTION = "audit_logs"
'@

Write-Utf8NoBom "app\database\connection.py" @'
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
'@

Write-Utf8NoBom "app\database\indexes.py" @'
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
'@

Write-Utf8NoBom "app\models\user.py" @'
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from app.core.permissions import ROLE_CUSTOMER


def build_user_doc(
    full_name: str,
    email: str,
    hashed_password: str,
    business_name: Optional[str] = None,
    role: str = ROLE_CUSTOMER,
    is_active: bool = True,
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    return {
        "full_name": full_name.strip(),
        "email": email.strip().lower(),
        "hashed_password": hashed_password,
        "business_name": business_name.strip() if business_name else None,
        "role": role,
        "is_active": is_active,
        "created_at": now,
        "updated_at": now,
    }
'@

Write-Utf8NoBom "app\models\audit_log.py" @'
from datetime import datetime, timezone
from typing import Any, Dict, Optional


def build_audit_log_doc(
    action: str,
    user_id: Optional[str] = None,
    user_email: Optional[str] = None,
    resource_type: Optional[str] = None,
    resource_id: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
    status: str = "SUCCESS",
) -> Dict[str, Any]:
    return {
        "user_id": user_id,
        "user_email": user_email,
        "action": action,
        "resource_type": resource_type,
        "resource_id": resource_id,
        "details": details or {},
        "status": status,
        "timestamp": datetime.now(timezone.utc),
    }
'@

Write-Host "Base backend core, database, and model files written!" -ForegroundColor Green