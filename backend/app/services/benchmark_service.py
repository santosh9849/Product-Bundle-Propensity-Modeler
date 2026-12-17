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


def _has_transaction_and_product_cols(doc: Optional[Dict[str, Any]]) -> bool:
    if not doc:
        return False
    mapping = doc.get("column_mapping") or {}
    cols = {str(c).strip().lower() for c in (doc.get("columns") or [])}
    cols.update(str(k).strip().lower() for k in mapping.keys())
    cols.update(str(v).strip().lower() for v in mapping.values())
    has_tx = any(
        k in cols
        for k in ("transaction_id", "order_id", "invoice", "invoiceno", "invoice_no", "basket_id")
    )
    has_prod = any(
        k in cols
        for k in ("product_name", "description", "item", "product", "product_id", "stockcode")
    )
    return has_tx and has_prod


def _resolve_dataset(db: Database, user_id: str, dataset_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    if dataset_id:
        try:
            doc = db[DATASETS_COLLECTION].find_one({"_id": ObjectId(dataset_id)})
        except Exception:
            doc = db[DATASETS_COLLECTION].find_one({"_id": dataset_id})
        if doc:
            return doc

    user_docs = list(db[DATASETS_COLLECTION].find({"user_id": user_id}).sort("created_at", -1))
    all_docs = list(db[DATASETS_COLLECTION].find({}).sort("created_at", -1))

    for pool in (user_docs, all_docs):
        for doc in pool:
            if doc.get("status") == "ANALYZED" and _has_transaction_and_product_cols(doc):
                return doc
        for doc in pool:
            if _has_transaction_and_product_cols(doc):
                return doc

    return user_docs[0] if user_docs else (all_docs[0] if all_docs else None)


def _resolve_existing_path(raw_path: str, original_filename: Optional[str] = None) -> Optional[Path]:
    p = Path(raw_path)
    candidates = [p]
    if not p.is_absolute():
        candidates.extend([_BACKEND_DIR / p, _PROJECT_ROOT / p])
    for cand in candidates:
        if cand.exists() and cand.is_file():
            return cand

    names_to_try = [p.name]
    if original_filename and original_filename not in names_to_try:
        names_to_try.append(original_filename)

    for fname in names_to_try:
        for base in (_BACKEND_DIR / "uploads", _PROJECT_ROOT / "uploads", _PROJECT_ROOT / "dataset"):
            if base.exists():
                matches = list(base.rglob(f"*{fname}"))
                if matches:
                    return matches[0]
    return None


def _load_df(ds_doc: Optional[Dict[str, Any]]) -> pd.DataFrame:
    if not ds_doc or not ds_doc.get("stored_path"):
        return pd.DataFrame()
    orig_name = ds_doc.get("original_filename") or ds_doc.get("filename")
    resolved = _resolve_existing_path(str(ds_doc["stored_path"]), original_filename=orig_name)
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

_DF_CACHE = {}
_DF_CACHE_TTL = 300.0
_orig_load_df = _load_df

def _load_df(ds_doc):
    key = (str((ds_doc or {}).get("_id") or ""), str((ds_doc or {}).get("stored_path") or ""))
    now = time.monotonic()
    hit = _DF_CACHE.get(key)
    if hit and (now - hit[0]) < _DF_CACHE_TTL:
        return hit[1].copy()
    df = _orig_load_df(ds_doc)
    _DF_CACHE[key] = (now, df)
    return df.copy()
