function Write-Utf8NoBom {
    param([string]$RelPath, [string]$Content)
    $fullPath = Join-Path (Get-Location) $RelPath
    $dir = Split-Path $fullPath -Parent
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    [System.IO.File]::WriteAllText($fullPath, $Content, [System.Text.UTF8Encoding]::new($false))
}

Write-Utf8NoBom "app\schemas\analysis_schema.py" @'
from typing import Optional
from pydantic import BaseModel, Field


class RunAnalysisRequest(BaseModel):
    min_support: float = Field(default=0.01, ge=0.0001, le=0.9)
    min_confidence: float = Field(default=0.2, ge=0.01, le=1.0)
'@

Write-Utf8NoBom "app\services\analysis_service.py" @'
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional
from collections import Counter, defaultdict
import pandas as pd
from bson import ObjectId
from fastapi import BackgroundTasks, HTTPException, status
from pymongo.database import Database

from app.core.permissions import ensure_resource_owner
from app.database.collections import (
    DATASETS_COLLECTION,
    ANALYSES_COLLECTION,
    ASSOCIATION_RULES_COLLECTION,
    INVENTORY_COLLECTION,
)
from app.database.connection import get_database
from app.services.audit_service import log_audit_event


def _load_mapped_dataframe(dataset_doc: Dict[str, Any]) -> pd.DataFrame:
    stored_path = Path(dataset_doc["stored_path"])
    if not stored_path.exists():
        raise FileNotFoundError(f"Stored dataset file missing: {stored_path}")

    ext = stored_path.suffix.lower()
    df = pd.read_csv(stored_path) if ext == ".csv" else pd.read_excel(stored_path)
    df.columns = [str(c).strip() for c in df.columns]

    mapping: Dict[str, str] = dataset_doc.get("column_mapping") or {}
    rename_map = {src_col: dst_key for dst_key, src_col in mapping.items() if src_col in df.columns}
    df = df.rename(columns=rename_map)
    return df


def _mine_association_rules(
    baskets: List[set],
    min_support: float,
    min_confidence: float,
) -> List[Dict[str, Any]]:
    total_tx = len(baskets)
    if total_tx < 2:
        return []

    item_counts: Counter = Counter()
    pair_counts: Counter = Counter()

    for basket in baskets:
        unique_items = sorted({str(x).strip() for x in basket if x and str(x).strip()})
        for item in unique_items:
            item_counts[item] += 1
        for i in range(len(unique_items)):
            for j in range(i + 1, len(unique_items)):
                pair_counts[(unique_items[i], unique_items[j])] += 1

    rules: List[Dict[str, Any]] = []
    for (a, b), ab_count in pair_counts.items():
        support = ab_count / total_tx
        if support < min_support:
            continue

        sup_a = item_counts[a] / total_tx
        sup_b = item_counts[b] / total_tx

        if sup_a > 0:
            conf_ab = ab_count / item_counts[a]
            lift_ab = conf_ab / sup_b if sup_b > 0 else 0.0
            if conf_ab >= min_confidence and lift_ab >= 1.0:
                rules.append(
                    {
                        "antecedents": [a],
                        "consequents": [b],
                        "support": round(float(support), 6),
                        "confidence": round(float(conf_ab), 6),
                        "lift": round(float(lift_ab), 4),
                    }
                )

        if sup_b > 0:
            conf_ba = ab_count / item_counts[b]
            lift_ba = conf_ba / sup_a if sup_a > 0 else 0.0
            if conf_ba >= min_confidence and lift_ba >= 1.0:
                rules.append(
                    {
                        "antecedents": [b],
                        "consequents": [a],
                        "support": round(float(support), 6),
                        "confidence": round(float(conf_ba), 6),
                        "lift": round(float(lift_ba), 4),
                    }
                )

    rules.sort(key=lambda r: (r["lift"], r["confidence"], r["support"]), reverse=True)
    return rules[:200]


