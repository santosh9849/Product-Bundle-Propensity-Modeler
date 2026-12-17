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
    base_query: Dict[str, Any] = {"status": {"$in": ["COMPLETED", "completed"]}}
    if dataset_id:
        base_query["dataset_id"] = dataset_id
    user_query = {**base_query, "user_id": str(user_id)}
    doc = db[ANALYSES_COLLECTION].find_one(user_query, sort=[("created_at", -1)])
    if doc:
        return doc
    return db[ANALYSES_COLLECTION].find_one(base_query, sort=[("created_at", -1)])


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
    docs = list(cursor)
    if not docs and target_ds:
        fallback_q: Dict[str, Any] = {"dataset_id": target_ds, "lift": {"$gte": float(min_lift)}}
        docs = list(db[ASSOCIATION_RULES_COLLECTION].find(fallback_q).sort("lift", -1).limit(100))
    if not docs:
        docs = list(db[ASSOCIATION_RULES_COLLECTION].find({"lift": {"$gte": float(min_lift)}}).sort("lift", -1).limit(100))
    cursor = docs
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

PRODUCT_COSTS_COLLECTION = "product_costs"


def list_product_costs(db: Database, user_id: str) -> List[Dict[str, Any]]:
    cursor = db[PRODUCT_COSTS_COLLECTION].find({"user_id": str(user_id)})
    items: List[Dict[str, Any]] = []
    for doc in cursor:
        items.append(
            {
                "id": str(doc["_id"]),
                "product_name": doc.get("product_name"),
                "unit_cost": float(doc.get("unit_cost", 0.0)),
            }
        )
    return items


def upsert_product_cost(
    db: Database,
    user_id: str,
    product_name: str,
    unit_cost: float,
) -> Dict[str, Any]:
    cleaned_name = str(product_name or "").strip()
    cost_val = float(unit_cost)
    db[PRODUCT_COSTS_COLLECTION].update_one(
        {"user_id": str(user_id), "product_name_lower": cleaned_name.lower()},
        {
            "$set": {
                "user_id": str(user_id),
                "product_name": cleaned_name,
                "product_name_lower": cleaned_name.lower(),
                "unit_cost": cost_val,
            }
        },
        upsert=True,
    )
    doc = db[PRODUCT_COSTS_COLLECTION].find_one(
        {"user_id": str(user_id), "product_name_lower": cleaned_name.lower()}
    )
    return {
        "id": str(doc["_id"]) if doc else None,
        "product_name": cleaned_name,
        "unit_cost": cost_val,
    }


