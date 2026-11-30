from typing import Any, Dict
from bson import ObjectId
from fastapi import HTTPException, status
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from app.core.permissions import ROLE_CUSTOMER, ROLE_OWNER, VALID_ROLES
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

    requested_role = str(getattr(payload, "role", ROLE_OWNER) or ROLE_OWNER).strip().lower()
    if requested_role not in {ROLE_CUSTOMER, ROLE_OWNER} or requested_role not in VALID_ROLES:
        requested_role = ROLE_CUSTOMER

    user_doc = build_user_doc(
        full_name=payload.full_name,
        email=normalized_email,
        hashed_password=hash_password(payload.password),
        business_name=payload.business_name,
        role=requested_role,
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
