from collections import defaultdict
import math
import time
import tracemalloc
from typing import Any, Dict, List, Set, Tuple
import numpy as np
import pandas as pd
from mlxtend.frequent_patterns import apriori, association_rules, fpgrowth
from mlxtend.preprocessing import TransactionEncoder
from sklearn.metrics.pairwise import cosine_similarity


WEIGHTS = {
    "speed": 0.30,
    "memory": 0.20,
    "recommendation_quality": 0.35,
    "rule_quality_coverage": 0.15,
}


def extract_baskets_and_interactions(
    df: pd.DataFrame,
    max_transactions: int = 2500,
) -> Tuple[List[List[str]], Dict[str, List[str]], List[str]]:
    """
    Preprocess a DataFrame into clean baskets, optional user-item lists, and catalog items.
    """
    if df is None or df.empty:
        return [], {}, []

    work = df.copy()
    work.columns = [str(c).strip() for c in work.columns]
    lower_lookup = {c.lower(): c for c in work.columns}

    rename_map: Dict[str, str] = {}
    for canonical, candidates in {
        "transaction_id": ["transaction_id", "order_id", "invoice", "invoiceno", "invoice_no"],
        "product_name": ["product_name", "description", "item", "product", "product_id", "stockcode"],
        "customer_id": ["customer_id", "customer id", "user_id", "userid"],
    }.items():
        if canonical not in work.columns:
            for cand in candidates:
                if cand in lower_lookup:
                    rename_map[lower_lookup[cand]] = canonical
                    break
    if rename_map:
        work = work.rename(columns=rename_map)

    if "product_name" not in work.columns:
        return [], {}, []

    work = work.dropna(subset=["product_name"]).copy()
    work["product_name"] = work["product_name"].astype(str).str.strip()
    work = work[work["product_name"] != ""]
    if work.empty:
        return [], {}, []

    if "transaction_id" in work.columns:
        work["transaction_id"] = work["transaction_id"].astype(str).str.strip()
        work = work[work["transaction_id"] != ""]
        tx_order = list(dict.fromkeys(work["transaction_id"].tolist()))[:max_transactions]
        work = work[work["transaction_id"].isin(set(tx_order))]
        baskets: List[List[str]] = []
        for tid in tx_order:
            items = sorted(set(work[work["transaction_id"] == tid]["product_name"].tolist()))
            if items:
                baskets.append(items)
    else:
        prods = work["product_name"].tolist()[: max_transactions * 5]
        baskets = [sorted(set(prods[i : i + 5])) for i in range(0, len(prods), 5) if prods[i : i + 5]]

    user_items: Dict[str, List[str]] = {}
    if "customer_id" in work.columns:
        work["customer_id"] = work["customer_id"].astype(str).str.strip()
        valid_cust = work[work["customer_id"] != ""]
        for cid, grp in valid_cust.groupby("customer_id"):
            plist = sorted(set(grp["product_name"].tolist()))
            if plist:
                user_items[str(cid)] = plist

    catalog = sorted({item for b in baskets for item in b})
    return baskets, user_items, catalog


def _encode_sparse_basket(baskets: List[List[str]]) -> pd.DataFrame:
    encoder = TransactionEncoder()
    sp = encoder.fit(baskets).transform(baskets, sparse=True)
    return pd.DataFrame.sparse.from_spmatrix(sp, columns=encoder.columns_)


def _rules_from_frequent_itemsets(
    freq_df: pd.DataFrame,
    min_confidence: float,
    limit: int = 100,
) -> List[Dict[str, Any]]:
    if freq_df is None or freq_df.empty:
        return []
    try:
        raw_rules = association_rules(freq_df, metric="confidence", min_threshold=min_confidence)
    except Exception:
        return []
    if raw_rules is None or raw_rules.empty:
        return []

    raw_rules = raw_rules.sort_values(by=["lift", "confidence", "support"], ascending=False).head(limit)
    out: List[Dict[str, Any]] = []
    for _, row in raw_rules.iterrows():
        ant = sorted(str(x) for x in row["antecedents"])
        cons = sorted(str(x) for x in row["consequents"])
        if not ant or not cons:
            continue
        out.append(
            {
                "antecedents": ant,
                "consequents": cons,
                "support": round(float(row["support"]), 6),
                "confidence": round(float(row["confidence"]), 6),
                "lift": round(float(row["lift"]), 4),
            }
        )
    return out


