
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
