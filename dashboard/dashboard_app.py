import streamlit as st
import pandas as pd
import plotly.express as px
import ast
import re

# ==========================================
# PAGE CONFIGURATION
# ==========================================
st.set_page_config(
    page_title="Product Bundle Propensity Modeler",
    page_icon="🛒",
    layout="wide"
)

# ==========================================
# PROFESSIONAL DASHBOARD THEME
# ==========================================
st.markdown("""
<style>
    .stApp {
        background: linear-gradient(135deg, #0b1020 0%, #15132b 55%, #101827 100%);
        color: #f8fafc;
    }
    [data-testid="stSidebar"] {
        background: linear-gradient(180deg, #171536 0%, #111827 100%);
        border-right: 1px solid #39315f;
    }
    [data-testid="stMetric"] {
        background: linear-gradient(135deg, #211d45, #292052);
        border: 1px solid #51427f;
        padding: 18px;
        border-radius: 14px;
    }
    div[data-testid="stDataFrame"] {
        border: 1px solid #39315f;
        border-radius: 12px;
        overflow: hidden;
    }
    .block-container {
        padding-top: 2rem;
        padding-bottom: 3rem;
    }
    h1, h2, h3 {
        color: #f5f3ff !important;
    }
    p, label, .stCaption {
        color: #d1d5db;
    }
</style>
""", unsafe_allow_html=True)

# ==========================================
# HELPER: READ ASSOCIATION-RULE ITEMSETS
# ==========================================
def parse_itemset(value):
    """Convert CSV text such as frozenset({'Banana'}) into product names."""
    if pd.isna(value):
        return []

    text = str(value).strip()

    # Handle the string representation written by pandas for Python frozensets.
    if text.startswith("frozenset(") and text.endswith(")"):
        text = text[len("frozenset("):-1].strip()

    try:
        parsed = ast.literal_eval(text)
        if isinstance(parsed, (set, frozenset, list, tuple)):
            return [str(item).strip() for item in parsed]
        if isinstance(parsed, str):
            return [parsed.strip()]
    except (ValueError, SyntaxError):
        pass

    # Fallback for plain text values.
    text = re.sub(r"^[{\[]|[}\]]$", "", text)
    return [item.strip().strip("'\"") for item in text.split(",") if item.strip()]


# ==========================================
# LOAD DATASETS
# ==========================================
@st.cache_data
def load_data():
    rules_data = pd.read_csv("dataset/sampled/association_rules_8000.csv")
    retail_data = pd.read_csv("dataset/cleaned/online_retail_cleaned.csv")
    inventory_data = pd.read_csv("dataset/sampled/simulated_inventory.csv")

    # Convert date values and create a month column for the charts.
    retail_data["InvoiceDate"] = pd.to_datetime(
        retail_data["InvoiceDate"], errors="coerce"
    )
    retail_data = retail_data.dropna(subset=["InvoiceDate"]).copy()
    retail_data["Month"] = retail_data["InvoiceDate"].dt.month

    # Check that the expected columns exist before rendering the dashboard.
    required_rule_columns = ["antecedents", "consequents", "support", "confidence", "lift"]
    required_retail_columns = ["InvoiceDate", "Description", "Quantity", "Revenue"]
    required_inventory_columns = ["Product", "Warehouse", "Stock", "Reorder_Level", "Status"]

    for label, dataframe, required in [
        ("association rules", rules_data, required_rule_columns),
        ("retail data", retail_data, required_retail_columns),
        ("inventory data", inventory_data, required_inventory_columns),
    ]:
        missing = [column for column in required if column not in dataframe.columns]
        if missing:
            raise ValueError(f"Missing columns in {label}: {missing}")

    # Parse itemsets once so product selection and recommendations work correctly.
    rules_data["antecedent_items"] = rules_data["antecedents"].apply(parse_itemset)
    rules_data["consequent_items"] = rules_data["consequents"].apply(parse_itemset)

    return rules_data, retail_data, inventory_data


