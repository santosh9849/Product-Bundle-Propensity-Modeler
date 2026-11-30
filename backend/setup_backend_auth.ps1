function Write-Utf8NoBom {
    param([string]$RelPath, [string]$Content)
    $fullPath = Join-Path (Get-Location) $RelPath
    $dir = Split-Path $fullPath -Parent
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    [System.IO.File]::WriteAllText($fullPath, $Content, [System.Text.UTF8Encoding]::new($false))
}

Write-Utf8NoBom "app\core\security.py" @'
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
import bcrypt
import jwt
from jwt.exceptions import InvalidTokenError

from app.core.config import settings


def hash_password(plain_password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    hashed = bcrypt.hashpw(plain_password.encode("utf-8"), salt)
    return hashed.decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8"),
        )
    except Exception:
        return False


def create_access_token(
    subject: str,
    role: str,
    expires_delta: Optional[timedelta] = None,
) -> str:
    now = datetime.now(timezone.utc)
    expire = now + (
        expires_delta
        if expires_delta is not None
        else timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    payload: Dict[str, Any] = {
        "sub": subject,
        "role": role,
        "iat": now,
        "exp": expire,
    }
    return jwt.encode(
        payload,
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )


def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        return jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
    except InvalidTokenError:
        return None
'@

Write-Utf8NoBom "app\core\permissions.py" @'
from fastapi import HTTPException, status

ROLE_CUSTOMER = "customer"
ROLE_ADMIN = "admin"
VALID_ROLES = {ROLE_CUSTOMER, ROLE_ADMIN}


def ensure_admin(user: dict) -> None:
    if not user or user.get("role") != ROLE_ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges are required for this operation.",
        )


def ensure_resource_owner(resource: dict, user_id: str, resource_name: str = "Resource") -> None:
    if not resource:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"{resource_name} not found.",
        )
    if str(resource.get("user_id")) != str(user_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"You do not have permission to access this {resource_name.lower()}.",
        )
'@

Write-Utf8NoBom "app\schemas\auth_schema.py" @'
from typing import Optional
from pydantic import BaseModel, EmailStr, Field


class UserRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    business_name: Optional[str] = Field(default=None, max_length=150)


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserResponse(BaseModel):
    id: str
    full_name: str
    email: EmailStr
    business_name: Optional[str] = None
    role: str
    is_active: bool
    created_at: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
'@

Write-Utf8NoBom "app\schemas\user_schema.py" @'
from typing import Optional
from pydantic import BaseModel, Field


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    business_name: Optional[str] = Field(default=None, max_length=150)


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)
'@

Write-Utf8NoBom "app\services\audit_service.py" @'
from typing import Any, Dict, Optional
from pymongo.database import Database

from app.database.collections import AUDIT_LOGS_COLLECTION
from app.models.audit_log import build_audit_log_doc


def log_audit_event(
    db: Database,
    action: str,
    user_id: Optional[str] = None,
    user_email: Optional[str] = None,
    resource_type: Optional[str] = None,
    resource_id: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
    status: str = "SUCCESS",
) -> None:
    doc = build_audit_log_doc(
        action=action,
        user_id=user_id,
        user_email=user_email,
        resource_type=resource_type,
        resource_id=resource_id,
        details=details,
        status=status,
    )
    db[AUDIT_LOGS_COLLECTION].insert_one(doc)
'@

Write-Utf8NoBom "app\services\auth_service.py" @'
from typing import Any, Dict
from bson import ObjectId
from fastapi import HTTPException, status
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from app.core.permissions import ROLE_CUSTOMER
from app.core.security import hash_password, verify_password, create_access_token
from app.database.collections import USERS_COLLECTION
from app.models.user import build_user_doc
from app.schemas.auth_schema import UserRegisterRequest, UserLoginRequest
from app.services.audit_service import log_audit_event


