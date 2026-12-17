from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple
from bson import ObjectId
import pandas as pd
from pymongo.database import Database

from app.database.collections import (
    ASSOCIATION_RULES_COLLECTION,
    CONSUMER_PURCHASES_COLLECTION,
    DATASETS_COLLECTION,
)

_BACKEND_DIR = Path(__file__).resolve().parents[2]
_PROJECT_ROOT = Path(__file__).resolve().parents[3]

import time as _time

_CONSUMER_CACHE: Dict[str, Tuple[float, Any]] = {}
_CONSUMER_CACHE_TTL = 300.0


def _cache_get(key: str) -> Optional[Any]:
    entry = _CONSUMER_CACHE.get(key)
    if not entry:
        return None
    ts, val = entry
    if (_time.monotonic() - ts) > _CONSUMER_CACHE_TTL:
        _CONSUMER_CACHE.pop(key, None)
        return None
    return val


def _cache_set(key: str, val: Any) -> Any:
    if len(_CONSUMER_CACHE) > 128:
        oldest_key = next(iter(_CONSUMER_CACHE))
        _CONSUMER_CACHE.pop(oldest_key, None)
    _CONSUMER_CACHE[key] = (_time.monotonic(), val)
    return val


def _resolve_target_dataset(db: Database, user_id: str, dataset_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    if dataset_id:
        try:
            doc = db[DATASETS_COLLECTION].find_one({"_id": ObjectId(dataset_id)})
        except Exception:
            doc = db[DATASETS_COLLECTION].find_one({"_id": dataset_id})
        if doc:
            return doc
    latest_user_ds = db[DATASETS_COLLECTION].find_one({"user_id": user_id, "status": "ANALYZED"}, sort=[("created_at", -1)]) or db[DATASETS_COLLECTION].find_one({"user_id": user_id}, sort=[("created_at", -1)])
    return latest_user_ds or db[DATASETS_COLLECTION].find_one({}, sort=[("created_at", -1)])


def _resolve_existing_file(raw_path: str) -> Optional[Path]:
    p = Path(raw_path)
    candidates = [p]
    if not p.is_absolute():
        candidates.extend([_BACKEND_DIR / p, _PROJECT_ROOT / p])
    for cand in candidates:
        if cand.exists() and cand.is_file():
            return cand
    return None


def _load_dataset_frame(dataset_doc: Optional[Dict[str, Any]]) -> Optional[pd.DataFrame]:
    if not dataset_doc or not dataset_doc.get("stored_path"):
        return None
    path = _resolve_existing_file(str(dataset_doc["stored_path"]))
    if not path:
        return None
    df = pd.read_csv(path, nrows=10000) if path.suffix.lower() == ".csv" else pd.read_excel(path)
    df.columns = [str(c).strip() for c in df.columns]
    mapping: Dict[str, str] = dataset_doc.get("column_mapping") or {}
    df = df.rename(columns={src: dst for dst, src in mapping.items() if src in df.columns})
    lower_lookup = {c.lower(): c for c in df.columns}
    auto_map = {}
    for canonical, candidates in {
        "transaction_id": ["transaction_id", "order_id", "invoice", "invoiceno", "invoice_no"],
        "product_name": ["product_name", "description", "item", "product", "stockcode"],
        "price": ["price", "unitprice", "unit_price", "amount"],
        "customer_id": ["customer_id", "customer id", "user_id", "userid"],
        "discount": ["discount", "discount_pct", "discount_percent", "promo_discount"],
    }.items():
        if canonical not in df.columns:
            for cand in candidates:
                if cand in lower_lookup:
                    auto_map[lower_lookup[cand]] = canonical
                    break
    return df.rename(columns=auto_map) if auto_map else df


def _build_product_catalog(df: Optional[pd.DataFrame], search: Optional[str] = None) -> List[Dict[str, Any]]:
    if df is None or df.empty or "product_name" not in df.columns:
        return []
    work = df.dropna(subset=["product_name"]).copy()
    work["product_name"] = work["product_name"].astype(str).str.strip()
    work = work[work["product_name"] != ""]
    if work.empty:
        return []
    has_price = "price" in work.columns
    if has_price:
        work["price_num"] = pd.to_numeric(work["price"], errors="coerce")
    has_discount = "discount" in work.columns
    if has_discount:
        work["discount_num"] = pd.to_numeric(work["discount"], errors="coerce")

    catalog: List[Dict[str, Any]] = []
    for prod_name, grp in work.groupby("product_name"):
        if search and search.strip().lower() not in prod_name.lower():
            continue
        price_val = round(float(grp["price_num"].dropna().median()), 2) if (has_price and not grp["price_num"].dropna().empty) else None
        disc_series = grp["discount_num"].dropna() if has_discount else pd.Series(dtype=float)
        disc_series = disc_series[disc_series > 0]
        disc_val = round(float(disc_series.median()), 2) if not disc_series.empty else None
        catalog.append({
            "product_name": prod_name,
            "purchase_count": int(len(grp)),
            "price": price_val,
            "discount_percent": disc_val,
            "has_real_discount": disc_val is not None,
        })
    catalog.sort(key=lambda x: x["purchase_count"], reverse=True)
    return catalog


def _score_purchase_items(products: List[str], cat_map: Dict[str, Dict[str, Any]]) -> Tuple[List[Dict[str, Any]], float]:
    items_detail: List[Dict[str, Any]] = []
    total = 0.0
    for name in products:
        meta = cat_map.get(name.lower(), {})
        p = meta.get("price")
        price_val = round(float(p), 2) if p is not None else 0.0
        total = round(total + price_val, 2)
        items_detail.append({
            "product_name": name,
            "price": round(float(p), 2) if p is not None else None,
        })
    return items_detail, total


def _get_customer_purchase_items(
    db: Database,
    current_user: Dict[str, Any],
    df: Optional[pd.DataFrame],
    cat_map: Optional[Dict[str, Dict[str, Any]]] = None,
) -> Tuple[List[str], List[Dict[str, Any]]]:
    user_id = str(current_user.get("_id") or current_user.get("id") or "")
    email = str(current_user.get("email") or "").strip().lower()
    query = {"$or": [{"user_id": user_id}, {"email": email}]} if email else {"user_id": user_id}
    docs = list(db[CONSUMER_PURCHASES_COLLECTION].find(query).sort("purchased_at", -1).limit(100))

    items: List[str] = []
    seen: Set[str] = set()
    history: List[Dict[str, Any]] = []
    for doc in docs:
        prods = doc.get("products") or []
        if isinstance(prods, str):
            prods = [prods]
        cleaned = [str(p).strip() for p in prods if str(p).strip()]
        for p in cleaned:
            if p.lower() not in seen:
                seen.add(p.lower())
                items.append(p)
        items_detail, computed_total = _score_purchase_items(cleaned, cat_map or {})
        stored_total = doc.get("total_cost")
        total_cost = round(float(stored_total), 2) if stored_total is not None and computed_total == 0.0 else computed_total
        history.append({
            "purchase_id": str(doc.get("_id")),
            "products": cleaned,
            "items": items_detail,
            "total_cost": total_cost,
            "purchased_at": doc.get("purchased_at").isoformat() if isinstance(doc.get("purchased_at"), datetime) else doc.get("purchased_at"),
        })

    if df is not None and not df.empty and {"customer_id", "product_name"}.issubset(df.columns):
        ext_ids = {str(x).strip().lower() for x in [current_user.get("customer_id"), current_user.get("external_customer_id"), email] if x}
        if ext_ids:
            matched = df[df["customer_id"].astype(str).str.strip().str.lower().isin(ext_ids)].dropna(subset=["product_name"])
            for p in matched["product_name"].astype(str).str.strip():
                if p and p.lower() not in seen:
                    seen.add(p.lower())
                    items.append(p)
    return items, history


def _query_rules(db: Database, ds_doc: Optional[Dict[str, Any]], min_lift: float) -> List[Dict[str, Any]]:
    base_filter: Dict[str, Any] = {}
    if ds_doc:
        base_filter["$or"] = [{"dataset_id": str(ds_doc["_id"])}, {"dataset_id": ds_doc["_id"]}]
    rules = list(db[ASSOCIATION_RULES_COLLECTION].find(base_filter).sort([("lift", -1), ("confidence", -1)]).limit(200))
    if not rules and ds_doc:
        rules = list(db[ASSOCIATION_RULES_COLLECTION].find({}).sort([("lift", -1), ("confidence", -1)]).limit(200))
    filtered = [r for r in rules if float(r.get("lift") or 0.0) >= min_lift]
    return filtered if filtered else rules


def get_consumer_bundles(db: Database, current_user: Dict[str, Any], dataset_id: Optional[str] = None, min_lift: float = 1.0, limit: int = 20) -> Dict[str, Any]:
    owner_scope = str(current_user.get("owner_id") or current_user.get("_id") or "")
    ds_doc = _resolve_target_dataset(db, owner_scope, dataset_id=dataset_id)
    ds_key = str(ds_doc["_id"]) if ds_doc else "none"
    cache_key = f"bundles:{ds_key}:{min_lift}:{limit}"
    cached = _cache_get(cache_key)
    if cached is not None:
        return cached
    df = _load_dataset_frame(ds_doc)
    catalog_map = {c["product_name"].lower(): c for c in _build_product_catalog(df)}
    rules = _query_rules(db, ds_doc, min_lift)

    bundles: List[Dict[str, Any]] = []
    seen_pairs: Set[Tuple[str, ...]] = set()
    for r in rules:
        ant = [str(x).strip() for x in (r.get("antecedents") or []) if str(x).strip()]
        cons = [str(x).strip() for x in (r.get("consequents") or []) if str(x).strip()]
        combined = ant + [c for c in cons if c not in ant]
        if len(combined) < 2:
            continue
        key = tuple(sorted(x.lower() for x in combined))
        if key in seen_pairs:
            continue
        seen_pairs.add(key)

        bundle_price: Optional[float] = 0.0
        missing_p = False
        real_discs: List[float] = []
        items_detail = []
        for name in combined:
            meta = catalog_map.get(name.lower(), {})
            p = meta.get("price")
            d = meta.get("discount_percent") if meta.get("has_real_discount") else None
            if p is None:
                missing_p = True
            elif bundle_price is not None:
                bundle_price = round(bundle_price + float(p), 2)
            if d is not None:
                real_discs.append(float(d))
            items_detail.append({"product_name": name, "price": p, "discount_percent": d})

        bundles.append({
            "bundle_id": str(r.get("_id")),
            "products": combined,
            "antecedents": ant,
            "consequents": cons,
            "items": items_detail,
            "bundle_price": None if missing_p else bundle_price,
            "discount_percent": max(real_discs) if real_discs else None,
            "has_real_discount": len(real_discs) > 0,
            "support": r.get("support"),
            "confidence": r.get("confidence"),
            "lift": r.get("lift"),
            "explanation": "Customers frequently purchase these products together.",
        })
        if len(bundles) >= limit:
            break

    if not bundles and df is not None and not df.empty and {"transaction_id", "product_name"}.issubset(df.columns):
        clean = df.dropna(subset=["transaction_id", "product_name"]).copy()
        clean["transaction_id"] = clean["transaction_id"].astype(str).str.strip()
        clean["product_name"] = clean["product_name"].astype(str).str.strip()
        pair_counts: Counter = Counter()
        for _, grp in clean.groupby("transaction_id"):
            prods = sorted(set(grp["product_name"]))
            for i in range(len(prods)):
                for j in range(i + 1, len(prods)):
                    pair_counts[(prods[i], prods[j])] += 1
        total_tx = max(1, clean["transaction_id"].nunique())
        for (a, b), cnt in pair_counts.most_common(limit):
            key = tuple(sorted((a.lower(), b.lower())))
            if key in seen_pairs:
                continue
            seen_pairs.add(key)
            bundles.append({
                "bundle_id": f"popular-{a}-{b}",
                "products": [a, b],
                "antecedents": [a],
                "consequents": [b],
                "items": [
                    {"product_name": a, "price": catalog_map.get(a.lower(), {}).get("price"), "discount_percent": None},
                    {"product_name": b, "price": catalog_map.get(b.lower(), {}).get("price"), "discount_percent": None},
                ],
                "bundle_price": None,
                "discount_percent": None,
                "has_real_discount": False,
                "support": round(cnt / total_tx, 6),
                "confidence": None,
                "lift": None,
                "explanation": "Customers frequently purchase these products together.",
            })

    return _cache_set(cache_key, {"dataset_id": str(ds_doc["_id"]) if ds_doc else None, "bundles": bundles, "total": len(bundles)})


def get_consumer_recommendations(db: Database, current_user: Dict[str, Any], dataset_id: Optional[str] = None, search: Optional[str] = None, limit: int = 20) -> Dict[str, Any]:
    owner_scope = str(current_user.get("owner_id") or current_user.get("_id") or "")
    ds_doc = _resolve_target_dataset(db, owner_scope, dataset_id=dataset_id)
    df = _load_dataset_frame(ds_doc)
    catalog = _build_product_catalog(df)
    cat_map = {c["product_name"].lower(): c for c in catalog}
    purchase_items, purchase_history = _get_customer_purchase_items(db, current_user, df, cat_map=cat_map)
    has_history = len(purchase_items) > 0
    total_spent = round(sum(float(h.get("total_cost") or 0.0) for h in purchase_history), 2)

    rules = _query_rules(db, ds_doc, min_lift=1.0)
    bundles_resp = get_consumer_bundles(db, current_user, dataset_id=dataset_id, limit=limit)

    recs: List[Dict[str, Any]] = []
    seen: Set[str] = set()
    purchased_lower = {x.lower() for x in purchase_items}
    if has_history:
        for r in rules:
            ant = [str(x).strip() for x in (r.get("antecedents") or []) if str(x).strip()]
            cons = [str(x).strip() for x in (r.get("consequents") or []) if str(x).strip()]
            if any(a.lower() in purchased_lower for a in ant):
                for c in cons:
                    if c.lower() not in purchased_lower and c.lower() not in seen:
                        seen.add(c.lower())
                        meta = cat_map.get(c.lower(), {})
                        recs.append({
                            "product_name": c,
                            "price": meta.get("price"),
                            "discount_percent": meta.get("discount_percent") if meta.get("has_real_discount") else None,
                            "has_real_discount": bool(meta.get("has_real_discount")),
                            "confidence": r.get("confidence"),
                            "lift": r.get("lift"),
                            "explanation": f"Recommended from your purchase history and association rules (lift {r.get('lift')}).",
                        })

    popular_products = [
        {
            "product_name": c["product_name"],
            "purchase_count": c["purchase_count"],
            "price": c["price"],
            "discount_percent": c["discount_percent"] if c["has_real_discount"] else None,
            "has_real_discount": c["has_real_discount"],
            "explanation": "Popular product in the current catalog.",
        }
        for c in catalog[:limit]
    ]

    for pop in popular_products:
        if len(recs) >= limit:
            break
        if pop["product_name"].lower() not in seen:
            seen.add(pop["product_name"].lower())
            recs.append({
                "product_name": pop["product_name"],
                "price": pop["price"],
                "discount_percent": pop["discount_percent"],
                "has_real_discount": pop["has_real_discount"],
                "explanation": "Popular product combination & top item (no prior purchase history found)." if not has_history else "Popular catalog item.",
            })

    return {
        "dataset_id": str(ds_doc["_id"]) if ds_doc else None,
        "has_purchase_history": has_history,
        "purchase_history_items": purchase_items,
        "purchase_history": purchase_history,
        "total_spent": total_spent,
        "recommendations": recs[:limit],
        "personalized_bundles": bundles_resp.get("bundles", [])[:10],
        "frequently_bought_together": bundles_resp.get("bundles", [])[:10],
        "popular_products": popular_products[:12],
        "products": _build_product_catalog(df, search=search)[:50],
    }


def get_consumer_offers(db: Database, current_user: Dict[str, Any], dataset_id: Optional[str] = None, limit: int = 15) -> Dict[str, Any]:
    bundles_resp = get_consumer_bundles(db, current_user, dataset_id=dataset_id, limit=limit)
    owner_scope = str(current_user.get("owner_id") or current_user.get("_id") or "")
    ds_doc = _resolve_target_dataset(db, owner_scope, dataset_id=dataset_id)
    df = _load_dataset_frame(ds_doc)
    catalog = _build_product_catalog(df)
    discounted_products = [c for c in catalog if c.get("has_real_discount")][:limit]
    bundle_offers = [b for b in bundles_resp.get("bundles", [])[:limit]]
    return {
        "dataset_id": str(ds_doc["_id"]) if ds_doc else None,
        "discounts_available_in_dataset": len(discounted_products) > 0 or any(b.get("has_real_discount") for b in bundle_offers),
        "discounted_products": discounted_products,
        "bundle_offers": bundle_offers,
    }


def record_consumer_purchase(db: Database, current_user: Dict[str, Any], products: List[str]) -> Dict[str, Any]:
    cleaned = [str(p).strip() for p in (products or []) if str(p).strip()]
    owner_scope = str(current_user.get("owner_id") or current_user.get("_id") or "")
    ds_doc = _resolve_target_dataset(db, owner_scope)
    df = _load_dataset_frame(ds_doc)
    cat_map = {c["product_name"].lower(): c for c in _build_product_catalog(df)}
    items_detail, total_cost = _score_purchase_items(cleaned, cat_map)
    doc = {
        "user_id": str(current_user.get("_id") or current_user.get("id") or ""),
        "email": str(current_user.get("email") or "").strip().lower(),
        "products": cleaned,
        "items": items_detail,
        "total_cost": total_cost,
        "purchased_at": datetime.now(timezone.utc),
    }
    res = db[CONSUMER_PURCHASES_COLLECTION].insert_one(doc)
    return {
        "purchase_id": str(res.inserted_id),
        "products": cleaned,
        "items": items_detail,
        "total_cost": total_cost,
        "purchased_at": doc["purchased_at"].isoformat(),
    }


_DF_CACHE = {}
_DF_CACHE_TTL = 300.0
_orig_load_dataset_frame = _load_dataset_frame

def _load_dataset_frame(dataset_doc):
    key = (str((dataset_doc or {}).get("_id") or ""), str((dataset_doc or {}).get("stored_path") or ""))
    now = _time.monotonic()
    hit = _DF_CACHE.get(key)
    if hit and (now - hit[0]) < _DF_CACHE_TTL:
        return hit[1].copy()
    df = _orig_load_dataset_frame(dataset_doc)
    _DF_CACHE[key] = (now, df)
    return df.copy() if df is not None else None