try:
    rules, retail, inventory = load_data()
except (FileNotFoundError, ValueError) as error:
    st.error("A required dataset is missing or has an unexpected format. Check the dataset paths and column names.")
    st.exception(error)
    st.stop()

# ==========================================
# SIDEBAR NAVIGATION
# ==========================================
st.sidebar.markdown("""
<div style="text-align:center; padding:18px 5px 12px;">
    <h1 style="color:#c4b5fd !important; font-size:28px;">🛒 BundlePro</h1>
    <p style="color:#a5b4fc; font-size:11px; letter-spacing:1px;">
        PRODUCT ANALYTICS SYSTEM
    </p>
</div>
""", unsafe_allow_html=True)

st.sidebar.markdown("---")
st.sidebar.markdown("### MAIN MENU")

pages = [
    "🏠 Dashboard Overview",
    "🛍️ Bundle Recommendations",
    "💰 Revenue Analytics",
    "📅 Seasonal Analysis",
    "🏬 Inventory Management"
]

navigation = st.sidebar.radio(
    "Navigate",
    pages,
    label_visibility="collapsed"
)

st.sidebar.markdown("---")
st.sidebar.markdown("### 📊 SYSTEM STATUS")
st.sidebar.success("All datasets loaded successfully")
st.sidebar.caption("Product Bundle Propensity Modeler | 2026")

# ==========================================
# COMMON METRICS
# ==========================================
total_revenue = retail["Revenue"].sum()
total_products = inventory["Product"].nunique()
total_warehouses = inventory["Warehouse"].nunique()
reorder_count = (
    inventory["Status"] == "Reorder Required"
).sum()

# ==========================================
# PAGE 1: DASHBOARD OVERVIEW
# ==========================================
if navigation == "🏠 Dashboard Overview":

    st.title("🛒 Product Bundle Propensity Modeler")

    st.markdown("""
    <div style="
        background:linear-gradient(110deg,#171536,#34206b,#171536);
        padding:26px;border-radius:16px;border:1px solid #6546a5;
        margin:12px 0 24px 0;">
        <h2 style="color:#ffffff !important;margin:0 0 8px 0;">
            Welcome to BundlePro 👋
        </h2>
        <p style="color:#ddd6fe;margin:0;">
            Your product analytics workspace for bundle recommendations,
            revenue performance, seasonal demand and inventory insights.
        </p>
    </div>
    """, unsafe_allow_html=True)

    st.header("📊 Business Overview")
    col1, col2, col3, col4 = st.columns(4)

    with col1:
        st.metric("💰 Total Revenue", f"£{total_revenue:,.2f}")
    with col2:
        st.metric("📦 Inventory Products", f"{total_products:,}")
    with col3:
        st.metric("🏬 Warehouses", f"{total_warehouses:,}")
    with col4:
        st.metric("⚠️ Reorder Required", f"{reorder_count:,}")

    st.markdown("---")
    st.subheader("✨ Explore Your Analytics")

    overview_col1, overview_col2 = st.columns(2)

    with overview_col1:
        st.markdown("""
        <div style="background:#211d45;padding:20px;border-radius:14px;
                    border:1px solid #51427f;min-height:150px;">
            <h3>🛍️ Bundle Recommendations</h3>
            <p>Discover products frequently purchased together using
            Apriori association rules.</p>
        </div>
        """, unsafe_allow_html=True)

    with overview_col2:
        st.markdown("""
        <div style="background:#211d45;padding:20px;border-radius:14px;
                    border:1px solid #51427f;min-height:150px;">
            <h3>💰 Revenue Analytics</h3>
            <p>Explore revenue performance and identify top
            revenue-generating products.</p>
        </div>
        """, unsafe_allow_html=True)

    overview_col3, overview_col4 = st.columns(2)

    with overview_col3:
        st.markdown("""
        <div style="background:#211d45;padding:20px;border-radius:14px;
                    border:1px solid #51427f;min-height:150px;">
            <h3>📅 Seasonal Analysis</h3>
            <p>Compare monthly demand and revenue to identify
            high-demand periods.</p>
        </div>
        """, unsafe_allow_html=True)

    with overview_col4:
        st.markdown("""
        <div style="background:#211d45;padding:20px;border-radius:14px;
                    border:1px solid #51427f;min-height:150px;">
            <h3>🏬 Inventory Management</h3>
            <p>Filter simulated warehouse stock and monitor
            products requiring reorder.</p>
        </div>
        """, unsafe_allow_html=True)

    st.info(
        "Data note: Instacart basket recommendations and Online Retail II "
        "revenue analytics are separate datasets. Inventory figures are simulated."
    )

