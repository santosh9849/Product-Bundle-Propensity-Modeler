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