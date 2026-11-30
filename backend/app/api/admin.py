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