# ==========================================
# PAGE 2: BUNDLE RECOMMENDATIONS
# ==========================================
elif navigation == "🛍️ Bundle Recommendations":

    st.title("🛍️ Product Bundle Recommendations")
    st.write(
        "Select a product to discover items that are frequently purchased "
        "together, based on Apriori association rules."
    )

    if rules.empty:
        st.warning("No association rules are available.")
    else:
        all_products = sorted({
            item
            for item_list in rules["antecedent_items"]
            for item in item_list
        })

        if not all_products:
            st.warning("No products are available in the association rules.")
        else:
            selected_product = st.selectbox(
                "🛒 Select a product",
                all_products
            )

            recommendations = rules[
                rules["antecedent_items"].apply(
                    lambda items: selected_product in items
                )
            ].sort_values(by="lift", ascending=False).copy()

            # Show clean product names instead of the raw frozenset text.
            recommendations["antecedents"] = recommendations["antecedent_items"].apply(
                lambda items: ", ".join(items)
            )
            recommendations["consequents"] = recommendations["consequent_items"].apply(
                lambda items: ", ".join(items)
            )

            st.subheader("🎯 Recommended Products")

            if not recommendations.empty:
                st.dataframe(
                    recommendations[
                        ["antecedents", "consequents",
                         "support", "confidence", "lift"]
                    ],
                    use_container_width=True,
                    hide_index=True
                )
            else:
                st.warning("No recommendations found for this product.")

            st.markdown("---")
            st.subheader("⭐ Top Product Association Rules")

            bundle_display = rules[
                ["antecedent_items", "consequent_items", "support", "confidence", "lift"]
            ].copy()
            bundle_display["antecedent_items"] = bundle_display["antecedent_items"].apply(
                lambda items: ", ".join(items)
            )
            bundle_display["consequent_items"] = bundle_display["consequent_items"].apply(
                lambda items: ", ".join(items)
            )

            bundle_display.columns = [
                "🛒 Product Purchased",
                "🎯 Recommended Product",
                "📊 Support",
                "📈 Confidence",
                "⭐ Lift"
            ]

            st.dataframe(
                bundle_display.head(20),
                use_container_width=True,
                hide_index=True
            )

            st.caption(
                "Recommendations are generated from the Instacart basket dataset."
            )

