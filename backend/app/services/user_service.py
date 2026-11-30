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