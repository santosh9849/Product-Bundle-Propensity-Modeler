from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from pymongo.database import Database

from app.api.dependencies import get_current_user
from app.database.connection import get_database
from app.services.consumer_service import (
    get_consumer_bundles,
    get_consumer_offers,
    get_consumer_recommendations,
    record_consumer_purchase,
)

router = APIRouter(prefix="/consumer", tags=["Consumer"])


class PurchaseRecordRequest(BaseModel):
    products: List[str] = Field(..., min_length=1, description="List of purchased product names")


def _verify_consumer_access(current_user: Dict[str, Any]) -> None:
    role = str(current_user.get("role") or "").strip().lower()
    if role == "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Use the owner/admin workspace for administrative analytics.",
        )


@router.get("/recommendations")
def consumer_recommendations(
    dataset_id: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = Query(default=20, ge=1, le=100),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    _verify_consumer_access(current_user)
    return get_consumer_recommendations(
        db, current_user, dataset_id=dataset_id, search=search, limit=limit
    )


@router.get("/offers")
def consumer_offers(
    dataset_id: Optional[str] = None,
    limit: int = Query(default=15, ge=1, le=100),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    _verify_consumer_access(current_user)
    return get_consumer_offers(db, current_user, dataset_id=dataset_id, limit=limit)


@router.get("/bundles")
def consumer_bundles(
    dataset_id: Optional[str] = None,
    min_lift: float = Query(default=1.0, ge=0.0),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    _verify_consumer_access(current_user)
    return get_consumer_bundles(
        db, current_user, dataset_id=dataset_id, min_lift=min_lift, limit=limit
    )


@router.post("/purchases", status_code=status.HTTP_201_CREATED)
def add_consumer_purchase(
    payload: PurchaseRecordRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    _verify_consumer_access(current_user)
    return record_consumer_purchase(db, current_user, payload.products)