# ==========================================
# PAGE 3: REVENUE ANALYTICS
# ==========================================
elif navigation == "💰 Revenue Analytics":

    st.title("💰 Revenue Performance Analytics")
    st.caption("Revenue analysis is based on the Online Retail II dataset (GBP).")

    revenue_col1, revenue_col2 = st.columns(2)

    top_revenue = (
        retail.groupby("Description")["Revenue"]
        .sum()
        .sort_values(ascending=False)
        .head(10)
        .reset_index()
    )

    monthly_revenue = (
        retail.groupby("Month", as_index=False)["Revenue"]
        .sum()
        .sort_values("Month")
    )

    with revenue_col1:
        revenue_chart = px.bar(
            top_revenue,
            x="Revenue",
            y="Description",
            orientation="h",
            title="🏆 Top 10 Revenue-Generating Products",
            color="Revenue",
            color_continuous_scale="Purples",
            template="plotly_dark",
            labels={"Revenue": "Revenue (£)", "Description": "Product"}
        )
        revenue_chart.update_layout(
            yaxis={"categoryorder": "total ascending"},
            paper_bgcolor="#101326",
            plot_bgcolor="#101326",
            font_color="white"
        )
        st.plotly_chart(revenue_chart, use_container_width=True)

    with revenue_col2:
        monthly_revenue_chart = px.area(
            monthly_revenue,
            x="Month",
            y="Revenue",
            title="📈 Monthly Revenue Trend",
            template="plotly_dark",
            color_discrete_sequence=["#a78bfa"],
            markers=True
        )
        monthly_revenue_chart.update_layout(
            paper_bgcolor="#101326",
            plot_bgcolor="#101326",
            font_color="white",
            xaxis_title="Month",
            yaxis_title="Revenue (£)"
        )
        st.plotly_chart(monthly_revenue_chart, use_container_width=True)

    st.markdown("---")
    st.subheader("📋 Top Revenue Products")
    st.dataframe(
        top_revenue,
        use_container_width=True,
        hide_index=True
    )

# ==========================================
# PAGE 4: SEASONAL ANALYSIS
# ==========================================
elif navigation == "📅 Seasonal Analysis":

    st.title("📅 Seasonal Demand Analytics")
    st.write(
        "Analyze monthly product demand and revenue using Online Retail II."
    )

    monthly_demand = (
        retail.groupby("Month")
        .agg(
            Total_Quantity=("Quantity", "sum"),
            Total_Revenue=("Revenue", "sum")
        )
        .reset_index()
        .sort_values("Month")
    )

    season_col1, season_col2 = st.columns(2)

    with season_col1:
        demand_chart = px.area(
            monthly_demand,
            x="Month",
            y="Total_Quantity",
            title="📦 Monthly Product Demand",
            template="plotly_dark",
            color_discrete_sequence=["#a78bfa"],
            markers=True
        )
        demand_chart.update_layout(
            paper_bgcolor="#101326",
            plot_bgcolor="#101326",
            font_color="white",
            xaxis_title="Month",
            yaxis_title="Quantity Sold"
        )
        st.plotly_chart(demand_chart, use_container_width=True)

    with season_col2:
        seasonal_revenue_chart = px.bar(
            monthly_demand,
            x="Month",
            y="Total_Revenue",
            title="💰 Monthly Revenue",
            template="plotly_dark",
            color="Total_Revenue",
            color_continuous_scale="Purples"
        )
        seasonal_revenue_chart.update_layout(
            paper_bgcolor="#101326",
            plot_bgcolor="#101326",
            font_color="white",
            xaxis_title="Month",
            yaxis_title="Revenue (£)"
        )
        st.plotly_chart(
            seasonal_revenue_chart,
            use_container_width=True
        )

    st.subheader("📊 Monthly Demand and Revenue Data")
    st.dataframe(
        monthly_demand,
        use_container_width=True,
        hide_index=True
    )