def _execute_analysis_job(
    analysis_id: str,
    dataset_id: str,
    user_id: str,
    min_support: float,
    min_confidence: float,
) -> None:
    db = get_database()
    now = datetime.now(timezone.utc)
    db[ANALYSES_COLLECTION].update_one(
        {"_id": ObjectId(analysis_id)},
        {"$set": {"status": "PROCESSING", "started_at": now}},
    )

    try:
        ds_doc = db[DATASETS_COLLECTION].find_one({"_id": ObjectId(dataset_id)})
        if not ds_doc:
            raise ValueError("Dataset record not found.")

        df = _load_mapped_dataframe(ds_doc)
        dataset_type = ds_doc["dataset_type"]

        db[ASSOCIATION_RULES_COLLECTION].delete_many({"user_id": user_id, "dataset_id": dataset_id})
        db[INVENTORY_COLLECTION].delete_many({"user_id": user_id, "dataset_id": dataset_id})

        summary: Dict[str, Any] = {
            "total_transactions": 0,
            "unique_products": 0,
            "association_rules_count": 0,
            "frequent_itemsets_count": 0,
            "total_revenue": 0.0,
            "average_order_value": 0.0,
            "inventory_records_count": 0,
            "reorder_required_count": 0,
            "highest_demand_month": None,
            "highest_revenue_season": None,
        }
        analytics_payload: Dict[str, Any] = {
            "monthly_revenue": [],
            "monthly_demand": [],
            "seasonal_demand": [],
            "top_revenue_products": [],
            "top_products": [],
            "orders_by_hour": [],
        }

        if dataset_type in ("retail", "transaction"):
            work = df.dropna(subset=["transaction_id", "product_name"]).copy()
            work["transaction_id"] = work["transaction_id"].astype(str).str.strip()
            work["product_name"] = work["product_name"].astype(str).str.strip()
            work = work[(work["transaction_id"] != "") & (work["product_name"] != "")]

            grouped = work.groupby("transaction_id")["product_name"].apply(set)
            baskets = list(grouped)
            summary["total_transactions"] = len(baskets)
            summary["unique_products"] = int(work["product_name"].nunique())

            prod_counts = work["product_name"].value_counts().head(25)
            analytics_payload["top_products"] = [
                {"product_name": prod, "purchase_count": int(cnt)}
                for prod, cnt in prod_counts.items()
            ]

            rules = _mine_association_rules(baskets, min_support=min_support, min_confidence=min_confidence)
            summary["association_rules_count"] = len(rules)
            summary["frequent_itemsets_count"] = len(rules)

            if rules:
                rule_docs = [
                    {
                        "user_id": user_id,
                        "dataset_id": dataset_id,
                        "analysis_id": analysis_id,
                        **r,
                        "created_at": datetime.now(timezone.utc),
                    }
                    for r in rules
                ]
                db[ASSOCIATION_RULES_COLLECTION].insert_many(rule_docs)

            if dataset_type == "retail" and {"quantity", "price", "timestamp"}.issubset(work.columns):
                work["qty_num"] = pd.to_numeric(work["quantity"], errors="coerce").fillna(0.0)
                work["price_num"] = pd.to_numeric(work["price"], errors="coerce").fillna(0.0)
                work["line_revenue"] = work["qty_num"] * work["price_num"]
                work["dt"] = pd.to_datetime(work["timestamp"], errors="coerce")

                total_rev = float(work["line_revenue"].sum())
                order_totals = work.groupby("transaction_id")["line_revenue"].sum()
                aov = float(order_totals.mean()) if len(order_totals) > 0 else 0.0

                summary["total_revenue"] = round(total_rev, 2)
                summary["average_order_value"] = round(aov, 2)

                top_rev = (
                    work.groupby("product_name")["line_revenue"]
                    .sum()
                    .sort_values(ascending=False)
                    .head(25)
                )
                analytics_payload["top_revenue_products"] = [
                    {"product_name": p, "revenue": round(float(v), 2)} for p, v in top_rev.items()
                ]

                dated = work.dropna(subset=["dt"]).copy()
                if not dated.empty:
                    dated["month_key"] = dated["dt"].dt.to_period("M").astype(str)
                    dated["hour_label"] = dated["dt"].dt.strftime("%H:00")

                    def _season(m: int) -> str:
                        if m in (12, 1, 2):
                            return "Winter"
                        if m in (3, 4, 5):
                            return "Spring"
                        if m in (6, 7, 8):
                            return "Summer"
                        return "Autumn"

                    dated["season"] = dated["dt"].dt.month.apply(_season)

                    m_grp = (
                        dated.groupby("month_key")
                        .agg(total_revenue=("line_revenue", "sum"), total_quantity=("qty_num", "sum"))
                        .reset_index()
                        .sort_values("month_key")
                    )
                    monthly_list = [
                        {
                            "month": r["month_key"],
                            "total_revenue": round(float(r["total_revenue"]), 2),
                            "total_quantity": int(r["total_quantity"]),
                        }
                        for _, r in m_grp.iterrows()
                    ]
                    analytics_payload["monthly_revenue"] = [
                        {"month": x["month"], "total_revenue": x["total_revenue"]} for x in monthly_list
                    ]
                    analytics_payload["monthly_demand"] = monthly_list

                    if monthly_list:
                        peak_m = max(monthly_list, key=lambda x: x["total_quantity"])
                        summary["highest_demand_month"] = peak_m["month"]

                    s_grp = (
                        dated.groupby("season")["line_revenue"]
                        .sum()
                        .reset_index()
                    )
                    seasonal_list = [
                        {"season": r["season"], "total_revenue": round(float(r["line_revenue"]), 2)}
                        for _, r in s_grp.iterrows()
                    ]
                    analytics_payload["seasonal_demand"] = seasonal_list
                    if seasonal_list:
                        top_s = max(seasonal_list, key=lambda x: x["total_revenue"])
                        summary["highest_revenue_season"] = top_s["season"]

                    h_grp = dated.groupby("hour_label").size().reset_index(name="order_count").sort_values("hour_label")
                    analytics_payload["orders_by_hour"] = [
                        {"hour": r["hour_label"], "order_count": int(r["order_count"])}
                        for _, r in h_grp.iterrows()
                    ]

        elif dataset_type == "inventory":
            work = df.dropna(subset=["product_name", "warehouse", "stock", "reorder_level"]).copy()
            work["product_name"] = work["product_name"].astype(str).str.strip()
            work["warehouse"] = work["warehouse"].astype(str).str.strip()
            work["stock_num"] = pd.to_numeric(work["stock"], errors="coerce").fillna(0).astype(int)
            work["reorder_num"] = pd.to_numeric(work["reorder_level"], errors="coerce").fillna(0).astype(int)

            inv_docs: List[Dict[str, Any]] = []
            reorder_count = 0
            for _, row in work.iterrows():
                needs_reorder = row["stock_num"] <= row["reorder_num"]
                if needs_reorder:
                    reorder_count += 1
                recommended_qty = max(0, (row["reorder_num"] * 2) - row["stock_num"]) if needs_reorder else 0
                inv_docs.append(
                    {
                        "user_id": user_id,
                        "dataset_id": dataset_id,
                        "analysis_id": analysis_id,
                        "product_name": row["product_name"],
                        "warehouse": row["warehouse"],
                        "stock": int(row["stock_num"]),
                        "reorder_level": int(row["reorder_num"]),
                        "status": "Reorder Required" if needs_reorder else "In Stock",
                        "recommended_order_qty": int(recommended_qty),
                        "created_at": datetime.now(timezone.utc),
                    }
                )

            if inv_docs:
                db[INVENTORY_COLLECTION].insert_many(inv_docs)

            summary["inventory_records_count"] = len(inv_docs)
            summary["reorder_required_count"] = reorder_count
            summary["unique_products"] = int(work["product_name"].nunique())

        completed_at = datetime.now(timezone.utc)
        db[ANALYSES_COLLECTION].update_one(
            {"_id": ObjectId(analysis_id)},
            {
                "$set": {
                    "status": "COMPLETED",
                    "summary": summary,
                    "analytics": analytics_payload,
                    "completed_at": completed_at,
                }
            },
        )
        db[DATASETS_COLLECTION].update_one(
            {"_id": ObjectId(dataset_id)},
            {"$set": {"status": "ANALYZED", "updated_at": completed_at}},
        )
    except Exception as exc:
        db[ANALYSES_COLLECTION].update_one(
            {"_id": ObjectId(analysis_id)},
            {
                "$set": {
                    "status": "FAILED",
                    "error_message": str(exc),
                    "completed_at": datetime.now(timezone.utc),
                }
            },
        )


