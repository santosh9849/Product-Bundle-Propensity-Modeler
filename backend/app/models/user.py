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