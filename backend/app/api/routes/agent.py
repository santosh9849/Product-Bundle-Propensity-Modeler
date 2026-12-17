from typing import Any, Dict, List, Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from pymongo import MongoClient
from app.core.config import settings

router = APIRouter(prefix="/agent", tags=["AI Agent"])


class AgentQueryRequest(BaseModel):
    query: str = Field(..., min_length=1)
    limit: int = Field(default=10, ge=1, le=50)
    only_high_reorder_risk: Optional[bool] = None
    source: Optional[str] = None
    module: Optional[str] = None


_AGENT_CLIENT = None

def _get_db():
    global _AGENT_CLIENT
    if _AGENT_CLIENT is None:
        _AGENT_CLIENT = MongoClient(settings.MONGO_URI, serverSelectionTimeoutMS=8000)
    return _AGENT_CLIENT[settings.MONGO_DB_NAME]


def _extract_names(val: Any) -> List[str]:
    if isinstance(val, list):
        return [str(x).strip() for x in val if str(x).strip()]
    if isinstance(val, str) and val.strip():
        return [p.strip() for p in val.split(",") if p.strip()]
    return []


def _detect_modules(q_lower: str, explicit_module: Optional[str]) -> List[str]:
    if explicit_module:
        return [explicit_module.strip().lower()]

    matched: List[str] = []
    checks = [
        ("seasonal", ["season", "seasonal", "autumn", "winter", "spring", "summer", "month", "monthly", "hour", "peak"]),
        ("revenue", ["revenue", "sales", "aov", "average order", "top product", "earning"]),
        ("profit", ["profit", "margin", "cost", "unit cost", "pricing"]),
        ("demand", ["demand", "quantity", "volume", "order count", "purchased"]),
        ("algorithms", ["algorithm", "compare", "comparison", "apriori", "fp-growth", "fpgrowth", "lift", "confidence", "support"]),
        ("inventory", ["inventory", "reorder", "stock", "warehouse", "gokak", "belgaum", "hubli", "dharwad", "bijapur"]),
        ("datasets", ["dataset", "upload", "preview", "map", "mapping", "history", "analysis"]),
        ("admin", ["admin", "user", "users", "audit", "log", "logs", "role"]),
        ("bundles", ["bundle", "bundles", "recommend", "recommended", "rule", "rules", "association"]),
    ]
    for mod_name, keywords in checks:
        if any(kw in q_lower for kw in keywords):
            matched.append(mod_name)

    return matched or ["bundles", "algorithms", "revenue", "profit", "demand", "seasonal", "inventory", "datasets", "admin"]