def queue_dataset_analysis(
    db: Database,
    current_user: Dict[str, Any],
    dataset_id: str,
    background_tasks: BackgroundTasks,
    min_support: float = 0.01,
    min_confidence: float = 0.2,
) -> Dict[str, Any]:
    if not ObjectId.is_valid(dataset_id):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid dataset ID.")

    user_id_str = str(current_user["_id"])
    ds_doc = db[DATASETS_COLLECTION].find_one({"_id": ObjectId(dataset_id)})
    ensure_resource_owner(ds_doc, user_id_str, "Dataset")

    if not ds_doc.get("column_mapping"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please save column mappings before running analysis.",
        )

    now = datetime.now(timezone.utc)
    analysis_doc = {
        "user_id": user_id_str,
        "dataset_id": dataset_id,
        "dataset_name": ds_doc["original_filename"],
        "dataset_type": ds_doc["dataset_type"],
        "currency": ds_doc.get("currency", "USD"),
        "status": "PENDING",
        "min_support": min_support,
        "min_confidence": min_confidence,
        "summary": {},
        "analytics": {},
        "error_message": None,
        "created_at": now,
    }
    res = db[ANALYSES_COLLECTION].insert_one(analysis_doc)
    analysis_id_str = str(res.inserted_id)

    log_audit_event(
        db=db,
        action="ANALYSIS_QUEUED",
        user_id=user_id_str,
        user_email=current_user["email"],
        resource_type="analysis",
        resource_id=analysis_id_str,
        details={"dataset_id": dataset_id, "dataset_type": ds_doc["dataset_type"]},
    )

    background_tasks.add_task(
        _execute_analysis_job,
        analysis_id=analysis_id_str,
        dataset_id=dataset_id,
        user_id=user_id_str,
        min_support=min_support,
        min_confidence=min_confidence,
    )

    return {
        "id": analysis_id_str,
        "dataset_id": dataset_id,
        "status": "PENDING",
        "message": "Analysis job queued.",
    }


