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