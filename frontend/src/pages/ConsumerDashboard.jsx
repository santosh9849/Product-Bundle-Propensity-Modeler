import React, { useEffect, useMemo, useState } from 'react';
import { Sparkles, ShoppingBag, RefreshCw, Search, Tag } from 'lucide-react';
import consumerService from '../services/consumerService';
import { useAuth } from '../hooks/useAuth';

export default function ConsumerDashboard() {
  const { user } = useAuth();
  const [recsData, setRecsData] = useState(null);
  const [bundlesData, setBundlesData] = useState(null);
  const [offersData, setOffersData] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [activeProductDetail, setActiveProductDetail] = useState(null);
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [customProduct, setCustomProduct] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const loadConsumerView = async () => {
    setLoading(true);
    setError('');
    try {
      const [recRes, bunRes, offRes] = await Promise.all([
        consumerService.getRecommendations({ limit: 30 }),
        consumerService.getBundles({ minLift: 1.0, limit: 15 }),
        consumerService.getOffers({ limit: 15 }),
      ]);
      setRecsData(recRes);
      setBundlesData(bunRes);
      setOffersData(offRes);
    } catch (err) {
      setError(
        err?.response?.data?.detail ||
          err?.message ||
          'Failed to load consumer recommendations.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConsumerView();
  }, []);

  const recommendations = recsData?.recommendations || [];
  const bundles = bundlesData?.bundles || recsData?.personalized_bundles || [];
  const purchaseHistory = recsData?.purchase_history || [];
  const totalSpent =
    typeof recsData?.total_spent === 'number'
      ? recsData.total_spent
      : Number(
          purchaseHistory
            .reduce(
              (acc, h) => acc + (typeof h?.total_cost === 'number' ? h.total_cost : 0),
              0
            )
            .toFixed(2)
        );
  const catalogProducts = recsData?.products || [];
  const catalogPriceMap = useMemo(() => {
    const map = {};
    catalogProducts.forEach((c) => {
      if (c?.product_name && typeof c?.price === 'number') {
        map[String(c.product_name).toLowerCase()] = c.price;
      }
    });
    return map;
  }, [catalogProducts]);
  const selectedTotalCost = useMemo(() => {
    return Number(
      selectedProducts
        .reduce(
          (sum, name) => sum + (catalogPriceMap[String(name).toLowerCase()] || 0),
          0
        )
        .toFixed(2)
    );
  }, [selectedProducts, catalogPriceMap]);
  const discountedProducts = offersData?.discounted_products || [];
  const hasDiscounts = Boolean(offersData?.discounts_available_in_dataset);

  const categories = useMemo(() => {
    const set = new Set(['All']);
    [...recommendations, ...catalogProducts].forEach((item) => {
      if (item?.category) set.add(String(item.category));
    });
    return Array.from(set);
  }, [recommendations, catalogProducts]);

  const filteredRecommendations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recommendations.filter((item) => {
      const matchesCat =
        selectedCategory === 'All' || String(item?.category || 'General') === selectedCategory;
      const matchesQuery =
        !q ||
        String(item?.product_name || '').toLowerCase().includes(q) ||
        String(item?.explanation || '').toLowerCase().includes(q) ||
        String(item?.category || '').toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [recommendations, searchQuery, selectedCategory]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalogProducts.filter((item) => {
      const matchesCat =
        selectedCategory === 'All' || String(item?.category || 'General') === selectedCategory;
      const matchesQuery =
        !q ||
        String(item?.product_name || '').toLowerCase().includes(q) ||
        String(item?.category || '').toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [catalogProducts, searchQuery, selectedCategory]);

  const relatedBundlesForDetail = useMemo(() => {
    if (!activeProductDetail?.product_name) return [];
    const target = activeProductDetail.product_name.toLowerCase();
    return bundles.filter((b) =>
      (b.products || []).some((p) => String(p).toLowerCase() === target)
    );
  }, [activeProductDetail, bundles]);

  const toggleProduct = (name) => {
    setSelectedProducts((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const handleAddCustomProduct = () => {
    const trimmed = customProduct.trim();
    if (!trimmed) return;
    if (!selectedProducts.includes(trimmed)) {
      setSelectedProducts((prev) => [...prev, trimmed]);
    }
    setCustomProduct('');
  };

  const handleRecordPurchase = async (e) => {
    e.preventDefault();
    if (selectedProducts.length === 0) {
      setError('Select or enter at least one product before recording a purchase.');
      return;
    }
    setSubmitting(true);
    setError('');
    setStatusMsg('');
    try {
      await consumerService.recordPurchase(selectedProducts);
      setSelectedProducts([]);
      setStatusMsg('Purchase recorded. Your personalized recommendations have been updated.');
      await loadConsumerView();
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || 'Could not record purchase.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-sm text-slate-600">
        Loading your personalized recommendations...
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-6xl bp-page-shell p-6">
      <header className="bp-hero-banner flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="bp-badge-accent">
            <Sparkles className="h-3.5 w-3.5" /> Personalized Shopper View
          </span>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
            Consumer Recommendations
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Welcome, {user?.full_name || user?.email || 'Shopper'}. Explore items and bundles
            tailored to your activity.
          </p>
        </div>
        <button
          type="button"
          onClick={loadConsumerView}
          className="bp-btn-primary"
        >
          <RefreshCw className="h-4 w-4" /> Refresh Recommendations
        </button>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-800">
          {statusMsg}
        </div>
      )}

      <div className="bp-panel flex flex-wrap items-center gap-3">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search products, categories, or bundle reasons..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 py-1.5 pr-3 pl-9 text-sm text-slate-800 transition focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              Category: {cat}
            </option>
          ))}
        </select>
        {(searchQuery || selectedCategory !== 'All') && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('All');
            }}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Clear Filters
          </button>
        )}
      </div>

      {activeProductDetail && (
        <div className="bp-panel border-indigo-200 bg-indigo-50/50 space-y-2.5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                Product Details
              </div>
              <h2 className="text-lg font-bold text-slate-900">
                {activeProductDetail.product_name}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveProductDetail(null)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Close
            </button>
          </div>
          <p className="text-sm text-slate-700">
            {activeProductDetail.explanation ||
              'Dataset item available in your active retail catalog.'}
          </p>
          <div className="flex flex-wrap gap-2.5 text-xs font-medium text-slate-800">
            {activeProductDetail.category && (
              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                Category: {activeProductDetail.category}
              </span>
            )}
            {typeof activeProductDetail.price === 'number' && (
              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                Price: {activeProductDetail.price.toFixed(2)}
              </span>
            )}
            {typeof activeProductDetail.lift === 'number' && (
              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                Lift: {activeProductDetail.lift}
              </span>
            )}
          </div>
          {relatedBundlesForDetail.length > 0 && (
            <div className="pt-1 text-xs text-slate-700">
              <span className="font-semibold">Frequently Bought With: </span>
              {relatedBundlesForDetail
                .map((b) => (b.products || []).join(' + '))
                .join(' | ')}
            </div>
          )}
        </div>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Recommended For You</h2>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            {recsData?.has_purchase_history
              ? 'Personalized from purchase history'
              : 'Popular catalog highlights'}
          </span>
        </div>
        {filteredRecommendations.length === 0 ? (
          <p className="text-sm text-slate-500">
            No matching recommendations for the current filter.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {filteredRecommendations.map((item, idx) => (
              <div
                key={`${item.product_name}-${idx}`}
                className="bp-panel flex flex-col justify-between space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-slate-900">{item.product_name}</div>
                    <button
                      type="button"
                      onClick={() => setActiveProductDetail(item)}
                      className="shrink-0 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                    >
                      Details
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600">{item.explanation}</p>
                </div>
                <div className="flex flex-wrap gap-2 pt-1 text-xs font-medium">
                  {item.category && (
                    <span className="rounded-md bg-indigo-50 px-2.5 py-0.5 text-indigo-700">
                      {item.category}
                    </span>
                  )}
                  {typeof item.price === 'number' && (
                    <span className="rounded-md bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-800">
                      Price: {item.price.toFixed(2)}
                    </span>
                  )}
                  {item.has_real_discount && item.discount_percent != null && (
                    <span className="rounded-md bg-amber-100 px-2.5 py-0.5 text-amber-800">
                      {item.discount_percent}% off
                    </span>
                  )}
                  {typeof item.lift === 'number' && (
                    <span className="rounded-md bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
                      Lift: {item.lift}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-5 w-5 text-indigo-600" />
          <h2 className="text-lg font-bold text-slate-900">
            Frequently Bought Together Bundles
          </h2>
        </div>
        {bundles.length === 0 ? (
          <p className="text-sm text-slate-500">
            No product bundles available for the active dataset.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {bundles.map((bundle, idx) => (
              <div key={bundle.bundle_id || idx} className="bp-panel space-y-2">
                <div className="font-semibold text-slate-900">
                  {(bundle.products || []).join(' + ')}
                </div>
                <p className="text-xs text-slate-600">{bundle.explanation}</p>
                <div className="flex flex-wrap gap-3 pt-1 text-xs font-medium text-slate-700">
                  {typeof bundle.bundle_price === 'number' && (
                    <span className="rounded-md bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
                      Bundle Total: {bundle.bundle_price.toFixed(2)}
                    </span>
                  )}
                  {bundle.has_real_discount && bundle.discount_percent != null && (
                    <span className="rounded-md bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-800">
                      Discount: {bundle.discount_percent}%
                    </span>
                  )}
                  {typeof bundle.lift === 'number' && (
                    <span className="rounded-md bg-indigo-50 px-2.5 py-0.5 text-indigo-700">
                      Lift: {bundle.lift}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Tag className="h-5 w-5 text-amber-600" />
          <h2 className="text-lg font-bold text-slate-900">Active Offers &amp; Discounts</h2>
        </div>
        {!hasDiscounts ? (
          <div className="bp-panel p-4 text-sm text-slate-500">
            No dataset-backed promotional discounts are currently listed in this dataset.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {discountedProducts.map((prod, idx) => (
              <div key={`${prod.product_name}-${idx}`} className="bp-panel space-y-1">
                <div className="font-semibold text-slate-900">{prod.product_name}</div>
                <div className="text-xs font-semibold text-amber-700">
                  Discount: {prod.discount_percent}%
                </div>
                {typeof prod.price === 'number' && (
                  <div className="text-xs text-slate-600">Price: {prod.price.toFixed(2)}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form onSubmit={handleRecordPurchase} className="bp-panel space-y-3.5">
          <h2 className="text-lg font-bold text-slate-900">Record a Purchase</h2>
          <p className="text-xs text-slate-600">
            Pick items from the catalog or add a product name to update your personal history.
          </p>

          <div className="flex gap-2">
            <input
              type="text"
              value={customProduct}
              onChange={(e) => setCustomProduct(e.target.value)}
              placeholder="Enter product name"
              className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddCustomProduct}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Add Item
            </button>
          </div>

          {selectedProducts.length > 0 && (
            <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50 p-3">
              <div className="flex flex-wrap gap-2">
                {selectedProducts.map((p) => {
                  const pPrice = catalogPriceMap[String(p).toLowerCase()];
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => toggleProduct(p)}
                      className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-200"
                    >
                      {p}
                      {typeof pPrice === 'number' ? ` (${pPrice.toFixed(2)})` : ''} &times;
                    </button>
                  );
                })}
              </div>
              <div className="text-xs font-bold text-emerald-700">
                Estimated Purchase Total: {selectedTotalCost.toFixed(2)}
              </div>
            </div>
          )}

          {filteredCatalog.length > 0 && (
            <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
              <div className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Catalog Items
              </div>
              {filteredCatalog.slice(0, 20).map((c) => {
                const active = selectedProducts.includes(c.product_name);
                return (
                  <button
                    key={c.product_name}
                    type="button"
                    onClick={() => toggleProduct(c.product_name)}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      active
                        ? 'bg-indigo-600 font-semibold text-white'
                        : 'text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate pr-2">{c.product_name}</span>
                    {typeof c.price === 'number' && (
                      <span className={active ? 'text-indigo-100' : 'text-slate-500'}>
                        {c.price.toFixed(2)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Save Purchase'}
          </button>
        </form>

        <div className="bp-panel space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">Your Purchase History</h2>
            {purchaseHistory.length > 0 && (
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                Total Spent: {totalSpent.toFixed(2)}
              </span>
            )}
          </div>
          {purchaseHistory.length === 0 ? (
            <p className="text-sm text-slate-500">No recorded purchases yet.</p>
          ) : (
            <ul className="space-y-3 text-sm">
              {purchaseHistory.map((entry, idx) => (
                <li
                  key={entry.purchase_id || idx}
                  className="space-y-1 rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="font-semibold text-slate-900">
                      {(entry.products || []).join(', ')}
                    </div>
                    {typeof entry.total_cost === 'number' && (
                      <span className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-bold text-slate-900">
                        Total: {entry.total_cost.toFixed(2)}
                      </span>
                    )}
                  </div>
                  {Array.isArray(entry.items) && entry.items.length > 0 && (
                    <div className="text-xs text-slate-600">
                      {entry.items
                        .map((it) =>
                          typeof it.price === 'number'
                            ? `${it.product_name} (${it.price.toFixed(2)})`
                            : it.product_name
                        )
                        .join(' + ')}
                    </div>
                  )}
                  {entry.purchased_at && (
                    <div className="text-xs text-slate-400">
                      {new Date(entry.purchased_at).toLocaleString()}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}