def _serialize_analysis(doc: Dict[str, Any]) -> Dict[str, Any]:
    created_at = doc.get("created_at")
    return {
        "id": str(doc["_id"]),
        "dataset_id": doc.get("dataset_id"),
        "dataset_name": doc.get("dataset_name"),
        "dataset_type": doc.get("dataset_type"),
        "currency": doc.get("currency", "USD"),
        "status": doc.get("status", "PENDING"),
        "summary": doc.get("summary", {}),
        "error_message": doc.get("error_message"),
        "created_at": created_at.isoformat() if hasattr(created_at, "isoformat") else str(created_at),
    }


def list_user_analyses(db: Database, user_id: str) -> List[Dict[str, Any]]:
    cursor = db[ANALYSES_COLLECTION].find({"user_id": str(user_id)}).sort("created_at", -1)
    return [_serialize_analysis(doc) for doc in cursor]


def get_analysis_by_id(db: Database, analysis_id: str, user_id: str) -> Dict[str, Any]:
    if not ObjectId.is_valid(analysis_id):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid analysis ID.")
    doc = db[ANALYSES_COLLECTION].find_one({"_id": ObjectId(analysis_id)})
    ensure_resource_owner(doc, user_id, "Analysis")
    return _serialize_analysis(doc)


def _latest_completed_analysis(
    db: Database,
    user_id: str,
    dataset_id: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    query: Dict[str, Any] = {"user_id": str(user_id), "status": "COMPLETED"}
    if dataset_id:
        query["dataset_id"] = dataset_id
    return db[ANALYSES_COLLECTION].find_one(query, sort=[("created_at", -1)])


def get_bundles_and_rules(
    db: Database,
    user_id: str,
    min_lift: float = 1.0,
    dataset_id: Optional[str] = None,
) -> List[Dict[str, Any]]:
    target_ds = dataset_id
    if not target_ds:
        latest = _latest_completed_analysis(db, user_id)
        if not latest:
            return []
        target_ds = latest.get("dataset_id")

    query: Dict[str, Any] = {"user_id": str(user_id), "lift": {"$gte": float(min_lift)}}
    if target_ds:
        query["dataset_id"] = target_ds

    cursor = db[ASSOCIATION_RULES_COLLECTION].find(query).sort("lift", -1).limit(100)
    return [
        {
            "id": str(doc["_id"]),
            "dataset_id": doc.get("dataset_id"),
            "antecedents": doc.get("antecedents", []),
            "consequents": doc.get("consequents", []),
            "support": doc.get("support", 0.0),
            "confidence": doc.get("confidence", 0.0),
            "lift": doc.get("lift", 1.0),
        }
        for doc in cursor
    ]


def get_dashboard_overview_data(
    db: Database,
    user_id: str,
    dataset_id: Optional[str] = None,
) -> Dict[str, Any]:
    latest = _latest_completed_analysis(db, user_id, dataset_id=dataset_id)
    if not latest:
        return {"has_data": False, "summary": {}, "top_bundles": [], "monthly_demand": [], "top_products": [], "orders_by_hour": []}

    active_ds = latest.get("dataset_id")
    analytics = latest.get("analytics", {})
    top_bundles = get_bundles_and_rules(db, user_id, min_lift=1.0, dataset_id=active_ds)[:5]

    return {
        "has_data": True,
        "active_dataset_id": active_ds,
        "currency": latest.get("currency", "USD"),
        "summary": latest.get("summary", {}),
        "top_bundles": top_bundles,
        "monthly_demand": analytics.get("monthly_demand", []),
        "top_products": analytics.get("top_products", []),
        "orders_by_hour": analytics.get("orders_by_hour", []),
    }


def get_revenue_analytics_data(
    db: Database,
    user_id: str,
    dataset_id: Optional[str] = None,
) -> Dict[str, Any]:
    latest = _latest_completed_analysis(db, user_id, dataset_id=dataset_id)
    if not latest:
        return {"currency": "USD", "total_revenue": 0.0, "average_order_value": 0.0, "monthly_revenue": [], "top_revenue_products": []}

    summary = latest.get("summary", {})
    analytics = latest.get("analytics", {})
    return {
        "currency": latest.get("currency", "USD"),
        "total_revenue": summary.get("total_revenue", 0.0),
        "average_order_value": summary.get("average_order_value", 0.0),
        "monthly_revenue": analytics.get("monthly_revenue", []),
        "top_revenue_products": analytics.get("top_revenue_products", []),
    }


def get_seasonal_analytics_data(
    db: Database,
    user_id: str,
    dataset_id: Optional[str] = None,
) -> Dict[str, Any]:
    latest = _latest_completed_analysis(db, user_id, dataset_id=dataset_id)
    if not latest:
        return {"currency": "USD", "highest_demand_month": None, "highest_revenue_season": None, "monthly_demand": [], "seasonal_demand": []}

    summary = latest.get("summary", {})
    analytics = latest.get("analytics", {})
    return {
        "currency": latest.get("currency", "USD"),
        "highest_demand_month": summary.get("highest_demand_month"),
        "highest_revenue_season": summary.get("highest_revenue_season"),
        "monthly_demand": analytics.get("monthly_demand", []),
        "seasonal_demand": analytics.get("seasonal_demand", []),
    }


def get_inventory_data(db: Database, user_id: str) -> Dict[str, Any]:
    cursor = db[INVENTORY_COLLECTION].find({"user_id": str(user_id)})
    items = [
        {
            "id": str(doc["_id"]),
            "product_name": doc.get("product_name"),
            "warehouse": doc.get("warehouse"),
            "stock": doc.get("stock", 0),
            "reorder_level": doc.get("reorder_level", 0),
            "status": doc.get("status", "In Stock"),
            "recommended_order_qty": doc.get("recommended_order_qty", 0),
        }
        for doc in cursor
    ]
    reorder_items = [i for i in items if i["status"] == "Reorder Required"]
    return {
        "items": items,
        "summary": {
            "total": len(items),
            "available": len(items) - len(reorder_items),
            "reorder_required": len(reorder_items),
        },
    }
'@

Write-Utf8NoBom "app\api\routes\analyses.py" @'
from typing import Any, Dict
from fastapi import APIRouter, BackgroundTasks, Depends
from pymongo.database import Database

from app.api.dependencies import get_current_user
from app.database.connection import get_database
from app.schemas.analysis_schema import RunAnalysisRequest
from app.services.analysis_service import (
    queue_dataset_analysis,
    list_user_analyses,
    get_analysis_by_id,
)

router = APIRouter(tags=["Analyses"])


@router.post("/datasets/{dataset_id}/analyze")
def run_dataset_analysis(
    dataset_id: str,
    payload: RunAnalysisRequest,
    background_tasks: BackgroundTasks,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return queue_dataset_analysis(
        db=db,
        current_user=current_user,
        dataset_id=dataset_id,
        background_tasks=background_tasks,
        min_support=payload.min_support,
        min_confidence=payload.min_confidence,
    )


@router.get("/analyses")
def get_analyses(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return {"analyses": list_user_analyses(db, str(current_user["_id"]))}


@router.get("/analyses/{analysis_id}")
def get_analysis_status(
    analysis_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return get_analysis_by_id(db, analysis_id, str(current_user["_id"]))
'@

Write-Utf8NoBom "app\api\routes\recommendations.py" @'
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
'@

Write-Utf8NoBom "app\api\routes\analytics.py" @'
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
from app.api.routes import auth, users, admin, datasets, analyses, recommendations, analytics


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
app.include_router(analyses.router, prefix=settings.API_V1_PREFIX)
app.include_router(recommendations.router, prefix=settings.API_V1_PREFIX)
app.include_router(analytics.router, prefix=settings.API_V1_PREFIX)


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

Write-Host "Analysis, recommendations, and analytics backend files created!" -ForegroundColor Green