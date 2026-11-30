from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from pymongo.database import Database

from app.api.dependencies import get_current_user
from app.database.connection import get_database
from app.services.analysis_service import (
    bulk_import_product_costs,
    get_dashboard_overview_data,
    get_inventory_data,
    get_owner_profit_analytics,
    get_revenue_analytics_data,
    get_seasonal_analytics_data,
    list_product_costs,
    upsert_product_cost,
)

router = APIRouter(tags=["Analytics & Inventory"])


class ProductCostInput(BaseModel):
    product_name: str = Field(..., min_length=1)
    unit_cost: float = Field(..., ge=0)


class BulkProductCostInput(BaseModel):
    items: List[ProductCostInput] = Field(..., min_length=1)


def _ensure_owner_workspace_access(current_user: Dict[str, Any]) -> None:
    role = str(current_user.get("role") or "").strip().lower()
    if role == "customer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Company owner authorization is required for profit and business analytics.",
        )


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


@router.get("/owner/profit")
def owner_profit(
    dataset_id: Optional[str] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    _ensure_owner_workspace_access(current_user)
    return get_owner_profit_analytics(db, str(current_user["_id"]), dataset_id=dataset_id)


@router.get("/owner/revenue")
def owner_revenue(
    dataset_id: Optional[str] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    _ensure_owner_workspace_access(current_user)
    data = get_owner_profit_analytics(db, str(current_user["_id"]), dataset_id=dataset_id)
    return {
        "dataset_id": data.get("dataset_id"),
        "dataset_name": data.get("dataset_name"),
        "total_revenue": data.get("total_revenue"),
        "monthly_profit": data.get("monthly_profit"),
        "seasonal_profit": data.get("seasonal_profit"),
        "data_notice": data.get("data_notice"),
    }


@router.get("/owner/product-profitability")
def owner_product_profitability(
    dataset_id: Optional[str] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    _ensure_owner_workspace_access(current_user)
    data = get_owner_profit_analytics(db, str(current_user["_id"]), dataset_id=dataset_id)
    return {
        "dataset_id": data.get("dataset_id"),
        "profit_status": data.get("profit_status"),
        "profit_label": data.get("profit_label"),
        "data_notice": data.get("data_notice"),
        "products": data.get("product_profitability", []),
        "most_profitable_products": data.get("most_profitable_products", []),
        "least_profitable_products": data.get("least_profitable_products", []),
        "top_10_profitable_products": data.get("top_10_profitable_products", []),
    }


@router.get("/owner/bundle-profitability")
def owner_bundle_profitability(
    dataset_id: Optional[str] = None,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    _ensure_owner_workspace_access(current_user)
    data = get_owner_profit_analytics(db, str(current_user["_id"]), dataset_id=dataset_id)
    return {
        "dataset_id": data.get("dataset_id"),
        "profit_status": data.get("profit_status"),
        "profit_label": data.get("profit_label"),
        "data_notice": data.get("data_notice"),
        "bundles": data.get("bundle_profitability", []),
    }


@router.get("/owner/costs")
def owner_list_costs(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    _ensure_owner_workspace_access(current_user)
    return {"costs": list_product_costs(db, str(current_user["_id"]))}


@router.post("/owner/costs", status_code=status.HTTP_201_CREATED)
def owner_save_cost(
    payload: ProductCostInput,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    _ensure_owner_workspace_access(current_user)
    return upsert_product_cost(db, str(current_user["_id"]), payload.product_name, payload.unit_cost)


@router.post("/owner/costs/import", status_code=status.HTTP_201_CREATED)
def owner_import_costs(
    payload: BulkProductCostInput,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    _ensure_owner_workspace_access(current_user)
    return bulk_import_product_costs(
        db,
        str(current_user["_id"]),
        [item.model_dump() for item in payload.items],
    )
