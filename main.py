
import pandas as pd
import numpy as np

print("PRODUCT BUNDLE PROPENSITY MODELER")
print("---------------------------------")

# Load datasets
orders = pd.read_csv("dataset/instacart/orders.csv")
products = pd.read_csv("dataset/instacart/products.csv")
order_products = pd.read_csv(
    "dataset/instacart/order_products__prior.csv"
)
retail = pd.read_excel(
    "dataset/online_retail/online_retail_II.xlsx"
)

# STEP 1: CLEAN ORDERS
orders = orders.drop_duplicates()
print("\nOrders cleaning completed!")

# STEP 2: CLEAN PRODUCTS
products = products.drop_duplicates(subset=["product_id"])
products = products.dropna(subset=["product_name"])
print("Products cleaning completed!")

# STEP 3: CLEAN ORDER PRODUCTS
order_products = order_products.drop_duplicates(
    subset=["order_id", "product_id"]
)
print("Order Products cleaning completed!")

# STEP 4: CLEAN ONLINE RETAIL
print("\n========== CLEANING ONLINE RETAIL ==========")

print("\nMissing values before cleaning:")
print(retail.isnull().sum())

# Remove rows without product descriptions
retail = retail.dropna(subset=["Description"])

# Remove cancelled invoices
retail = retail[
    ~retail["Invoice"].astype(str).str.startswith("C")
]

# Keep only positive quantities and prices
retail = retail[
    (retail["Quantity"] > 0) &
    (retail["Price"] > 0)
]

# Remove exact duplicate records
retail = retail.drop_duplicates()

# Calculate revenue
retail["Revenue"] = retail["Quantity"] * retail["Price"]

print("\nMissing values after cleaning:")
print(retail.isnull().sum())

print("\nOnline Retail dataset shape:", retail.shape)

print("\nTotal Revenue:",
      round(retail["Revenue"].sum(), 2))

print("\nOnline Retail cleaning completed!")

# STEP 5: SAVE CLEANED DATASETS

print("\n========== SAVING CLEANED DATASETS ==========")

import os

os.makedirs("dataset/cleaned", exist_ok=True)

orders.to_csv("dataset/cleaned/orders_cleaned.csv", index=False)
products.to_csv("dataset/cleaned/products_cleaned.csv", index=False)
order_products.to_csv(
    "dataset/cleaned/order_products_cleaned.csv",
    index=False
)
retail.to_csv("dataset/cleaned/online_retail_cleaned.csv", index=False)

print("\nAll cleaned datasets saved successfully!")


# STEP 6: EXPLORATORY DATA ANALYSIS

print("\n========== EXPLORATORY DATA ANALYSIS ==========")

# Load cleaned datasets
orders = pd.read_csv("dataset/cleaned/orders_cleaned.csv")

# 1. Orders by day of week
print("\nOrders by Day of Week:")
print(orders["order_dow"].value_counts().sort_index())

# 2. Orders by hour
print("\nOrders by Hour:")
print(orders["order_hour_of_day"].value_counts().sort_index())

# 3. Total number of users
print("\nTotal Unique Users:", orders["user_id"].nunique())

# 4. Total number of orders
print("Total Orders:", orders["order_id"].nunique())

# 5. Average orders per user
print(
    "Average Orders per User:",
    round(orders.groupby("user_id")["order_id"].count().mean(), 2)
)

print("\nOrders EDA completed!")

# STEP 7: PRODUCT POPULARITY ANALYSIS

print("\n========== PRODUCT POPULARITY ANALYSIS ==========")

# Load cleaned datasets
products = pd.read_csv("dataset/cleaned/products_cleaned.csv")

order_products = pd.read_csv(
    "dataset/cleaned/order_products_cleaned.csv"
)

# Count purchases for each product
product_counts = (
    order_products["product_id"]
    .value_counts()
    .reset_index()
)

product_counts.columns = ["product_id", "purchase_count"]

# Add product names
popular_products = product_counts.merge(
    products[["product_id", "product_name"]],
    on="product_id",
    how="left"
)

# Display top 10 products
top_products = popular_products.head(10)

print("\nTop 10 Most Purchased Products:")
print(top_products[["product_name", "purchase_count"]])

print("\nProduct popularity analysis completed!")

# STEP 8: PRODUCT PAIR ANALYSIS

print("\n========== PRODUCT PAIR ANALYSIS ==========")

# Load cleaned order-product data
order_products = pd.read_csv(
    "dataset/cleaned/order_products_cleaned.csv"
)

# Select a sample of 100,000 orders to reduce memory usage
sample_orders = order_products["order_id"].drop_duplicates().sample(
    n=100000,
    random_state=42
)

sample_data = order_products[
    order_products["order_id"].isin(sample_orders)
]

# Merge product names
sample_data = sample_data.merge(
    products[["product_id", "product_name"]],
    on="product_id",
    how="left"
)

# Group products by order
transactions = sample_data.groupby("order_id")["product_name"].apply(list)

print("\nTotal sampled orders:", len(transactions))

print("\nFirst 5 sample transactions:")
for transaction in transactions.head(5):
    print(transaction)

print("\nProduct pair analysis preparation completed!")

# STEP 9: RUN APRIORI ASSOCIATION RULE MODEL

print("\n========== APRIORI MODEL ==========")

from modules.apriori_model import generate_association_rules

# Generate association rules
rules = generate_association_rules(transactions)

if rules.empty:
    print("\nNo association rules found. Try adjusting thresholds.")
else:
    print("\nTop 10 Product Association Rules:")

    for _, row in rules.head(10).iterrows():
        print("\nProducts:", list(row["antecedents"]))
        print("Recommended with:", list(row["consequents"]))
        print("Support:", round(row["support"], 4))
        print("Confidence:", round(row["confidence"], 4))
        print("Lift:", round(row["lift"], 4))

print("\nApriori model execution completed!")

# STEP 10: SAVE APRIORI RESULTS

print("\n========== SAVING APRIORI RESULTS ==========")

if not rules.empty:

    saved_rules = rules.copy()

    saved_rules["antecedents"] = saved_rules["antecedents"].apply(
        lambda x: ", ".join(list(x))
    )

    saved_rules["consequents"] = saved_rules["consequents"].apply(
        lambda x: ", ".join(list(x))
    )

    saved_rules.to_csv(
        "dataset/cleaned/association_rules.csv",
        index=False
    )

    print("\nAssociation rules saved successfully!")

else:
    print("\nNo association rules available to save.")
from modules.revenue_analysis import analyze_revenue

print("\n========== REVENUE ANALYSIS ==========")

total_revenue, top_revenue_products = analyze_revenue(
    "dataset/cleaned/online_retail_cleaned.csv"
)

print(f"\nTotal Revenue: £{total_revenue:,.2f}")

print("\nTop 10 Revenue-Generating Products:")
print(top_revenue_products)
from modules.seasonal_analysis import analyze_seasonal_demand

print("\n========== SEASONAL DEMAND ANALYSIS ==========")

monthly_demand = analyze_seasonal_demand(
    "dataset/cleaned/online_retail_cleaned.csv"
)

print("\nMonthly Product Demand:")
print(monthly_demand)
from modules.inventory_analysis import generate_inventory

print("\n========== INVENTORY ANALYSIS ==========")

inventory = generate_inventory(
    "dataset/cleaned/products_cleaned.csv"
)

print("\nInventory Distribution:")
print(inventory.head(20))

print("\nStock Status Summary:")
print(inventory["Stock_Status"].value_counts())

inventory.to_csv(
    "dataset/cleaned/inventory_data.csv",
    index=False
)

print("\nInventory data saved successfully!")