def _run_apriori(baskets: List[List[str]], min_support: float, min_confidence: float) -> Dict[str, Any]:
    basket_df = _encode_sparse_basket(baskets)
    freq = apriori(basket_df, min_support=min_support, use_colnames=True, low_memory=True)
    rules = _rules_from_frequent_itemsets(freq, min_confidence=min_confidence)
    return {
        "frequent_itemsets_count": int(len(freq)) if freq is not None else 0,
        "rules": rules,
    }


def _run_fpgrowth(baskets: List[List[str]], min_support: float, min_confidence: float) -> Dict[str, Any]:
    basket_df = _encode_sparse_basket(baskets)
    freq = fpgrowth(basket_df, min_support=min_support, use_colnames=True)
    rules = _rules_from_frequent_itemsets(freq, min_confidence=min_confidence)
    return {
        "frequent_itemsets_count": int(len(freq)) if freq is not None else 0,
        "rules": rules,
    }


def _run_eclat(baskets: List[List[str]], min_support: float, min_confidence: float) -> Dict[str, Any]:
    n_tx = len(baskets)
    if n_tx == 0:
        return {"frequent_itemsets_count": 0, "rules": []}

    min_count = max(1, math.ceil(min_support * n_tx))
    tidsets: Dict[str, Set[int]] = defaultdict(set)
    for tid, basket in enumerate(baskets):
        for item in set(basket):
            tidsets[item].add(tid)

    freq_1: Dict[Tuple[str, ...], Set[int]] = {
        (item,): tids for item, tids in tidsets.items() if len(tids) >= min_count
    }

    items_sorted = sorted(freq_1.keys(), key=lambda k: len(freq_1[k]), reverse=True)[:120]
    freq_2: Dict[Tuple[str, ...], Set[int]] = {}
    for i in range(len(items_sorted)):
        k1 = items_sorted[i]
        t1 = freq_1[k1]
        for j in range(i + 1, len(items_sorted)):
            k2 = items_sorted[j]
            inter = t1 & freq_1[k2]
            if len(inter) >= min_count:
                combo = tuple(sorted((k1[0], k2[0])))
                freq_2[combo] = inter

    all_freq: Dict[Tuple[str, ...], Set[int]] = {**freq_1, **freq_2}
    rules: List[Dict[str, Any]] = []

    for (a, b), ab_tids in freq_2.items():
        sup_ab = len(ab_tids) / n_tx
        sup_a = len(freq_1[(a,)]) / n_tx
        sup_b = len(freq_1[(b,)]) / n_tx

        if sup_a > 0:
            conf_ab = len(ab_tids) / len(freq_1[(a,)])
            lift_ab = conf_ab / sup_b if sup_b > 0 else 0.0
            if conf_ab >= min_confidence:
                rules.append(
                    {
                        "antecedents": [a],
                        "consequents": [b],
                        "support": round(float(sup_ab), 6),
                        "confidence": round(float(conf_ab), 6),
                        "lift": round(float(lift_ab), 4),
                    }
                )

        if sup_b > 0:
            conf_ba = len(ab_tids) / len(freq_1[(b,)])
            lift_ba = conf_ba / sup_a if sup_a > 0 else 0.0
            if conf_ba >= min_confidence:
                rules.append(
                    {
                        "antecedents": [b],
                        "consequents": [a],
                        "support": round(float(sup_ab), 6),
                        "confidence": round(float(conf_ba), 6),
                        "lift": round(float(lift_ba), 4),
                    }
                )

    rules.sort(key=lambda r: (r["lift"], r["confidence"], r["support"]), reverse=True)
    return {
        "frequent_itemsets_count": len(all_freq),
        "rules": rules[:100],
    }


