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