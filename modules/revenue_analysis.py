from typing import Any, Dict, List, Optional
import pandas as pd


def analyze_revenue(file_path):
    # Load cleaned retail data
    retail = pd.read_csv(file_path)

    # Calculate total revenue
    total_revenue = retail["Revenue"].sum()

    # Revenue by product
    product_revenue = (
        retail.groupby("Description")["Revenue"]
        .sum()
        .sort_values(ascending=False)
        .reset_index()
    )

    # Top 10 revenue-generating products
    top_products = product_revenue.head(10)

    return total_revenue, top_products


def _season_from_month(month_num: int) -> str:
    if month_num in (12, 1, 2):
        return "Winter"
    if month_num in (3, 4, 5):
        return "Spring"
    if month_num in (6, 7, 8):
        return "Summer"
    return "Autumn"


def _safe_profit_margin(revenue: float, profit: float) -> Optional[float]:
    if revenue <= 0.0:
        return None
    return round((profit / revenue) * 100.0, 2)


def compute_profit_analytics(
    df: pd.DataFrame,
    cost_overrides: Optional[Dict[str, float]] = None,
    bundles: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Compute revenue, cost, profit (Revenue - Cost), and profit margin safely.
    Never invents actual profit when cost/price data is missing.
    """
    overrides_lower: Dict[str, float] = {
        str(k).strip().lower(): float(v)
        for k, v in (cost_overrides or {}).items()
        if str(k).strip() and v is not None
    }

    if df is None or df.empty:
        return {
            "has_pricing_data": False,
            "has_cost_data": False,
            "profit_status": "unavailable",
            "profit_label": "Profit Unavailable",
            "data_notice": "No dataset rows available to compute revenue or profit.",
            "total_revenue": 0.0,
            "total_cost": 0.0,
            "total_profit": 0.0,
            "profit_margin_percent": None,
            "product_profitability": [],
            "most_profitable_products": [],
            "least_profitable_products": [],
            "top_10_profitable_products": [],
            "bundle_profitability": [],
            "monthly_profit": [],
            "seasonal_profit": [],
        }

    work = df.copy()
    work.columns = [str(c).strip() for c in work.columns]

    lower_lookup = {c.lower(): c for c in work.columns}
    rename_map: Dict[str, str] = {}
    for canonical, candidates in {
        "product_name": ["product_name", "description", "item", "product"],
        "quantity": ["quantity", "qty"],
        "price": ["price", "unitprice", "unit_price"],
        "revenue": ["revenue", "total_revenue", "line_revenue", "amount"],
        "cost_price": ["cost_price", "unit_cost", "cost", "purchase_cost", "cogs"],
        "timestamp": ["timestamp", "invoicedate", "invoice_date", "order_date", "date"],
        "transaction_id": ["transaction_id", "order_id", "invoice", "invoiceno"],
    }.items():
        if canonical not in work.columns:
            for cand in candidates:
                if cand in lower_lookup:
                    rename_map[lower_lookup[cand]] = canonical
                    break
    if rename_map:
        work = work.rename(columns=rename_map)

    if "product_name" not in work.columns:
        return {
            "has_pricing_data": False,
            "has_cost_data": False,
            "profit_status": "unavailable",
            "profit_label": "Profit Unavailable",
            "data_notice": "Dataset does not contain a product name column.",
            "total_revenue": 0.0,
            "total_cost": 0.0,
            "total_profit": 0.0,
            "profit_margin_percent": None,
            "product_profitability": [],
            "most_profitable_products": [],
            "least_profitable_products": [],
            "top_10_profitable_products": [],
            "bundle_profitability": [],
            "monthly_profit": [],
            "seasonal_profit": [],
        }

    work = work.dropna(subset=["product_name"]).copy()
    work["product_name"] = work["product_name"].astype(str).str.strip()
    work = work[work["product_name"] != ""]

    qty_series = (
        pd.to_numeric(work["quantity"], errors="coerce").fillna(1.0)
        if "quantity" in work.columns
        else pd.Series(1.0, index=work.index)
    )
    price_series = (
        pd.to_numeric(work["price"], errors="coerce")
        if "price" in work.columns
        else pd.Series(float("nan"), index=work.index)
    )

    has_revenue_col = "revenue" in work.columns
    has_price_col = "price" in work.columns and not price_series.dropna().empty
    has_pricing_data = has_revenue_col or has_price_col

    if has_revenue_col:
        rev_series = pd.to_numeric(work["revenue"], errors="coerce").fillna(0.0)
    elif has_price_col:
        rev_series = (qty_series * price_series.fillna(0.0)).round(4)
    else:
        rev_series = pd.Series(0.0, index=work.index)

    work["_qty"] = qty_series
    work["_revenue"] = rev_series

    has_dataset_cost = False
    dataset_cost_series = pd.Series(float("nan"), index=work.index)
    if "cost_price" in work.columns:
        parsed_cost = pd.to_numeric(work["cost_price"], errors="coerce")
        if not parsed_cost.dropna().empty:
            has_dataset_cost = True
            dataset_cost_series = parsed_cost * qty_series

    override_series = work["product_name"].str.lower().map(overrides_lower)
    has_override_cost = not override_series.dropna().empty

    has_any_cost = has_dataset_cost or has_override_cost
    all_products = sorted(work["product_name"].unique())
    products_with_cost = {
        p
        for p in all_products
        if (p.lower() in overrides_lower)
        or (
            has_dataset_cost
            and not dataset_cost_series[work["product_name"] == p].dropna().empty
        )
    }

    if not has_pricing_data:
        profit_status = "unavailable"
        profit_label = "Profit Unavailable (No Pricing Data)"
        data_notice = (
            "This dataset (such as Instacart transaction data) does not include product prices or purchase costs. "
            "Actual profit is not computed or invented."
        )
    elif not has_any_cost:
        profit_status = "missing_cost"
        profit_label = "Cost Required for Profit"
        data_notice = (
            "Selling price/revenue is present, but product purchase costs are missing. "
            "Enter or import product costs to compute actual profit (Profit = Revenue - Cost)."
        )
    elif len(products_with_cost) < len(all_products):
        profit_status = "partial_cost"
        profit_label = "Partial Cost Data"
        data_notice = (
            f"Product costs provided for {len(products_with_cost)} of {len(all_products)} products. "
            "Products without cost data show revenue only without inventing profit."
        )
    else:
        profit_status = "actual"
        profit_label = "Actual Profit"
        data_notice = "Computed directly from dataset revenue and recorded product purchase costs (Profit = Revenue - Cost)."

    total_revenue = round(float(work["_revenue"].sum()), 2)

    # Product-level aggregation
    prod_rows: List[Dict[str, Any]] = []
    prod_profit_map: Dict[str, Optional[float]] = {}
    total_cost_acc = 0.0
    any_cost_computed = False

    for prod_name, grp in work.groupby("product_name"):
        p_rev = round(float(grp["_revenue"].sum()), 2)
        p_qty = round(float(grp["_qty"].sum()), 2)
        unit_price = (
            round(float(pd.to_numeric(grp["price"], errors="coerce").dropna().median()), 2)
            if "price" in grp.columns and not pd.to_numeric(grp["price"], errors="coerce").dropna().empty
            else None
        )

        unit_cost: Optional[float] = None
        if prod_name.lower() in overrides_lower:
            unit_cost = round(float(overrides_lower[prod_name.lower()]), 4)
            p_cost: Optional[float] = round(unit_cost * p_qty, 2)
        elif has_dataset_cost and not dataset_cost_series.loc[grp.index].dropna().empty:
            raw_c = pd.to_numeric(grp["cost_price"], errors="coerce").dropna()
            unit_cost = round(float(raw_c.median()), 4) if not raw_c.empty else None
            p_cost = round(float(dataset_cost_series.loc[grp.index].fillna(0.0).sum()), 2)
        else:
            p_cost = None

        if has_pricing_data and p_cost is not None:
            p_profit: Optional[float] = round(p_rev - p_cost, 2)
            p_margin: Optional[float] = _safe_profit_margin(p_rev, p_profit)
            total_cost_acc += p_cost
            any_cost_computed = True
            prod_profit_map[prod_name.lower()] = p_profit
        else:
            p_profit = None
            p_margin = None
            prod_profit_map[prod_name.lower()] = None

        prod_rows.append(
            {
                "product_name": prod_name,
                "quantity_sold": p_qty,
                "unit_price": unit_price,
                "unit_cost": unit_cost,
                "has_cost": p_cost is not None and has_pricing_data,
                "revenue": p_rev,
                "cost": p_cost,
                "profit": p_profit,
                "profit_margin_percent": p_margin,
            }
        )

    total_cost = round(total_cost_acc, 2) if any_cost_computed else 0.0
    total_profit: Optional[float] = (
        round(total_revenue - total_cost, 2) if (has_pricing_data and any_cost_computed) else None
    )
    profit_margin_percent: Optional[float] = (
        _safe_profit_margin(total_revenue, total_profit)
        if total_profit is not None
        else None
    )

    product_profitability = sorted(
        prod_rows,
        key=lambda r: (r["profit"] is not None, r["profit"] if r["profit"] is not None else float("-inf"), r["revenue"]),
        reverse=True,
    )
    profit_available_rows = [r for r in prod_rows if r["profit"] is not None]
    most_profitable_products = sorted(profit_available_rows, key=lambda r: r["profit"], reverse=True)[:10]
    least_profitable_products = sorted(profit_available_rows, key=lambda r: r["profit"])[:10]

    # Bundle profitability (from supplied bundles/rules without inventing profit if component costs are missing)
    bundle_profitability: List[Dict[str, Any]] = []
    prod_rev_map = {r["product_name"].lower(): r["revenue"] for r in prod_rows}
    prod_cost_map = {r["product_name"].lower(): r["cost"] for r in prod_rows}

    for b in bundles or []:
        b_prods = [str(x).strip() for x in (b.get("products") or []) if str(x).strip()]
        if not b_prods:
            continue
        b_rev = 0.0
        b_cost = 0.0
        b_has_all_cost = has_pricing_data
        for bp in b_prods:
            key = bp.lower()
            b_rev += float(prod_rev_map.get(key, 0.0))
            c_val = prod_cost_map.get(key)
            if c_val is None:
                b_has_all_cost = False
            else:
                b_cost += float(c_val)

        b_rev_r = round(b_rev, 2)
        b_cost_r = round(b_cost, 2) if b_has_all_cost else None
        b_profit_r = round(b_rev - b_cost, 2) if b_has_all_cost else None
        b_margin_r = _safe_profit_margin(b_rev_r, b_profit_r) if b_profit_r is not None else None

        bundle_profitability.append(
            {
                "bundle_id": b.get("bundle_id"),
                "products": b_prods,
                "revenue": b_rev_r,
                "cost": b_cost_r,
                "profit": b_profit_r,
                "profit_margin_percent": b_margin_r,
                "has_complete_cost": b_has_all_cost,
                "lift": b.get("lift"),
                "confidence": b.get("confidence"),
                "support": b.get("support"),
            }
        )

    bundle_profitability.sort(
        key=lambda x: (x["profit"] is not None, x["profit"] if x["profit"] is not None else float("-inf"), x["revenue"]),
        reverse=True,
    )

    # Monthly & seasonal profit when timestamp column is available
    monthly_profit: List[Dict[str, Any]] = []
    seasonal_profit: List[Dict[str, Any]] = []

    if "timestamp" in work.columns:
        work["_dt"] = pd.to_datetime(work["timestamp"], errors="coerce")
        dated = work.dropna(subset=["_dt"]).copy()
        if not dated.empty:
            dated["_month"] = dated["_dt"].dt.to_period("M").astype(str)
            dated["_season"] = dated["_dt"].dt.month.apply(_season_from_month)

            # Row-level cost when unit cost is known
            def _row_cost(row: pd.Series) -> Optional[float]:
                pname = str(row["product_name"]).lower()
                if pname in overrides_lower:
                    return float(overrides_lower[pname]) * float(row["_qty"])
                if has_dataset_cost and "cost_price" in row and pd.notna(row["cost_price"]):
                    return float(row["cost_price"]) * float(row["_qty"])
                return None

            dated["_row_cost"] = dated.apply(_row_cost, axis=1)

            for m_key, m_grp in dated.groupby("_month"):
                m_rev = round(float(m_grp["_revenue"].sum()), 2)
                m_has_cost = has_pricing_data and not m_grp["_row_cost"].dropna().empty
                m_cost = round(float(m_grp["_row_cost"].dropna().sum()), 2) if m_has_cost else None
                m_prof = round(m_rev - m_cost, 2) if m_cost is not None else None
                monthly_profit.append(
                    {
                        "month": m_key,
                        "revenue": m_rev,
                        "cost": m_cost,
                        "profit": m_prof,
                        "profit_margin_percent": _safe_profit_margin(m_rev, m_prof) if m_prof is not None else None,
                    }
                )
            monthly_profit.sort(key=lambda x: x["month"])

            for s_key, s_grp in dated.groupby("_season"):
                s_rev = round(float(s_grp["_revenue"].sum()), 2)
                s_has_cost = has_pricing_data and not s_grp["_row_cost"].dropna().empty
                s_cost = round(float(s_grp["_row_cost"].dropna().sum()), 2) if s_has_cost else None
                s_prof = round(s_rev - s_cost, 2) if s_cost is not None else None
                seasonal_profit.append(
                    {
                        "season": s_key,
                        "revenue": s_rev,
                        "cost": s_cost,
                        "profit": s_prof,
                        "profit_margin_percent": _safe_profit_margin(s_rev, s_prof) if s_prof is not None else None,
                    }
                )

    return {
        "has_pricing_data": has_pricing_data,
        "has_cost_data": has_any_cost,
        "profit_status": profit_status,
        "profit_label": profit_label,
        "data_notice": data_notice,
        "total_revenue": total_revenue,
        "total_cost": total_cost,
        "total_profit": total_profit,
        "profit_margin_percent": profit_margin_percent,
        "product_profitability": product_profitability,
        "most_profitable_products": most_profitable_products,
        "least_profitable_products": least_profitable_products,
        "top_10_profitable_products": most_profitable_products,
        "bundle_profitability": bundle_profitability,
        "monthly_profit": monthly_profit,
        "seasonal_profit": seasonal_profit,
    }
