from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends
from pymongo.database import Database

from app.api.dependencies import get_current_user
from app.database.connection import get_database
from app.services.analysis_service import (
    get_dashboard_overview_data,
    get_revenue_analytics_data,
    get_seasonal_analytics_data,
    get_inventory_data,
)

router = APIRouter(tags=["Analytics & Inventory"])


@router.get("/dashboard/overview")
def dashboard_overview(
    dataset_id: Optional[str] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return get_dashboard_overview_data(db, str(current_user["_id"]), dataset_id=dataset_id)


@router.get("/revenue")
def revenue_analytics(
    dataset_id: Optional[str] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return get_revenue_analytics_data(db, str(current_user["_id"]), dataset_id=dataset_id)


@router.get("/seasonal")
def seasonal_analytics(
    dataset_id: Optional[str] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return get_seasonal_analytics_data(db, str(current_user["_id"]), dataset_id=dataset_id)


@router.get("/inventory")
def inventory_list(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return get_inventory_data(db, str(current_user["_id"]))


@router.get("/inventory/reorder")
def inventory_reorder(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    data = get_inventory_data(db, str(current_user["_id"]))
    reorder_items = [i for i in data["items"] if i["status"] == "Reorder Required"]
    return {"items": reorder_items}