def serialize_user(doc: Dict[str, Any]) -> Dict[str, Any]:
    created_at = doc.get("created_at")
    return {
        "id": str(doc["_id"]),
        "full_name": doc["full_name"],
        "email": doc["email"],
        "business_name": doc.get("business_name"),
        "role": doc.get("role", ROLE_CUSTOMER),
        "is_active": doc.get("is_active", True),
        "created_at": created_at.isoformat() if hasattr(created_at, "isoformat") else str(created_at),
    }


def register_user(db: Database, payload: UserRegisterRequest) -> Dict[str, Any]:
    normalized_email = payload.email.strip().lower()
    existing = db[USERS_COLLECTION].find_one({"email": normalized_email})
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user_doc = build_user_doc(
        full_name=payload.full_name,
        email=normalized_email,
        hashed_password=hash_password(payload.password),
        business_name=payload.business_name,
        role=ROLE_CUSTOMER,
        is_active=True,
    )

    try:
        result = db[USERS_COLLECTION].insert_one(user_doc)
    except DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user_doc["_id"] = result.inserted_id
    user_id_str = str(result.inserted_id)

    log_audit_event(
        db=db,
        action="USER_REGISTERED",
        user_id=user_id_str,
        user_email=normalized_email,
        resource_type="user",
        resource_id=user_id_str,
    )

    access_token = create_access_token(subject=user_id_str, role=user_doc["role"])
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": serialize_user(user_doc),
    }


def authenticate_user(db: Database, payload: UserLoginRequest) -> Dict[str, Any]:
    normalized_email = payload.email.strip().lower()
    user_doc = db[USERS_COLLECTION].find_one({"email": normalized_email})

    if not user_doc or not verify_password(payload.password, user_doc.get("hashed_password", "")):
        log_audit_event(
            db=db,
            action="LOGIN_FAILED",
            user_email=normalized_email,
            status="FAILURE",
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user_doc.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This user account has been deactivated. Contact an administrator.",
        )

    user_id_str = str(user_doc["_id"])
    access_token = create_access_token(
        subject=user_id_str,
        role=user_doc.get("role", ROLE_CUSTOMER),
    )

    log_audit_event(
        db=db,
        action="USER_LOGGED_IN",
        user_id=user_id_str,
        user_email=normalized_email,
        resource_type="user",
        resource_id=user_id_str,
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": serialize_user(user_doc),
    }


def get_user_by_id(db: Database, user_id: str) -> Dict[str, Any]:
    if not ObjectId.is_valid(user_id):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid user token.")
    user_doc = db[USERS_COLLECTION].find_one({"_id": ObjectId(user_id)})
    if not user_doc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found.")
    return user_doc
'@

Write-Utf8NoBom "app\services\user_service.py" @'
from datetime import datetime, timezone
from typing import Any, Dict, List
from bson import ObjectId
from fastapi import HTTPException, status
from pymongo.database import Database

from app.core.security import hash_password, verify_password
from app.database.collections import USERS_COLLECTION
from app.schemas.user_schema import ProfileUpdateRequest, PasswordChangeRequest
from app.services.auth_service import serialize_user
from app.services.audit_service import log_audit_event


def update_user_profile(
    db: Database,
    current_user: Dict[str, Any],
    payload: ProfileUpdateRequest,
) -> Dict[str, Any]:
    user_oid = current_user["_id"]
    now = datetime.now(timezone.utc)

    db[USERS_COLLECTION].update_one(
        {"_id": user_oid},
        {
            "$set": {
                "full_name": payload.full_name.strip(),
                "business_name": payload.business_name.strip() if payload.business_name else None,
                "updated_at": now,
            }
        },
    )

    updated = db[USERS_COLLECTION].find_one({"_id": user_oid})
    log_audit_event(
        db=db,
        action="PROFILE_UPDATED",
        user_id=str(user_oid),
        user_email=current_user["email"],
        resource_type="user",
        resource_id=str(user_oid),
    )
    return serialize_user(updated)


