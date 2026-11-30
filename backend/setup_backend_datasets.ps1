function Write-Utf8NoBom {
    param([string]$RelPath, [string]$Content)
    $fullPath = Join-Path (Get-Location) $RelPath
    $dir = Split-Path $fullPath -Parent
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    [System.IO.File]::WriteAllText($fullPath, $Content, [System.Text.UTF8Encoding]::new($false))
}

Write-Utf8NoBom "app\models\dataset.py" @'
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
'@

Write-Utf8NoBom "app\schemas\dataset_schema.py" @'
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ColumnMappingRequest(BaseModel):
    column_mapping: Dict[str, str] = Field(..., min_length=1)


class DatasetSummaryResponse(BaseModel):
    id: str
    original_filename: str
    dataset_type: str
    currency: str
    row_count: int
    file_size_bytes: int
    status: str
    column_mapping: Optional[Dict[str, str]] = None
    created_at: str


class DatasetPreviewResponse(BaseModel):
    id: str
    original_filename: str
    dataset_type: str
    currency: str
    row_count: int
    file_size_bytes: int
    columns: List[str]
    rows: List[Dict[str, Any]]
    column_mapping: Optional[Dict[str, str]] = None
    status: str
'@

Write-Utf8NoBom "app\services\dataset_service.py" @'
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
'@

Write-Utf8NoBom "app\api\routes\datasets.py" @'
from typing import Any, Dict
from fastapi import APIRouter, Depends, File, Form, UploadFile, status
from pymongo.database import Database

from app.api.dependencies import get_current_user
from app.database.connection import get_database
from app.schemas.dataset_schema import ColumnMappingRequest
from app.services.dataset_service import (
    upload_and_inspect_dataset,
    list_user_datasets,
    get_dataset_preview,
    save_dataset_column_mapping,
    delete_user_dataset,
)

router = APIRouter(prefix="/datasets", tags=["Datasets"])


@router.post("/upload", status_code=status.HTTP_201_CREATED)
def upload_dataset(
    file: UploadFile = File(...),
    dataset_type: str = Form("retail"),
    currency: str = Form("USD"),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return upload_and_inspect_dataset(db, current_user, file, dataset_type, currency)


@router.get("")
def get_datasets(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return {"datasets": list_user_datasets(db, str(current_user["_id"]))}


@router.get("/{dataset_id}/preview")
def preview_dataset(
    dataset_id: str,
    limit: int = 15,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return get_dataset_preview(db, dataset_id, str(current_user["_id"]), limit=limit)


@router.post("/{dataset_id}/map-columns")
def map_dataset_columns(
    dataset_id: str,
    payload: ColumnMappingRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return save_dataset_column_mapping(db, dataset_id, current_user, payload.column_mapping)


@router.delete("/{dataset_id}")
def delete_dataset(
    dataset_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return delete_user_dataset(db, dataset_id, current_user)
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
from app.api.routes import auth, users, admin, datasets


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
app.include_router(datasets.router, prefix=settings.API_V1_PREFIX)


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

Write-Host "Phase 5 dataset upload, preview, and column mapping backend files created!" -ForegroundColor Green