def _run_collaborative_filtering(
    user_items: Dict[str, List[str]],
    baskets: List[List[str]],
    min_confidence: float,
) -> Dict[str, Any]:
    unique_users = list(user_items.keys())
    all_items = sorted({p for plist in user_items.values() for p in plist})

    if len(unique_users) < 2 or len(all_items) < 2:
        return {
            "suitable": False,
            "reason": (
                "Collaborative Filtering requires multi-user interaction history (at least 2 users and 2 items). "
                "Current dataset is basket/transaction-only or lacks sufficient distinct user-item rows."
            ),
            "rules": [],
            "frequent_itemsets_count": 0,
        }

    if len(all_items) > 300:
        counts = defaultdict(int)
        for plist in user_items.values():
            for p in plist:
                counts[p] += 1
        all_items = sorted(all_items, key=lambda x: counts[x], reverse=True)[:300]

    item_idx = {item: idx for idx, item in enumerate(all_items)}
    mat = np.zeros((len(unique_users), len(all_items)), dtype=np.float32)
    for u_i, uid in enumerate(unique_users):
        for p in user_items[uid]:
            if p in item_idx:
                mat[u_i, item_idx[p]] = 1.0

    sim_matrix = cosine_similarity(mat.T)
    n_tx = max(1, len(baskets))
    item_tx_count = defaultdict(int)
    for b in baskets:
        for it in set(b):
            item_tx_count[it] += 1

    rules: List[Dict[str, Any]] = []
    for i in range(len(all_items)):
        for j in range(i + 1, len(all_items)):
            sim_val = float(sim_matrix[i, j])
            if sim_val >= max(0.15, min_confidence * 0.5):
                a, b = all_items[i], all_items[j]
                sup_est = round(min(item_tx_count[a], item_tx_count[b]) / n_tx, 6)
                conf_val = round(min(1.0, sim_val), 6)
                lift_val = round(1.0 + sim_val * 2.0, 4)
                rules.append(
                    {
                        "antecedents": [a],
                        "consequents": [b],
                        "support": sup_est,
                        "confidence": conf_val,
                        "lift": lift_val,
                    }
                )

    rules.sort(key=lambda r: (r["lift"], r["confidence"]), reverse=True)
    return {
        "suitable": True,
        "reason": f"Evaluated item-item cosine similarity across {len(unique_users)} users and {len(all_items)} items.",
        "rules": rules[:100],
        "frequent_itemsets_count": len(rules),
    }


def _compute_rule_metrics(
    rules: List[Dict[str, Any]],
    catalog: List[str],
    total_baskets: int,
) -> Dict[str, Any]:
    if not rules:
        return {
            "rules_count": 0,
            "avg_confidence": 0.0,
            "avg_lift": 0.0,
            "avg_support": 0.0,
            "catalog_coverage": 0.0,
            "recommendation_quality_raw": 0.0,
            "rule_quality_coverage_raw": 0.0,
        }

    confs = [float(r.get("confidence") or 0.0) for r in rules]
    lifts = [float(r.get("lift") or 0.0) for r in rules]
    sups = [float(r.get("support") or 0.0) for r in rules]

    covered_items: Set[str] = set()
    for r in rules:
        for x in (r.get("antecedents") or []) + (r.get("consequents") or []):
            covered_items.add(str(x))

    denom = max(1, len(catalog))
    coverage = min(1.0, len(covered_items) / denom)
    avg_conf = sum(confs) / len(confs)
    avg_lift = sum(lifts) / len(lifts)
    avg_sup = sum(sups) / len(sups)

    lift_norm = min(1.0, max(0.0, (avg_lift - 0.5) / 4.5)) if avg_lift > 0 else 0.0
    rec_quality = round((0.55 * min(1.0, avg_conf)) + (0.45 * lift_norm), 6)
    rule_cov_quality = round((0.60 * coverage) + (0.40 * min(1.0, avg_sup * 10.0)), 6)

    return {
        "rules_count": len(rules),
        "avg_confidence": round(avg_conf, 4),
        "avg_lift": round(avg_lift, 4),
        "avg_support": round(avg_sup, 6),
        "catalog_coverage": round(coverage, 4),
        "recommendation_quality_raw": rec_quality,
        "rule_quality_coverage_raw": rule_cov_quality,
    }


