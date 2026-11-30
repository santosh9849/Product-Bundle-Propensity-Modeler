from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends
from pymongo.database import Database

from app.api.dependencies import get_current_user
from app.database.connection import get_database
from app.services.analysis_service import get_bundles_and_rules

router = APIRouter(prefix="/recommendations", tags=["Recommendations"])


@router.get("/bundles")
def list_bundles(
    min_lift: float = 1.0,
    dataset_id: Optional[str] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return {"bundles": get_bundles_and_rules(db, str(current_user["_id"]), min_lift=min_lift, dataset_id=dataset_id)}


@router.get("/rules")
def list_rules(
    min_lift: float = 1.0,
    dataset_id: Optional[str] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return {"rules": get_bundles_and_rules(db, str(current_user["_id"]), min_lift=min_lift, dataset_id=dataset_id)}