from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List
import pandas as pd
from bson import ObjectId
from fastapi import HTTPException, UploadFile, status
from pymongo.database import Database

from app.core.config import settings
from app.core.permissions import ensure_resource_owner
from app.database.collections import DATASETS_COLLECTION
from app.models.dataset import build_dataset_doc
from app.services.audit_service import log_audit_event

ALLOWED_EXTENSIONS = {".csv", ".xlsx", ".xls"}
ALLOWED_DATASET_TYPES = {"retail", "transaction", "inventory"}
MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024

REQUIRED_FIELDS_BY_TYPE = {
    "transaction": ["transaction_id", "product_name"],
    "retail": ["transaction_id", "product_name", "quantity", "price", "timestamp"],
    "inventory": ["product_name", "warehouse", "stock", "reorder_level"],
}


def _read_dataframe(file_path: Path, ext: str) -> pd.DataFrame:
    try:
        if ext == ".csv":
            return pd.read_csv(file_path)
        return pd.read_excel(file_path)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unable to parse dataset file: {exc}",
        )


def serialize_dataset(doc: Dict[str, Any]) -> Dict[str, Any]:
    created_at = doc.get("created_at")
    return {
        "id": str(doc["_id"]),
        "original_filename": doc["original_filename"],
        "dataset_type": doc["dataset_type"],
        "currency": doc.get("currency", "USD"),
        "row_count": doc.get("row_count", 0),
        "file_size_bytes": doc.get("file_size_bytes", 0),
        "status": doc.get("status", "UPLOADED"),
        "column_mapping": doc.get("column_mapping"),
        "created_at": created_at.isoformat() if hasattr(created_at, "isoformat") else str(created_at),
    }


def upload_and_inspect_dataset(
    db: Database,
    current_user: Dict[str, Any],
    file: UploadFile,
    dataset_type: str,
    currency: str = "USD",
) -> Dict[str, Any]:
    normalized_type = (dataset_type or "").strip().lower()
    if normalized_type not in ALLOWED_DATASET_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="dataset_type must be one of: retail, transaction, inventory.",
        )

    original_name = file.filename or "dataset.csv"
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file format. Please upload a .csv, .xlsx, or .xls file.",
        )

    content = file.file.read()
    file_size = len(content)
    if file_size == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if file_size > MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File size exceeds the 50 MB limit.",
        )

    user_id_str = str(current_user["_id"])
    user_upload_dir = settings.upload_path / user_id_str
    user_upload_dir.mkdir(parents=True, exist_ok=True)

    timestamp_tag = int(datetime.now(timezone.utc).timestamp() * 1000)
    safe_stem = "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in Path(original_name).stem)
    stored_path = user_upload_dir / f"{timestamp_tag}_{safe_stem}{ext}"
    stored_path.write_bytes(content)

    df = _read_dataframe(stored_path, ext)
    if df.empty or len(df.columns) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Dataset contains no rows or no column headers.",
        )

    columns = [str(col).strip() for col in df.columns]
    df.columns = columns
    preview_df = df.head(25).where(pd.notnull(df.head(25)), None)
    preview_rows = preview_df.to_dict(orient="records")

    doc = build_dataset_doc(
        user_id=user_id_str,
        original_filename=original_name,
        stored_path=str(stored_path),
        dataset_type=normalized_type,
        currency=currency or "USD",
        columns=columns,
        row_count=len(df),
        file_size_bytes=file_size,
        preview_rows=preview_rows,
    )

    result = db[DATASETS_COLLECTION].insert_one(doc)
    doc["_id"] = result.inserted_id
    dataset_id_str = str(result.inserted_id)

    log_audit_event(
        db=db,
        action="DATASET_UPLOADED",
        user_id=user_id_str,
        user_email=current_user["email"],
        resource_type="dataset",
        resource_id=dataset_id_str,
        details={"filename": original_name, "dataset_type": normalized_type, "rows": len(df)},
    )

    serialized = serialize_dataset(doc)
    serialized["columns"] = columns
    return serialized


def list_user_datasets(db: Database, user_id: str) -> List[Dict[str, Any]]:
    cursor = db[DATASETS_COLLECTION].find({"user_id": str(user_id)}).sort("created_at", -1)
    return [serialize_dataset(doc) for doc in cursor]