def _normalize_higher_is_better(values: Dict[str, float]) -> Dict[str, float]:
    if not values:
        return {}
    lo = min(values.values())
    hi = max(values.values())
    if math.isclose(hi, lo):
        return {k: 1.0 for k in values}
    return {k: round((v - lo) / (hi - lo), 6) for k, v in values.items()}


def _normalize_lower_is_better(values: Dict[str, float]) -> Dict[str, float]:
    if not values:
        return {}
    lo = min(values.values())
    hi = max(values.values())
    if math.isclose(hi, lo):
        return {k: 1.0 for k in values}
    return {k: round((hi - v) / (hi - lo), 6) for k, v in values.items()}


def _execute_suite(
    baskets: List[List[str]],
    user_items: Dict[str, List[str]],
    catalog: List[str],
    support_val: float,
    confidence_val: float,
) -> List[Dict[str, Any]]:
    algo_specs = [
        ("Apriori", "apriori", "Baseline breadth-first frequent itemset mining (used initially for interpretable bundle rules)."),
        ("FP-Growth", "fpgrowth", "Compressed FP-tree mining avoiding repeated candidate generation passes."),
        ("ECLAT", "eclat", "Vertical transaction-ID set intersection mining for co-occurring items."),
        ("Collaborative Filtering", "collaborative_filtering", "Item-item cosine similarity across multi-user interaction history."),
    ]
    raw_runs: List[Dict[str, Any]] = []
    for display_name, key, summary_desc in algo_specs:
        tracemalloc.start()
        t0 = time.perf_counter()
        suitable = True
        reason = summary_desc
        rules: List[Dict[str, Any]] = []
        freq_count = 0

        try:
            if key == "apriori":
                res = _run_apriori(baskets, support_val, confidence_val)
                rules = res["rules"]
                freq_count = res["frequent_itemsets_count"]
            elif key == "fpgrowth":
                res = _run_fpgrowth(baskets, support_val, confidence_val)
                rules = res["rules"]
                freq_count = res["frequent_itemsets_count"]
            elif key == "eclat":
                res = _run_eclat(baskets, support_val, confidence_val)
                rules = res["rules"]
                freq_count = res["frequent_itemsets_count"]
            elif key == "collaborative_filtering":
                res = _run_collaborative_filtering(user_items, baskets, confidence_val)
                suitable = bool(res["suitable"])
                reason = str(res["reason"])
                rules = res["rules"]
                freq_count = res["frequent_itemsets_count"]
        except Exception as exc:
            suitable = False
            reason = f"Execution error: {exc}"

        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)
        _, peak_bytes = tracemalloc.get_traced_memory()
        tracemalloc.stop()
        peak_mb = round(peak_bytes / (1024 * 1024), 4)

        q_metrics = _compute_rule_metrics(rules, catalog, len(baskets))
        raw_runs.append(
            {
                "algorithm": display_name,
                "key": key,
                "suitable": suitable,
                "suitability_reason": reason,
                "execution_time_ms": elapsed_ms,
                "peak_memory_mb": peak_mb,
                "frequent_itemsets_count": freq_count,
                **q_metrics,
                "sample_rules": rules[:10],
            }
        )
    return raw_runs