# ==========================================
# PAGE 5: INVENTORY MANAGEMENT
# ==========================================
elif navigation == "🏬 Inventory Management":

    st.title("🏬 Inventory Management")
    st.info(
        "Inventory quantities and warehouse distribution are simulated "
        "for project demonstration purposes; they are not live stock data."
    )

    st.header("🔎 Advanced Inventory Filters")
    st.write("Filter inventory by product, warehouse and stock status.")

    # Create three filter columns
    filter1, filter2, filter3 = st.columns(3)

    with filter1:
        product_options = ["All Products"] + sorted(
            inventory["Product"].dropna().unique().tolist()
        )
        selected_filter_product = st.selectbox(
            "📦 Select Product",
            product_options
        )

    with filter2:
        warehouse_options = ["All Warehouses"] + sorted(
            inventory["Warehouse"].dropna().unique().tolist()
        )
        selected_filter_warehouse = st.selectbox(
            "🏬 Select Warehouse",
            warehouse_options
        )

    with filter3:
        status_options = ["All Status"] + sorted(
            inventory["Status"].dropna().unique().tolist()
        )
        selected_filter_status = st.selectbox(
            "⚠️ Stock Status",
            status_options
        )

    # Apply selected filters outside the column blocks
    filtered_inventory = inventory.copy()

    if selected_filter_product != "All Products":
        filtered_inventory = filtered_inventory[
            filtered_inventory["Product"] == selected_filter_product
        ]

    if selected_filter_warehouse != "All Warehouses":
        filtered_inventory = filtered_inventory[
            filtered_inventory["Warehouse"] == selected_filter_warehouse
        ]

    if selected_filter_status != "All Status":
        filtered_inventory = filtered_inventory[
            filtered_inventory["Status"] == selected_filter_status
        ]

    st.markdown("---")
    st.subheader("📋 Filtered Inventory Results")
    st.dataframe(
        filtered_inventory,
        use_container_width=True,
        hide_index=True
    )
    st.caption(f"Showing {len(filtered_inventory)} inventory records.")

    # Warehouse chart - only draw when filtered data exists
    st.markdown("---")
    st.header("📦 Warehouse Inventory Analytics")

    if not filtered_inventory.empty:
        warehouse_stock = (
            filtered_inventory.groupby("Warehouse")["Stock"]
            .sum()
            .reset_index()
        )

        warehouse_chart = px.bar(
            warehouse_stock,
            x="Warehouse",
            y="Stock",
            color="Stock",
            title="📦 Stock Distribution Across Warehouses",
            template="plotly_dark",
            color_continuous_scale="Purples",
            text_auto=True
        )
        warehouse_chart.update_layout(
            paper_bgcolor="#101326",
            plot_bgcolor="#101326",
            font_color="white",
            xaxis_title="Warehouse",
            yaxis_title="Current Stock"
        )
        st.plotly_chart(warehouse_chart, use_container_width=True)
    else:
        st.info("No warehouse data available for the selected filters.")

    # Inventory status chart and reorder table
    st.markdown("---")
    st.header("📊 Inventory Health Monitoring")

    stock_status = (
        filtered_inventory["Status"]
        .value_counts()
        .rename_axis("Stock Status")
        .reset_index(name="Count")
    )

    inventory_col1, inventory_col2 = st.columns(2)

    with inventory_col1:
        if not stock_status.empty:
            status_chart = px.pie(
                stock_status,
                names="Stock Status",
                values="Count",
                title="📊 Inventory Availability Status",
                hole=0.55,
                template="plotly_dark",
                color="Stock Status",
                color_discrete_map={
                    "Available": "#22c55e",
                    "Reorder Required": "#ef4444"
                }
            )
            status_chart.update_layout(
                paper_bgcolor="#101326",
                font_color="white"
            )
            st.plotly_chart(status_chart, use_container_width=True)
        else:
            st.info("No inventory records match the selected filters.")

    with inventory_col2:
        st.subheader("⚠️ Products Requiring Reorder")
        reorder_products = filtered_inventory[
            filtered_inventory["Status"] == "Reorder Required"
        ]

        if not reorder_products.empty:
            st.dataframe(
                reorder_products,
                use_container_width=True,
                hide_index=True
            )
        else:
            st.success("No products require reorder in this filtered view.")

        st.caption(
            f"{len(reorder_products)} records require restocking "
            "in the selected inventory view."
        )

# ==========================================
# FOOTER
# ==========================================
st.markdown("---")
st.caption(
    "BundlePro | Product Bundle Propensity Modeler | "
    "Instacart and Online Retail II analyses are kept separate. "
    "Inventory figures are simulated for demonstration."
)
