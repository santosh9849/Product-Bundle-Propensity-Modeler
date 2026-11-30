import pandas as pd


def analyze_seasonal_demand(file_path):

    retail = pd.read_csv(file_path)

    # Convert invoice date into datetime format
    retail["InvoiceDate"] = pd.to_datetime(
        retail["InvoiceDate"]
    )

    # Extract month
    retail["Month"] = retail["InvoiceDate"].dt.month_name()

    # Analyze monthly demand
    monthly_demand = (
        retail.groupby("Month")
        .agg(
            Total_Quantity=("Quantity", "sum"),
            Total_Revenue=("Revenue", "sum")
        )
        .reset_index()
    )

    return monthly_demand