@router.post("/query")
def query_agent(payload: AgentQueryRequest) -> Dict[str, Any]:
    q_lower = payload.query.lower()
    active_modules = _detect_modules(q_lower, payload.module)

    try:
        db = _get_db()
        col_names = set(db.list_collection_names())

        rules = list(db["association_rules"].find().sort("lift", -1).limit(500)) if "association_rules" in col_names else []
        costs = list(db["product_costs"].find().limit(500)) if "product_costs" in col_names else []
        inv = list(db["inventory_items"].find().limit(500)) if "inventory_items" in col_names else []
        datasets = list(db["datasets"].find().sort("_id", -1).limit(20)) if "datasets" in col_names else []
        analyses = list(db["analyses"].find().sort("_id", -1).limit(20)) if "analyses" in col_names else []
        users = list(db["users"].find({}, {"password_hash": 0, "hashed_password": 0}).limit(20)) if "users" in col_names else []
        audit_logs = list(db["audit_logs"].find().sort("_id", -1).limit(20)) if "audit_logs" in col_names else []
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Atlas query failed: {exc}")

    if payload.source and any(r.get("source") for r in rules):
        rules = [r for r in rules if r.get("source") == payload.source]

    cost_by_name = {
        str(c.get("product_name_lower") or c.get("product_name") or c.get("product") or "").strip().lower(): c
        for c in costs
    }

    inv_by_name: Dict[str, Dict[str, Any]] = {}
    reorder_items: List[Dict[str, Any]] = []
    for item in inv:
        pname = str(item.get("product_name") or item.get("product") or "").strip()
        key = pname.lower()
        if not key:
            continue
        stock = int(item.get("stock") if item.get("stock") is not None else item.get("stock_on_hand", 0) or 0)
        rop = int(
            item.get("reorder_level")
            if item.get("reorder_level") is not None
            else item.get("reorder_point", 0) or 0
        )
        status = str(item.get("status", "")).strip()
        prio = str(item.get("reorder_priority", "")).strip().upper()
        rec_qty = item.get("recommended_order_qty")
        wh = item.get("warehouse") or "Warehouse"

        entry = inv_by_name.setdefault(key, {
            "product": pname,
            "total_stock": 0,
            "total_reorder_level": 0,
            "has_high_priority": False,
            "low_stock_warehouses": [],
        })
        entry["total_stock"] += stock
        entry["total_reorder_level"] += rop

        is_low = prio == "HIGH" or ("reorder" in status.lower()) or (rop > 0 and stock <= rop)
        if is_low:
            entry["has_high_priority"] = True
            qty_txt = f", order +{rec_qty}" if rec_qty else ""
            entry["low_stock_warehouses"].append(f"{wh} ({stock}/{rop}{qty_txt})")
            reorder_items.append({
                "product": pname,
                "warehouse": wh,
                "stock": stock,
                "reorder_level": rop,
                "status": status or "Reorder Required",
                "recommended_order_qty": rec_qty,
            })

    filter_high_risk = (
        payload.only_high_reorder_risk
        if payload.only_high_reorder_risk is not None
        else ("only reorder" in q_lower or "urgent reorder" in q_lower)
    )

    seen_pairs = set()
    ranked_bundles: List[Dict[str, Any]] = []
    for r in rules:
        ant_list = _extract_names(r.get("antecedents")) or _extract_names(r.get("antecedent"))
        cons_list = _extract_names(r.get("consequents")) or _extract_names(r.get("consequent"))
        ant = ", ".join(ant_list)
        cons = ", ".join(cons_list)
        if not ant and not cons:
            continue

        pair_key = (ant.lower(), cons.lower())
        if pair_key in seen_pairs:
            continue
        seen_pairs.add(pair_key)

        all_items = ant_list + cons_list
        margins = [
            cost_by_name[it.lower()]["margin_pct"]
            for it in all_items
            if it.lower() in cost_by_name and isinstance(cost_by_name[it.lower()].get("margin_pct"), (int, float))
        ]
        unit_costs = [
            cost_by_name[it.lower()]["unit_cost"]
            for it in all_items
            if it.lower() in cost_by_name and isinstance(cost_by_name[it.lower()].get("unit_cost"), (int, float))
        ]
        avg_margin = round(sum(margins) / len(margins), 2) if margins else None
        avg_unit_cost = round(sum(unit_costs) / len(unit_costs), 2) if unit_costs else None

        low_stock_map: Dict[str, List[str]] = {}
        has_risk = False
        for it in all_items:
            info = inv_by_name.get(it.lower(), {})
            if info.get("has_high_priority"):
                has_risk = True
                low_stock_map[it] = info.get("low_stock_warehouses", [])

        if filter_high_risk and not has_risk:
            continue

        lift = float(r.get("lift", 0.0) or 0.0)
        confidence = float(r.get("confidence", 0.0) or 0.0)
        margin_factor = (avg_margin / 50.0) if avg_margin is not None else 1.0
        reorder_boost = 1.25 if has_risk else 1.0
        score = round(lift * confidence * margin_factor * reorder_boost, 2)

        ranked_bundles.append({
            "bundle": f"{ant} -> {cons}",
            "source": r.get("source") or "atlas_association_rules",
            "lift": round(lift, 4),
            "confidence": round(confidence, 4),
            "avg_margin_pct": avg_margin,
            "avg_unit_cost": avg_unit_cost,
            "reorder_alerts": low_stock_map,
            "has_high_reorder_risk": has_risk,
            "bundle_score": score,
        })

    ranked_bundles.sort(key=lambda x: x["bundle_score"], reverse=True)
    top = ranked_bundles[: payload.limit]

    retail_analysis = next(
        (a for a in analyses if (a.get("summary") or {}).get("total_revenue", 0) > 0),
        analyses[0] if analyses else {},
    )
    a_summary = retail_analysis.get("summary") or {}
    a_analytics = retail_analysis.get("analytics") or {}
    orders_by_hour = a_analytics.get("orders_by_hour") or []
    peak_hour_obj = max(orders_by_hour, key=lambda x: x.get("order_count", 0)) if isinstance(orders_by_hour, list) and orders_by_hour else None
    top_rev_products = [
        p for p in (a_analytics.get("top_revenue_products") if isinstance(a_analytics.get("top_revenue_products"), list) else [])
        if str(p.get("product_name", "")).upper() not in {"MANUAL", "DOTCOM POSTAGE", "POSTAGE", "AMAZON FEE"}
    ][:5]
    seasonal_list = a_analytics.get("seasonal_demand") if isinstance(a_analytics.get("seasonal_demand"), list) else []
    top_season_obj = max(seasonal_list, key=lambda x: x.get("total_revenue", 0)) if seasonal_list else None

    unit_cost_vals = [float(c["unit_cost"]) for c in costs if isinstance(c.get("unit_cost"), (int, float))]
    margin_vals = [float(c["margin_pct"]) for c in costs if isinstance(c.get("margin_pct"), (int, float))]
    lifts = [float(r.get("lift", 0.0) or 0.0) for r in rules if r.get("lift") is not None]
    confs = [float(r.get("confidence", 0.0) or 0.0) for r in rules if r.get("confidence") is not None]

    avg_unit_cost_all = round(sum(unit_cost_vals) / len(unit_cost_vals), 2) if unit_cost_vals else None
    avg_margin_all = round(sum(margin_vals) / len(margin_vals), 2) if margin_vals else None
    total_rev = a_summary.get("total_revenue")
    aov = a_summary.get("average_order_value")
    peak_month = a_summary.get("highest_demand_month")
    peak_season = a_summary.get("highest_revenue_season")
    top_prod_name = top_rev_products[0].get("product_name") if top_rev_products else None
    top_prod_rev = top_rev_products[0].get("revenue") if top_rev_products else None

    explanations: Dict[str, str] = {
        "bundles": (
            f"Top bundle is '{top[0]['bundle']}' with score {top[0]['bundle_score']} (lift {top[0]['lift']}, confidence {top[0]['confidence']}). "
            f"Deduplicated {len(ranked_bundles)} unique rules across {len(rules)} scanned records and applied a 1.25x boost where items need restocking."
            if top else "No bundles matched the active filters."
        ),
        "algorithms": (
            f"Evaluated {len(rules)} rules ({len(ranked_bundles)} unique) with max lift {round(max(lifts), 4) if lifts else 'N/A'}, "
            f"avg lift {round(sum(lifts)/len(lifts), 4) if lifts else 'N/A'}, and avg confidence {round(sum(confs)/len(confs), 4) if confs else 'N/A'}. "
            f"Higher lift with strong confidence signals pairs that co-occur far more often than random chance."
        ),
        "revenue": (
            f"Total revenue is ${total_rev:,.2f} with an average order value of ${aov:,.2f} across {a_summary.get('total_transactions', 0):,} transactions. "
            f"Top product driver (excluding fees/postage) is '{top_prod_name}' (${top_prod_rev:,.2f})."
            if total_rev else "Revenue summary is not yet populated in the active analysis."
        ),
        "profit": (
            f"Tracked {len(costs)} product cost records with an average unit cost of ${avg_unit_cost_all}"
            + (f" and average margin of {avg_margin_all}%." if avg_margin_all is not None else ". Margin % is derived when product_costs includes margin_pct; otherwise unit cost anchors cost weighting.")
        ),
        "demand": (
            f"Peak demand occurred in {peak_month} with {a_summary.get('unique_products', 0):,} unique products analyzed, "
            f"peaking hourly around {peak_hour_obj.get('hour')} ({peak_hour_obj.get('order_count'):,} orders)."
            if peak_hour_obj else f"Peak demand month is {peak_month} across {a_summary.get('unique_products', 0):,} unique products."
        ),
        "seasonal": (
            f"Highest revenue season is {peak_season}"
            + (f" (${top_season_obj.get('total_revenue'):,.2f}). " if top_season_obj and top_season_obj.get("total_revenue") is not None else ". ")
            + f"Seasonal and monthly peaks ({peak_month}) reflect stronger Q4/autumn ordering volume."
        ),
        "inventory": (
            f"{len(reorder_items)} reorder alerts are active across {len(inv)} inventory records. "
            f"Products with stock at or below reorder_level are flagged 'Reorder Required' with recommended restock quantities across regional warehouses."
        ),
        "datasets": (
            f"Managing {len(datasets)} uploaded datasets and {len(analyses)} analysis runs in {settings.MONGO_DB_NAME}. "
            f"Latest dataset '{(datasets[0].get('original_filename') or datasets[0].get('dataset_name')) if datasets else 'N/A'}' has {(datasets[0].get('row_count') or 0):,} rows."
        ),
        "admin": (
            f"{len(users)} users and {len(audit_logs)} audit log entries are recorded. "
            f"Latest event: {(audit_logs[0].get('action')) if audit_logs else 'None'} ({(audit_logs[0].get('status')) if audit_logs else ''})."
        ),
    }

    module_insights: Dict[str, Any] = {
        "bundles": {
            "explanation": explanations["bundles"],
            "unique_bundles_ranked": len(ranked_bundles),
            "top_bundle": top[0]["bundle"] if top else None,
            "top_bundle_score": top[0]["bundle_score"] if top else None,
        },
        "algorithms": {
            "explanation": explanations["algorithms"],
            "rules_evaluated": len(rules),
            "unique_rules": len(ranked_bundles),
            "max_lift": round(max(lifts), 4) if lifts else None,
            "avg_lift": round(sum(lifts) / len(lifts), 4) if lifts else None,
            "avg_confidence": round(sum(confs) / len(confs), 4) if confs else None,
            "min_support": retail_analysis.get("min_support"),
            "min_confidence": retail_analysis.get("min_confidence"),
        },
        "revenue": {
            "explanation": explanations["revenue"],
            "total_revenue": total_rev,
            "average_order_value": aov,
            "top_revenue_products": top_rev_products,
        },
        "profit": {
            "explanation": explanations["profit"],
            "cost_records_count": len(costs),
            "avg_unit_cost": avg_unit_cost_all,
            "avg_margin_pct": avg_margin_all,
        },
        "demand": {
            "explanation": explanations["demand"],
            "total_transactions": a_summary.get("total_transactions"),
            "unique_products": a_summary.get("unique_products"),
            "highest_demand_month": peak_month,
            "peak_order_hour": peak_hour_obj,
        },
        "seasonal": {
            "explanation": explanations["seasonal"],
            "highest_revenue_season": peak_season,
            "highest_demand_month": peak_month,
            "seasonal_demand": seasonal_list,
        },
        "inventory": {
            "explanation": explanations["inventory"],
            "total_records": len(inv),
            "reorder_alerts_count": len(reorder_items),
            "urgent_reorders": reorder_items[: payload.limit],
        },
        "datasets": {
            "explanation": explanations["datasets"],
            "datasets_count": len(datasets),
            "analyses_count": len(analyses),
            "latest_datasets": [
                {
                    "name": d.get("original_filename") or d.get("name") or d.get("dataset_name"),
                    "type": d.get("dataset_type"),
                    "rows": d.get("row_count") or d.get("total_rows"),
                    "status": d.get("status"),
                }
                for d in datasets[:5]
            ],
        },
        "admin": {
            "explanation": explanations["admin"],
            "users_count": len(users),
            "audit_logs_count": len(audit_logs),
            "recent_events": [
                {
                    "action": log.get("action"),
                    "user_email": log.get("user_email"),
                    "status": log.get("status"),
                }
                for log in audit_logs[:5]
            ],
        },
    }

    lead_explanations = [explanations[m] for m in active_modules if m in explanations]
    answer = " ".join(lead_explanations[:3]) if lead_explanations else "No matching records found."

    return {
        "query": payload.query,
        "answer": answer,
        "active_modules": active_modules,
        "database": settings.MONGO_DB_NAME,
        "ranked_bundles": top,
        "module_insights": {k: module_insights[k] for k in active_modules if k in module_insights},
        "counts": {
            "matched_rules": len(ranked_bundles),
            "total_rules_scanned": len(rules),
            "product_costs": len(costs),
            "inventory_items": len(inv),
            "datasets": len(datasets),
            "analyses": len(analyses),
            "users": len(users),
            "audit_logs": len(audit_logs),
        },
    }

@router.get("/health")
def agent_health() -> Dict[str, Any]:
    try:
        db = _get_db()
        db.command("ping")
        col_names = sorted(db.list_collection_names())
        return {
            "status": "ok",
            "database": settings.MONGO_DB_NAME,
            "collections_count": len(col_names),
            "collections": col_names,
        }
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database health check failed: {exc}")