def get_dataset_preview(
    db: Database,
    dataset_id: str,
    user_id: str,
    limit: int = 15,
) -> Dict[str, Any]:
    if not ObjectId.is_valid(dataset_id):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid dataset ID.")

    doc = db[DATASETS_COLLECTION].find_one({"_id": ObjectId(dataset_id)})
    ensure_resource_owner(doc, user_id, "Dataset")

    safe_limit = max(1, min(int(limit), 50))
    return {
        "id": str(doc["_id"]),
        "original_filename": doc["original_filename"],
        "dataset_type": doc["dataset_type"],
        "currency": doc.get("currency", "USD"),
        "row_count": doc.get("row_count", 0),
        "file_size_bytes": doc.get("file_size_bytes", 0),
        "columns": doc.get("columns", []),
        "rows": (doc.get("preview_rows") or [])[:safe_limit],
        "column_mapping": doc.get("column_mapping"),
        "status": doc.get("status", "UPLOADED"),
    }


def save_dataset_column_mapping(
    db: Database,
    dataset_id: str,
    current_user: Dict[str, Any],
    column_mapping: Dict[str, str],
) -> Dict[str, Any]:
    if not ObjectId.is_valid(dataset_id):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid dataset ID.")

    user_id_str = str(current_user["_id"])
    doc = db[DATASETS_COLLECTION].find_one({"_id": ObjectId(dataset_id)})
    ensure_resource_owner(doc, user_id_str, "Dataset")

    dataset_type = doc["dataset_type"]
    required_fields = REQUIRED_FIELDS_BY_TYPE.get(dataset_type, [])
    available_columns = set(doc.get("columns", []))

    cleaned_mapping: Dict[str, str] = {}
    for internal_key, csv_col in column_mapping.items():
        if csv_col and csv_col.strip():
            col_name = csv_col.strip()
            if col_name not in available_columns:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Mapped column '{col_name}' does not exist in dataset.",
                )
            cleaned_mapping[internal_key] = col_name

    for req_field in required_fields:
        if req_field not in cleaned_mapping:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Missing required column mapping for '{req_field}' ({dataset_type} dataset).",
            )

    now = datetime.now(timezone.utc)
    db[DATASETS_COLLECTION].update_one(
        {"_id": ObjectId(dataset_id)},
        {
            "$set": {
                "column_mapping": cleaned_mapping,
                "status": "MAPPED",
                "updated_at": now,
            }
        },
    )

    log_audit_event(
        db=db,
        action="DATASET_COLUMNS_MAPPED",
        user_id=user_id_str,
        user_email=current_user["email"],
        resource_type="dataset",
        resource_id=dataset_id,
        details={"column_mapping": cleaned_mapping},
    )

    updated = db[DATASETS_COLLECTION].find_one({"_id": ObjectId(dataset_id)})
    return serialize_dataset(updated)


def delete_user_dataset(
    db: Database,
    dataset_id: str,
    current_user: Dict[str, Any],
) -> Dict[str, str]:
    if not ObjectId.is_valid(dataset_id):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid dataset ID.")

    user_id_str = str(current_user["_id"])
    doc = db[DATASETS_COLLECTION].find_one({"_id": ObjectId(dataset_id)})
    ensure_resource_owner(doc, user_id_str, "Dataset")

    stored_path = doc.get("stored_path")
    if stored_path:
        try:
            Path(stored_path).unlink(missing_ok=True)
        except OSError:
            pass

    from app.database.collections import (
        ANALYSES_COLLECTION,
        ASSOCIATION_RULES_COLLECTION,
        INVENTORY_COLLECTION,
    )

    db[ANALYSES_COLLECTION].delete_many({"user_id": user_id_str, "dataset_id": dataset_id})
    db[ASSOCIATION_RULES_COLLECTION].delete_many({"user_id": user_id_str, "dataset_id": dataset_id})
    db[INVENTORY_COLLECTION].delete_many({"user_id": user_id_str, "dataset_id": dataset_id})
    db[DATASETS_COLLECTION].delete_one({"_id": ObjectId(dataset_id)})

    log_audit_event(
        db=db,
        action="DATASET_DELETED",
        user_id=user_id_str,
        user_email=current_user["email"],
        resource_type="dataset",
        resource_id=dataset_id,
    )
    return {"message": "Dataset deleted successfully."}
import time as _ds_list_time
_DS_LIST_CACHE = {}
_DS_LIST_TTL = 60.0

_orig_list_user_datasets = list_user_datasets
def list_user_datasets(db, user_id: str):
    key = str(user_id)
    now = _ds_list_time.monotonic()
    hit = _DS_LIST_CACHE.get(key)
    if hit and (now - hit[0]) < _DS_LIST_TTL:
        return hit[1]
    val = _orig_list_user_datasets(db, user_id)
    if len(_DS_LIST_CACHE) > 256:
        oldest = next(iter(_DS_LIST_CACHE))
        _DS_LIST_CACHE.pop(oldest, None)
    _DS_LIST_CACHE[key] = (now, val)
    return val