def change_user_password(
    db: Database,
    current_user: Dict[str, Any],
    payload: PasswordChangeRequest,
) -> Dict[str, str]:
    if not verify_password(payload.current_password, current_user.get("hashed_password", "")):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )

    user_oid = current_user["_id"]
    db[USERS_COLLECTION].update_one(
        {"_id": user_oid},
        {
            "$set": {
                "hashed_password": hash_password(payload.new_password),
                "updated_at": datetime.now(timezone.utc),
            }
        },
    )

    log_audit_event(
        db=db,
        action="PASSWORD_CHANGED",
        user_id=str(user_oid),
        user_email=current_user["email"],
        resource_type="user",
        resource_id=str(user_oid),
    )
    return {"message": "Password updated successfully."}


def list_all_users(db: Database) -> List[Dict[str, Any]]:
    cursor = db[USERS_COLLECTION].find().sort("created_at", -1)
    return [serialize_user(doc) for doc in cursor]


def toggle_user_active_status(
    db: Database,
    target_user_id: str,
    admin_user: Dict[str, Any],
) -> Dict[str, Any]:
    if not ObjectId.is_valid(target_user_id):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid user ID.")
    if str(admin_user["_id"]) == target_user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot deactivate their own account.",
        )

    target = db[USERS_COLLECTION].find_one({"_id": ObjectId(target_user_id)})
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    new_status = not target.get("is_active", True)
    db[USERS_COLLECTION].update_one(
        {"_id": ObjectId(target_user_id)},
        {"$set": {"is_active": new_status, "updated_at": datetime.now(timezone.utc)}},
    )

    updated = db[USERS_COLLECTION].find_one({"_id": ObjectId(target_user_id)})
    log_audit_event(
        db=db,
        action="USER_STATUS_TOGGLED",
        user_id=str(admin_user["_id"]),
        user_email=admin_user["email"],
        resource_type="user",
        resource_id=target_user_id,
        details={"is_active": new_status},
    )
    return serialize_user(updated)
'@

Write-Utf8NoBom "app\api\dependencies.py" @'
from typing import Any, Dict
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pymongo.database import Database

from app.core.permissions import ensure_admin
from app.core.security import decode_access_token
from app.database.connection import get_database
from app.services.auth_service import get_user_by_id

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Database = Depends(get_database),
) -> Dict[str, Any]:
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(credentials.credentials)
    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_doc = get_user_by_id(db, payload["sub"])
    if not user_doc.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive.",
        )

    user_doc["id"] = str(user_doc["_id"])
    return user_doc


def get_current_admin(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    ensure_admin(current_user)
    return current_user
'@

Write-Utf8NoBom "app\api\routes\auth.py" @'
from typing import Any, Dict
from fastapi import APIRouter, Depends, status
from pymongo.database import Database

from app.api.dependencies import get_current_user
from app.database.connection import get_database
from app.schemas.auth_schema import (
    UserRegisterRequest,
    UserLoginRequest,
    TokenResponse,
    UserResponse,
)
from app.services.auth_service import register_user, authenticate_user, serialize_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegisterRequest, db: Database = Depends(get_database)):
    return register_user(db, payload)


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLoginRequest, db: Database = Depends(get_database)):
    return authenticate_user(db, payload)


@router.get("/me", response_model=UserResponse)
def read_current_user(current_user: Dict[str, Any] = Depends(get_current_user)):
    return serialize_user(current_user)
'@

Write-Utf8NoBom "app\api\routes\users.py" @'
from typing import Any, Dict
from fastapi import APIRouter, Depends
from pymongo.database import Database

from app.api.dependencies import get_current_user
from app.database.connection import get_database
from app.schemas.auth_schema import UserResponse
from app.schemas.user_schema import ProfileUpdateRequest, PasswordChangeRequest
from app.services.user_service import update_user_profile, change_user_password

router = APIRouter(prefix="/users", tags=["Users"])


@router.put("/profile", response_model=UserResponse)
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return update_user_profile(db, current_user, payload)


