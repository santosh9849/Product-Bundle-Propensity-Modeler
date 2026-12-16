from pathlib import Path
import time
from typing import Any, Dict, Optional, Tuple
from bson import ObjectId
import pandas as pd
from pymongo.database import Database

from app.database.collections import DATASETS_COLLECTION
from modules.algorithm_benchmark import run_algorithm_benchmark

_BACKEND_DIR = Path(__file__).resolve().parents[2]
_PROJECT_ROOT = Path(__file__).resolve().parents[3]
_BENCHMARK_CACHE: Dict[Tuple[str, float, float], Tuple[float, Dict[str, Any]]] = {}
_CACHE_TTL_SECONDS = 300.0
_MAX_BENCHMARK_ROWS = 15000


def _resolve_dataset(db: Database, user_id: str, dataset_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    if dataset_id:
        try:
            doc = db[DATASETS_COLLECTION].find_one({"_id": ObjectId(dataset_id)})
        except Exception:
            doc = db[DATASETS_COLLECTION].find_one({"_id": dataset_id})
        if doc:
            return doc
    latest_any = db[DATASETS_COLLECTION].find_one({}, sort=[("created_at", -1)])
    latest_user = db[DATASETS_COLLECTION].find_one({"user_id": user_id}, sort=[("created_at", -1)])
    if latest_user and latest_any and str(latest_user.get("_id")) != str(latest_any.get("_id")):
        u_cols = {str(c).lower() for c in (latest_user.get("columns") or [])}
        a_cols = {str(c).lower() for c in (latest_any.get("columns") or [])}
        has_prod_u = any(k in u_cols for k in ("product_name", "description", "item", "product", "product_id", "stockcode"))
        has_prod_a = any(k in a_cols for k in ("product_name", "description", "item", "product", "product_id", "stockcode"))
        if not has_prod_u and has_prod_a:
            return latest_any
    return latest_user or latest_any


def _resolve_existing_path(raw_path: str) -> Optional[Path]:
    p = Path(raw_path)
    candidates = [p]
    if not p.is_absolute():
        candidates.extend([_BACKEND_DIR / p, _PROJECT_ROOT / p])
    for cand in candidates:
        if cand.exists() and cand.is_file():
            return cand
    return None


def _load_df(ds_doc: Optional[Dict[str, Any]]) -> pd.DataFrame:
    if not ds_doc or not ds_doc.get("stored_path"):
        return pd.DataFrame()
    resolved = _resolve_existing_path(str(ds_doc["stored_path"]))
    if not resolved:
        return pd.DataFrame()
    df = pd.read_csv(resolved) if resolved.suffix.lower() == ".csv" else pd.read_excel(resolved)
    if len(df) > _MAX_BENCHMARK_ROWS:
        df = df.head(_MAX_BENCHMARK_ROWS).copy()
    df.columns = [str(c).strip() for c in df.columns]
    mapping: Dict[str, str] = ds_doc.get("column_mapping") or {}
    df = df.rename(columns={src: dst for dst, src in mapping.items() if src in df.columns})

    lower_lookup = {c.lower(): c for c in df.columns}
    auto_map: Dict[str, str] = {}
    aliases = {
        "transaction_id": ["transaction_id", "order_id", "invoice", "invoiceno", "invoice_no"],
        "product_name": ["product_name", "description", "item", "product", "product_id", "stockcode"],
        "quantity": ["quantity", "qty", "units"],
        "price": ["price", "unitprice", "unit_price", "amount"],
        "customer_id": ["customer_id", "customer id", "user_id", "userid"],
    }
    for canonical, candidates in aliases.items():
        if canonical not in df.columns:
            for cand in candidates:
                if cand in lower_lookup:
                    auto_map[lower_lookup[cand]] = canonical
                    break
    return df.rename(columns=auto_map) if auto_map else df


def benchmark_algorithms_for_user(
    db: Database,
    user_id: str,
    dataset_id: Optional[str] = None,
    min_support: float = 0.01,
    min_confidence: float = 0.2,
) -> Dict[str, Any]:
    ds_doc = _resolve_dataset(db, user_id, dataset_id=dataset_id)
    ds_key = str((ds_doc or {}).get("_id") or dataset_id or "none")
    cache_key = (ds_key, round(float(min_support), 6), round(float(min_confidence), 6))
    now = time.monotonic()
    cached = _BENCHMARK_CACHE.get(cache_key)
    if cached and (now - cached[0]) < _CACHE_TTL_SECONDS:
        return cached[1]

    df = _load_df(ds_doc)
    result = run_algorithm_benchmark(df, min_support=min_support, min_confidence=min_confidence)
    result["dataset_id"] = str(ds_doc["_id"]) if ds_doc else None
    result["dataset_name"] = (ds_doc.get("original_filename") or ds_doc.get("filename")) if ds_doc else None
    _BENCHMARK_CACHE[cache_key] = (now, result)
    return result
