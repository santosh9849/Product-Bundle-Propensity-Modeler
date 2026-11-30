from datetime import datetime, timezone
from typing import Any, Dict, List, Optional


def build_dataset_doc(
    user_id: str,
    original_filename: str,
    stored_path: str,
    dataset_type: str,
    currency: str,
    columns: List[str],
    row_count: int,
    file_size_bytes: int,
    preview_rows: List[Dict[str, Any]],
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    return {
        "user_id": str(user_id),
        "original_filename": original_filename,
        "stored_path": stored_path,
        "dataset_type": dataset_type,
        "currency": currency.upper() if currency else "USD",
        "columns": columns,
        "row_count": int(row_count),
        "file_size_bytes": int(file_size_bytes),
        "preview_rows": preview_rows,
        "column_mapping": None,
        "status": "UPLOADED",
        "created_at": now,
        "updated_at": now,
    }