def bulk_import_product_costs(
    db: Database,
    user_id: str,
    items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    imported_count = 0
    for item in items or []:
        name = str(item.get("product_name") or "").strip()
        if not name:
            continue
        upsert_product_cost(db, user_id, name, float(item.get("unit_cost", 0.0)))
        imported_count += 1
    return {
        "imported": imported_count,
        "costs": list_product_costs(db, user_id),
    }


def get_owner_profit_analytics(
    db: Database,
    user_id: str,
    dataset_id: Optional[str] = None,
) -> Dict[str, Any]:
    latest = _latest_completed_analysis(db, user_id, dataset_id=dataset_id)
    summary = latest.get("summary", {}) if latest else {}
    analytics = latest.get("analytics", {}) if latest else {}
    currency = latest.get("currency", "USD") if latest else "USD"
    total_revenue = float(summary.get("total_revenue", 0.0) or 0.0)

    costs_list = list_product_costs(db, user_id)
    cost_map = {
        str(c["product_name"]).strip().lower(): float(c["unit_cost"])
        for c in costs_list
        if c.get("product_name")
    }

    top_rev_products = analytics.get("top_revenue_products") or analytics.get("top_products") or []
    product_profitability: List[Dict[str, Any]] = []
    unit_price_map: Dict[str, float] = {}
    total_cost = 0.0
    matched_cost_items = 0

    for prod in top_rev_products:
        prod_name = str(prod.get("product_name") or prod.get("product") or "Unknown").strip()
        rev = float(prod.get("revenue", 0.0) or 0.0)
        qty = float(prod.get("quantity", prod.get("total_quantity", 1)) or 1)
        if rev > 0 and qty > 0:
            unit_price_map[prod_name.lower()] = round(rev / qty, 4)

        unit_cost = cost_map.get(prod_name.lower())
        if unit_cost is not None:
            matched_cost_items += 1
            item_cost = round(unit_cost * qty, 2)
        else:
            item_cost = 0.0
        total_cost += item_cost
        profit = round(rev - item_cost, 2)
        margin_pct = round((profit / rev) * 100, 2) if rev > 0 else 0.0
        product_profitability.append(
            {
                "product_name": prod_name,
                "revenue": round(rev, 2),
                "cost": round(item_cost, 2),
                "profit": profit,
                "margin_percent": margin_pct,
                "has_cost": unit_cost is not None,
            }
        )

    product_profitability.sort(key=lambda x: x["profit"], reverse=True)
    net_profit = round(total_revenue - total_cost, 2)
    profit_margin_percent = round((net_profit / total_revenue) * 100, 2) if total_revenue > 0 else 0.0

    rules = get_bundles_and_rules(
        db,
        user_id,
        min_lift=1.0,
        dataset_id=latest.get("dataset_id") if latest else dataset_id,
    )
    bundle_profitability: List[Dict[str, Any]] = []
    for idx, r in enumerate((rules or [])[:12]):
        ants = [str(x).strip() for x in (r.get("antecedents") or []) if str(x).strip()]
        cons = [str(x).strip() for x in (r.get("consequents") or []) if str(x).strip()]
        b_products = list(dict.fromkeys(ants + cons))
        if not b_products:
            continue
        bundle_title = f"{', '.join(ants)} -> {', '.join(cons)}" if ants and cons else " + ".join(b_products)
        b_rev = round(sum(unit_price_map.get(p.lower(), 0.0) for p in b_products), 2)
        b_cost = round(sum(cost_map.get(p.lower(), 0.0) for p in b_products), 2)
        b_profit = round(b_rev - b_cost, 2)
        b_margin = round((b_profit / b_rev) * 100, 2) if b_rev > 0 else 0.0
        bundle_profitability.append(
            {
                "bundle_id": r.get("id") or f"bundle-{idx + 1}",
                "name": bundle_title,
                "products": b_products,
                "revenue": b_rev,
                "cost": b_cost,
                "profit": b_profit,
                "margin_percent": b_margin,
                "lift": r.get("lift"),
                "confidence": r.get("confidence"),
            }
        )

    missing_cost_notice = None
    if len(costs_list) == 0:
        missing_cost_notice = (
            "No unit costs configured yet (or dataset lacks cost/price fields). "
            "Profit is not assumed equal to revenue; enter unit costs below to calculate true profit."
        )
    elif matched_cost_items == 0 and len(top_rev_products) > 0:
        missing_cost_notice = (
            "Saved unit costs did not match product names in the active dataset; unmapped items default to 0 cost."
        )

    return {
        "dataset_id": latest.get("dataset_id") if latest else dataset_id,
        "dataset_name": latest.get("dataset_name") if latest else None,
        "currency": currency,
        "total_revenue": round(total_revenue, 2),
        "total_cost": round(total_cost, 2),
        "net_profit": net_profit,
        "profit_margin_percent": profit_margin_percent,
        "profit_status": "configured" if len(costs_list) > 0 else "missing_costs",
        "profit_label": "Net Profit (Revenue - Cost)",
        "missing_cost_notice": missing_cost_notice,
        "data_notice": missing_cost_notice,
        "monthly_profit": analytics.get("monthly_revenue", []),
        "seasonal_profit": analytics.get("seasonal_demand", []),
        "product_profitability": product_profitability,
        "most_profitable_products": product_profitability[:5],
        "least_profitable_products": list(reversed(product_profitability[-5:])) if product_profitability else [],
        "top_10_profitable_products": product_profitability[:10],
        "bundle_profitability": bundle_profitability,
    }


PRODUCT_COSTS_COLLECTION = "product_costs"


def list_product_costs(db: Database, user_id: str) -> List[Dict[str, Any]]:
    cursor = db[PRODUCT_COSTS_COLLECTION].find({"user_id": str(user_id)})
    items: List[Dict[str, Any]] = []
    for doc in cursor:
        items.append(
            {
                "id": str(doc["_id"]),
                "product_name": doc.get("product_name"),
                "unit_cost": float(doc.get("unit_cost", 0.0)),
            }
        )
    return items


def upsert_product_cost(
    db: Database,
    user_id: str,
    product_name: str,
    unit_cost: float,
) -> Dict[str, Any]:
    cleaned_name = str(product_name or "").strip()
    cost_val = float(unit_cost)
    db[PRODUCT_COSTS_COLLECTION].update_one(
        {"user_id": str(user_id), "product_name_lower": cleaned_name.lower()},
        {
            "$set": {
                "user_id": str(user_id),
                "product_name": cleaned_name,
                "product_name_lower": cleaned_name.lower(),
                "unit_cost": cost_val,
            }
        },
        upsert=True,
    )
    doc = db[PRODUCT_COSTS_COLLECTION].find_one(
        {"user_id": str(user_id), "product_name_lower": cleaned_name.lower()}
    )
    return {
        "id": str(doc["_id"]) if doc else None,
        "product_name": cleaned_name,
        "unit_cost": cost_val,
    }


def bulk_import_product_costs(
    db: Database,
    user_id: str,
    items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    imported_count = 0
    for item in items or []:
        name = str(item.get("product_name") or "").strip()
        if not name:
            continue
        upsert_product_cost(db, user_id, name, float(item.get("unit_cost", 0.0)))
        imported_count += 1
    return {
        "imported": imported_count,
        "costs": list_product_costs(db, user_id),
    }


def get_owner_profit_analytics(
    db: Database,
    user_id: str,
    dataset_id: Optional[str] = None,
) -> Dict[str, Any]:
    latest = _latest_completed_analysis(db, user_id, dataset_id=dataset_id)
    summary = latest.get("summary", {}) if latest else {}
    analytics = latest.get("analytics", {}) if latest else {}
    currency = latest.get("currency", "USD") if latest else "USD"
    total_revenue = float(summary.get("total_revenue", 0.0) or 0.0)

    costs_list = list_product_costs(db, user_id)
    cost_map = {str(c["product_name"]).strip().lower(): float(c["unit_cost"]) for c in costs_list if c.get("product_name")}

    top_rev_products = analytics.get("top_revenue_products") or analytics.get("top_products") or []
    product_profitability: List[Dict[str, Any]] = []
    total_cost = 0.0
    matched_cost_items = 0

    for prod in top_rev_products:
        prod_name = str(prod.get("product_name") or prod.get("product") or "Unknown").strip()
        rev = float(prod.get("revenue", 0.0) or 0.0)
        qty = float(prod.get("quantity", prod.get("total_quantity", 1)) or 1)
        unit_cost = cost_map.get(prod_name.lower())
        if unit_cost is not None:
            matched_cost_items += 1
            item_cost = round(unit_cost * qty, 2)
        else:
            item_cost = 0.0
        total_cost += item_cost
        profit = round(rev - item_cost, 2)
        margin_pct = round((profit / rev) * 100, 2) if rev > 0 else 0.0
        product_profitability.append(
            {
                "product_name": prod_name,
                "revenue": round(rev, 2),
                "cost": round(item_cost, 2),
                "profit": profit,
                "margin_percent": margin_pct,
            }
        )

    product_profitability.sort(key=lambda x: x["profit"], reverse=True)
    net_profit = round(total_revenue - total_cost, 2)
    profit_margin_percent = round((net_profit / total_revenue) * 100, 2) if total_revenue > 0 else 0.0

    bundles = get_bundles_and_rules(db, user_id, min_lift=1.0, dataset_id=latest.get("dataset_id") if latest else dataset_id)
    bundle_profitability: List[Dict[str, Any]] = []
    for idx, b in enumerate((bundles or [])[:15]):
        b_products = b.get("products") or []
        b_rev = float(b.get("bundle_price") or b.get("revenue") or 0.0)
        b_cost = round(sum(cost_map.get(str(p).strip().lower(), 0.0) for p in b_products), 2)
        b_profit = round(b_rev - b_cost, 2)
        bundle_profitability.append(
            {
                "bundle_id": b.get("bundle_id") or f"bundle-{idx + 1}",
                "products": b_products,
                "revenue": round(b_rev, 2),
                "cost": b_cost,
                "profit": b_profit,
            }
        )

    missing_cost_notice = None
    if len(costs_list) == 0:
        missing_cost_notice = (
            "No unit costs configured yet (or dataset lacks cost/price fields). Enter unit costs below to calculate true profit."
        )
    elif matched_cost_items == 0 and len(top_rev_products) > 0:
        missing_cost_notice = (
            "Saved unit costs did not match product names in the active dataset; unmapped items default to 0 cost."
        )

    return {
        "dataset_id": latest.get("dataset_id") if latest else dataset_id,
        "dataset_name": latest.get("dataset_name") if latest else None,
        "currency": currency,
        "total_revenue": round(total_revenue, 2),
        "total_cost": round(total_cost, 2),
        "net_profit": net_profit,
        "profit_margin_percent": profit_margin_percent,
        "profit_status": "configured" if len(costs_list) > 0 else "missing_costs",
        "profit_label": "Net Profit (Revenue - Cost)",
        "missing_cost_notice": missing_cost_notice,
        "data_notice": missing_cost_notice,
        "monthly_profit": analytics.get("monthly_revenue", []),
        "seasonal_profit": analytics.get("seasonal_demand", []),
        "product_profitability": product_profitability,
        "most_profitable_products": product_profitability[:5],
        "least_profitable_products": list(reversed(product_profitability[-5:])) if product_profitability else [],
        "top_10_profitable_products": product_profitability[:10],
        "bundle_profitability": bundle_profitability,
    }


PRODUCT_COSTS_COLLECTION = "product_costs"


def list_product_costs(db: Database, user_id: str) -> List[Dict[str, Any]]:
    cursor = db[PRODUCT_COSTS_COLLECTION].find({"user_id": str(user_id)})
    items: List[Dict[str, Any]] = []
    for doc in cursor:
        items.append(
            {
                "id": str(doc["_id"]),
                "product_name": doc.get("product_name"),
                "unit_cost": float(doc.get("unit_cost", 0.0)),
            }
        )
    return items


def upsert_product_cost(
    db: Database,
    user_id: str,
    product_name: str,
    unit_cost: float,
) -> Dict[str, Any]:
    cleaned_name = str(product_name or "").strip()
    cost_val = float(unit_cost)
    db[PRODUCT_COSTS_COLLECTION].update_one(
        {"user_id": str(user_id), "product_name_lower": cleaned_name.lower()},
        {
            "$set": {
                "user_id": str(user_id),
                "product_name": cleaned_name,
                "product_name_lower": cleaned_name.lower(),
                "unit_cost": cost_val,
            }
        },
        upsert=True,
    )
    doc = db[PRODUCT_COSTS_COLLECTION].find_one(
        {"user_id": str(user_id), "product_name_lower": cleaned_name.lower()}
    )
    return {
        "id": str(doc["_id"]) if doc else None,
        "product_name": cleaned_name,
        "unit_cost": cost_val,
    }


def bulk_import_product_costs(
    db: Database,
    user_id: str,
    items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    imported_count = 0
    for item in items or []:
        name = str(item.get("product_name") or "").strip()
        if not name:
            continue
        upsert_product_cost(db, user_id, name, float(item.get("unit_cost", 0.0)))
        imported_count += 1
    return {
        "imported": imported_count,
        "costs": list_product_costs(db, user_id),
    }


def _build_profit_series(
    rows: List[Dict[str, Any]],
    label_key: str,
    rev_key: str,
    has_costs: bool,
    avg_cost_ratio: float,
) -> List[Dict[str, Any]]:
    series: List[Dict[str, Any]] = []
    for r in rows or []:
        label = str(r.get(label_key) or r.get("month") or r.get("season") or "Period")
        rev = float(r.get(rev_key) or r.get("total_revenue") or r.get("revenue") or 0.0)
        est_cost = round(rev * avg_cost_ratio, 2) if has_costs else 0.0
        profit_val = round(rev - est_cost, 2) if has_costs else 0.0
        margin_val = round((profit_val / rev) * 100, 2) if (has_costs and rev > 0) else 0.0
        series.append(
            {
                label_key: label,
                "label": label,
                "revenue": round(rev, 2),
                "total_revenue": round(rev, 2),
                "cost": est_cost,
                "profit": profit_val,
                "margin_percent": margin_val,
                "is_estimated": has_costs,
            }
        )
    return series


def get_owner_profit_analytics(
    db: Database,
    user_id: str,
    dataset_id: Optional[str] = None,
) -> Dict[str, Any]:
    latest = _latest_completed_analysis(db, user_id, dataset_id=dataset_id)
    summary = latest.get("summary", {}) if latest else {}
    analytics = latest.get("analytics", {}) if latest else {}
    currency = latest.get("currency", "USD") if latest else "USD"

    total_revenue = float(
        summary.get("total_revenue")
        or analytics.get("total_revenue")
        or 0.0
    )

    cost_map: Dict[str, float] = {
        str(item.get("product_name") or "").strip().lower(): float(item.get("unit_cost", 0.0))
        for item in list_product_costs(db, user_id)
        if str(item.get("product_name") or "").strip()
    }

    # Build unit price & quantity maps from top products or dataset if available
    price_map: Dict[str, float] = {}
    qty_map: Dict[str, float] = {}
    for key in ("top_revenue_products", "top_products"):
        for item in analytics.get(key) or []:
            name = str(item.get("product_name") or item.get("product") or "").strip()
            if not name:
                continue
            low = name.lower()
            rev = float(item.get("revenue") or item.get("total_revenue") or 0.0)
            qty = float(item.get("quantity") or item.get("total_quantity") or item.get("units_sold") or 0.0)
            unit_p = float(item.get("price") or item.get("unit_price") or 0.0)
            if unit_p > 0:
                price_map[low] = unit_p
            elif rev > 0 and qty > 0:
                price_map[low] = rev / qty
            if qty > 0:
                qty_map[low] = max(qty_map.get(low, 0.0), qty)

    ds_doc = None
    target_ds = dataset_id or (latest.get("dataset_id") if latest else None)
    if target_ds:
        ds_doc = db[DATASETS_COLLECTION].find_one({"_id": target_ds}) or db[DATASETS_COLLECTION].find_one({"dataset_id": target_ds})
        if not ds_doc:
            try:
                from bson import ObjectId
                ds_doc = db[DATASETS_COLLECTION].find_one({"_id": ObjectId(target_ds)})
            except Exception:
                ds_doc = None

    try:
        df = _load_mapped_dataframe(ds_doc) if ds_doc else None
    except FileNotFoundError:
        df = None
    if df is not None and not df.empty and "product_name" in df.columns:
        valid = df[df["product_name"].notna()]
        for p_name, grp in valid.groupby("product_name"):
            low = str(p_name).strip().lower()
            if not low:
                continue
            if "price" in grp.columns:
                avg_p = float(grp["price"].dropna().mean()) if not grp["price"].dropna().empty else 0.0
                if avg_p > 0 and low not in price_map:
                    price_map[low] = avg_p
            if "quantity" in grp.columns:
                tot_q = float(grp["quantity"].dropna().sum()) if not grp["quantity"].dropna().empty else 0.0
                if tot_q > 0 and low not in qty_map:
                    qty_map[low] = tot_q

    product_profitability: List[Dict[str, Any]] = []
    total_cost = 0.0

    for item in analytics.get("top_revenue_products") or analytics.get("top_products") or []:
        name = str(item.get("product_name") or item.get("product") or "").strip()
        if not name:
            continue
        low = name.lower()
        rev = float(item.get("revenue") or item.get("total_revenue") or 0.0)
        qty = float(item.get("quantity") or item.get("total_quantity") or item.get("units_sold") or qty_map.get(low, 1.0) or 1.0)
        has_cost = low in cost_map
        unit_cost = cost_map.get(low, 0.0)
        item_cost = round(unit_cost * qty, 2) if has_cost else 0.0
        total_cost += item_cost
        profit = round(rev - item_cost, 2)
        margin = round((profit / rev) * 100.0, 2) if rev > 0 else 0.0
        product_profitability.append(
            {
                "product_name": name,
                "revenue": round(rev, 2),
                "cost": item_cost,
                "profit": profit,
                "margin_percent": margin,
                "has_cost": has_cost,
            }
        )

    total_cost = round(total_cost, 2)
    net_profit = round(total_revenue - total_cost, 2)
    profit_margin_percent = round((net_profit / total_revenue) * 100.0, 2) if total_revenue > 0 else 0.0

    rules = get_bundles_and_rules(db, user_id, min_lift=1.0, dataset_id=target_ds)
    bundle_profitability: List[Dict[str, Any]] = []
    for i, r in enumerate(rules[:15], start=1):
        ants = r.get("antecedents") or []
        cons = r.get("consequents") or []
        if isinstance(ants, str):
            ants = [ants]
        if isinstance(cons, str):
            cons = [cons]
        prods = [str(x).strip() for x in [*ants, *cons] if str(x).strip()]
        b_rev = 0.0
        b_cost = 0.0
        for p in prods:
            low = p.lower()
            u_price = price_map.get(low, 0.0)
            u_cost = cost_map.get(low, 0.0)
            b_rev += u_price
            b_cost += u_cost
        b_rev = round(b_rev, 2)
        b_cost = round(b_cost, 2)
        bundle_profitability.append(
            {
                "bundle_id": f"bundle-{i}",
                "products": prods,
                "revenue": b_rev,
                "cost": b_cost,
                "profit": round(b_rev - b_cost, 2),
                "lift": r.get("lift", 1.0),
                "confidence": r.get("confidence", 0.0),
            }
        )

    has_costs = total_cost > 0 or len(cost_map) > 0
    avg_cost_ratio = (total_cost / total_revenue) if (has_costs and total_revenue > 0) else 0.0
    avg_cost_ratio = max(0.0, min(avg_cost_ratio, 2.0))

    sorted_desc = sorted(product_profitability, key=lambda x: x.get("profit", 0.0), reverse=True)
    sorted_asc = sorted(product_profitability, key=lambda x: x.get("profit", 0.0))

    monthly_raw = analytics.get("monthly_revenue") or []
    monthly_profit = _build_profit_series(
        monthly_raw,
        label_key="month",
        rev_key="total_revenue",
        has_costs=has_costs,
        avg_cost_ratio=avg_cost_ratio,
    )

    seasonal_raw = analytics.get("seasonal_demand") or analytics.get("seasonal_revenue") or []
    seasonal_profit = _build_profit_series(
        seasonal_raw,
        label_key="season",
        rev_key="revenue",
        has_costs=has_costs,
        avg_cost_ratio=avg_cost_ratio,
    )

    return {
        "currency": currency,
        "total_revenue": round(total_revenue, 2),
        "total_cost": total_cost,
        "net_profit": net_profit,
        "profit_margin_percent": profit_margin_percent,
        "profit_status": "configured" if has_costs else "missing_costs",
        "profit_label": "Net Profit (Revenue - Cost)",
        "monthly_profit": monthly_profit,
        "seasonal_profit": seasonal_profit,
        "product_profitability": product_profitability,
        "most_profitable_products": sorted_desc[:5],
        "least_profitable_products": sorted_asc[:5],
        "top_10_profitable_products": sorted_desc[:10],
        "bundle_profitability": bundle_profitability,
        "product_costs": list_product_costs(db, user_id),
    }

import time as _rev_time

_REVENUE_PROFIT_CACHE = {}
_REVENUE_PROFIT_TTL = 120.0

def _cached_by_user_dataset(fn, cache_ns: str, db, user_id: str, dataset_id=None):
    key = (cache_ns, str(user_id), str(dataset_id or ''))
    now = _rev_time.monotonic()
    hit = _REVENUE_PROFIT_CACHE.get(key)
    if hit and (now - hit[0]) < _REVENUE_PROFIT_TTL:
        return hit[1]
    val = fn(db, user_id, dataset_id=dataset_id)
    if len(_REVENUE_PROFIT_CACHE) > 256:
        oldest = next(iter(_REVENUE_PROFIT_CACHE))
        _REVENUE_PROFIT_CACHE.pop(oldest, None)
    _REVENUE_PROFIT_CACHE[key] = (now, val)
    return val

_orig_get_revenue_analytics_data = get_revenue_analytics_data
def get_revenue_analytics_data(db, user_id: str, dataset_id=None):
    return _cached_by_user_dataset(_orig_get_revenue_analytics_data, 'rev', db, user_id, dataset_id=dataset_id)

_orig_get_owner_profit_analytics = get_owner_profit_analytics
def get_owner_profit_analytics(db, user_id: str, dataset_id=None):
    return _cached_by_user_dataset(_orig_get_owner_profit_analytics, 'profit', db, user_id, dataset_id=dataset_id)

_AN_LIST_CACHE = {}
_AN_LIST_TTL = 60.0

_orig_list_user_analyses = list_user_analyses
def list_user_analyses(db, user_id: str):
    key = str(user_id)
    now = _rev_time.monotonic()
    hit = _AN_LIST_CACHE.get(key)
    if hit and (now - hit[0]) < _AN_LIST_TTL:
        return hit[1]
    val = _orig_list_user_analyses(db, user_id)
    if len(_AN_LIST_CACHE) > 256:
        oldest = next(iter(_AN_LIST_CACHE))
        _AN_LIST_CACHE.pop(oldest, None)
    _AN_LIST_CACHE[key] = (now, val)
    return val
