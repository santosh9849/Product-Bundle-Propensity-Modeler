
import pandas as pd
from mlxtend.frequent_patterns import apriori, association_rules
from mlxtend.preprocessing import TransactionEncoder


def generate_association_rules(transactions):

    # Convert transactions into sparse binary format
    encoder = TransactionEncoder()

    encoded_array = encoder.fit(transactions).transform(
        transactions,
        sparse=True
    )

    basket = pd.DataFrame.sparse.from_spmatrix(
        encoded_array,
        columns=encoder.columns_
    )

    # Find frequent itemsets
    frequent_items = apriori(
        basket,
        min_support=0.01,
        use_colnames=True,
        low_memory=True
    )

    if frequent_items.empty:
        return pd.DataFrame()

    # Generate association rules
    rules = association_rules(
        frequent_items,
        metric="confidence",
        min_threshold=0.2
    )

    if rules.empty:
        return rules

    # Sort by lift
    rules = rules.sort_values(
        by="lift",
        ascending=False
    )

    return rules
