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