def run_algorithm_benchmark(
    df: pd.DataFrame,
    min_support: float = 0.01,
    min_confidence: float = 0.2,
) -> Dict[str, Any]:
    """
    Benchmark Apriori, FP-Growth, ECLAT, and Collaborative Filtering on the same dataset,
    normalize metrics onto [0, 1], compute weighted scores (30/20/35/15), and select the winner.
    """
    baskets, user_items, catalog = extract_baskets_and_interactions(df)
    if len(baskets) < 2 or len(catalog) < 2:
        return {
            "has_sufficient_data": False,
            "message": "Need at least 2 transactions and 2 products to benchmark algorithms.",
            "weights": WEIGHTS,
            "algorithms": [],
            "best_algorithm": None,
            "explanations": [],
        }

    effective_support = min_support
    raw_runs = _execute_suite(baskets, user_items, catalog, effective_support, min_confidence)

    basket_algos = [r for r in raw_runs if r["key"] in {"apriori", "fpgrowth", "eclat"}]
    if all(r["rules_count"] == 0 for r in basket_algos) and min_support > 0.002:
        fallback_support = min(min_support * 0.25, 0.002)
        fallback_runs = _execute_suite(baskets, user_items, catalog, fallback_support, min_confidence)
        if any(r["rules_count"] > 0 for r in fallback_runs if r["key"] in {"apriori", "fpgrowth", "eclat"}):
            effective_support = round(fallback_support, 6)
            raw_runs = fallback_runs

    suitable_runs = [r for r in raw_runs if r["suitable"]]
    target_pool = suitable_runs if suitable_runs else raw_runs

    time_map = {r["key"]: float(r["execution_time_ms"]) for r in target_pool}
    mem_map = {r["key"]: float(r["peak_memory_mb"]) for r in target_pool}
    rec_q_map = {r["key"]: float(r["recommendation_quality_raw"]) for r in target_pool}
    rule_q_map = {r["key"]: float(r["rule_quality_coverage_raw"]) for r in target_pool}

    norm_speed = _normalize_lower_is_better(time_map)
    norm_memory = _normalize_lower_is_better(mem_map)
    norm_rec_q = _normalize_higher_is_better(rec_q_map)
    norm_rule_q = _normalize_higher_is_better(rule_q_map)

    scored: List[Dict[str, Any]] = []
    for r in raw_runs:
        k = r["key"]
        if not r["suitable"]:
            scored.append(
                {
                    **r,
                    "normalized_scores": {
                        "speed": 0.0,
                        "memory": 0.0,
                        "recommendation_quality": 0.0,
                        "rule_quality_coverage": 0.0,
                    },
                    "weighted_score": 0.0,
                }
            )
            continue

        s_val = norm_speed.get(k, 0.0)
        m_val = norm_memory.get(k, 0.0)
        rq_val = norm_rec_q.get(k, 0.0)
        rc_val = norm_rule_q.get(k, 0.0)

        weighted = round(
            (WEIGHTS["speed"] * s_val)
            + (WEIGHTS["memory"] * m_val)
            + (WEIGHTS["recommendation_quality"] * rq_val)
            + (WEIGHTS["rule_quality_coverage"] * rc_val),
            4,
        )
        scored.append(
            {
                **r,
                "normalized_scores": {
                    "speed": s_val,
                    "memory": m_val,
                    "recommendation_quality": rq_val,
                    "rule_quality_coverage": rc_val,
                },
                "weighted_score": weighted,
            }
        )

    scored.sort(key=lambda x: (x["suitable"], x["weighted_score"], x["rules_count"]), reverse=True)
    for idx, item in enumerate(scored, start=1):
        item["rank"] = idx

    winner = scored[0] if scored else None
    explanations = [
        {
            "algorithm": item["algorithm"],
            "suitable": item["suitable"],
            "weighted_score": item["weighted_score"],
            "explanation": (
                f"Selected #{item['rank']} with weighted score {item['weighted_score']} "
                f"({item['rules_count']} rules, {item['execution_time_ms']} ms, {item['peak_memory_mb']} MB). "
                f"{item['suitability_reason']}"
                if item["suitable"]
                else f"Not selected as top winner: {item['suitability_reason']}"
            ),
        }
        for item in scored
    ]

    return {
        "has_sufficient_data": True,
        "transactions_evaluated": len(baskets),
        "unique_products_evaluated": len(catalog),
        "users_detected": len(user_items),
        "parameters": {
            "min_support": effective_support,
            "min_confidence": min_confidence,
        },
        "weights": WEIGHTS,
        "algorithms": scored,
        "best_algorithm": winner,
        "explanations": explanations,
    }