@router.put("/password")
def update_password(
    payload: PasswordChangeRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return change_user_password(db, current_user, payload)
'@

Write-Utf8NoBom "app\api\routes\admin.py" @'
from typing import Any, Dict
from fastapi import APIRouter, Depends
from pymongo.database import Database

from app.api.dependencies import get_current_admin
from app.database.collections import (
    USERS_COLLECTION,
    DATASETS_COLLECTION,
    ANALYSES_COLLECTION,
    ASSOCIATION_RULES_COLLECTION,
    AUDIT_LOGS_COLLECTION,
)
from app.database.connection import get_database
from app.services.user_service import list_all_users, toggle_user_active_status

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get("/stats")
def get_admin_system_stats(
    admin_user: Dict[str, Any] = Depends(get_current_admin),
    db: Database = Depends(get_database),
):
    return {
        "total_users": db[USERS_COLLECTION].count_documents({}),
        "active_users": db[USERS_COLLECTION].count_documents({"is_active": True}),
        "total_datasets": db[DATASETS_COLLECTION].count_documents({}),
        "total_analyses": db[ANALYSES_COLLECTION].count_documents({}),
        "completed_analyses": db[ANALYSES_COLLECTION].count_documents({"status": "COMPLETED"}),
        "total_association_rules": db[ASSOCIATION_RULES_COLLECTION].count_documents({}),
    }


@router.get("/users")
def admin_list_users(
    admin_user: Dict[str, Any] = Depends(get_current_admin),
    db: Database = Depends(get_database),
):
    return {"users": list_all_users(db)}


@router.patch("/users/{user_id}/toggle-status")
def admin_toggle_user(
    user_id: str,
    admin_user: Dict[str, Any] = Depends(get_current_admin),
    db: Database = Depends(get_database),
):
    return toggle_user_active_status(db, user_id, admin_user)


@router.get("/audit-logs")
def admin_audit_logs(
    limit: int = 50,
    admin_user: Dict[str, Any] = Depends(get_current_admin),
    db: Database = Depends(get_database),
):
    cursor = db[AUDIT_LOGS_COLLECTION].find().sort("timestamp", -1).limit(min(limit, 200))
    logs = []
    for doc in cursor:
        ts = doc.get("timestamp")
        logs.append(
            {
                "id": str(doc["_id"]),
                "user_id": doc.get("user_id"),
                "user_email": doc.get("user_email"),
                "action": doc.get("action"),
                "resource_type": doc.get("resource_type"),
                "resource_id": doc.get("resource_id"),
                "details": doc.get("details", {}),
                "status": doc.get("status", "SUCCESS"),
                "timestamp": ts.isoformat() if hasattr(ts, "isoformat") else str(ts),
            }
        )
    return {"logs": logs}
'@

Write-Utf8NoBom "app\main.py" @'
import sys
from pathlib import Path
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.core.config import settings
from app.core.logging_config import logger
from app.database.connection import (
    connect_to_mongo,
    close_mongo_connection,
    check_mongo_health,
)
from app.database.indexes import create_indexes
from app.api.routes import auth, users, admin


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info(f"Starting {settings.APP_NAME} ({settings.APP_ENV})...")
    _ = settings.upload_path
    _ = settings.log_path

    db = connect_to_mongo()
    create_indexes(db)

    yield

    close_mongo_connection()
    logger.info(f"Shutting down {settings.APP_NAME}...")


app = FastAPI(
    title=settings.APP_NAME,
    description="Multi-tenant business analytics and market basket recommendation platform.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(users.router, prefix=settings.API_V1_PREFIX)
app.include_router(admin.router, prefix=settings.API_V1_PREFIX)


@app.get("/", tags=["Health"])
def root():
    return {
        "application": settings.APP_NAME,
        "status": "running",
        "docs": "/docs",
    }


@app.get("/health", tags=["Health"])
def health_check():
    mongo_ok = check_mongo_health()
    return {
        "status": "healthy" if mongo_ok else "degraded",
        "environment": settings.APP_ENV,
        "database": "connected" if mongo_ok else "disconnected",
    }
'@

Write-Host "Phase 4 backend auth files created!" -ForegroundColor Green