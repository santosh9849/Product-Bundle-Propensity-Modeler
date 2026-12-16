import React, { useEffect, useState } from 'react';
import { DollarSign, ShoppingCart, Award, TrendingUp, PackageCheck } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import analyticsService from '../../services/analyticsService';
import StatCard from '../../components/StatCard';
import DataTable from '../../components/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatCurrency } from '../../utils/formatters';

export default function RevenueAnalytics() {
  const [data, setData] = useState(null);
  const [profitData, setProfitData] = useState(null);
  const [productProfits, setProductProfits] = useState([]);
  const [bundleProfits, setBundleProfits] = useState([]);
  const [costProductName, setCostProductName] = useState('');
  const [costUnitValue, setCostUnitValue] = useState('');
  const [costStatus, setCostStatus] = useState('');
  const [savingCost, setSavingCost] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOwnerProfitSections = async () => {
    try {
      const [profRes, prodRes, bunRes] = await Promise.all([
        analyticsService.getOwnerProfitSummary(),
        analyticsService.getOwnerProductProfitability(),
        analyticsService.getOwnerBundleProfitability(),
      ]);
      setProfitData(profRes);
      setProductProfits(
        Array.isArray(prodRes?.products)
          ? prodRes.products
          : Array.isArray(prodRes)
            ? prodRes
            : []
      );
      setBundleProfits(
        Array.isArray(bunRes?.bundles)
          ? bunRes.bundles
          : Array.isArray(bunRes)
            ? bunRes
            : []
      );
    } catch {
      // Optional owner profit endpoints; keep revenue analytics active if unavailable
    }
  };

  useEffect(() => {
    const load = async () => {
      try {
        const res = await analyticsService.getRevenueAnalytics();
        setData(res);
        await loadOwnerProfitSections();
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load revenue analytics.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleSaveUnitCost = async (e) => {
    e.preventDefault();
    const trimmed = costProductName.trim();
    const numericCost = Number(costUnitValue);
    if (!trimmed || Number.isNaN(numericCost) || numericCost < 0) {
      setCostStatus('Enter a valid product name and non-negative unit cost.');
      return;
    }
    setSavingCost(true);
    setCostStatus('');
    try {
      await analyticsService.saveOwnerCosts([{ product_name: trimmed, unit_cost: numericCost }]);
      setCostProductName('');
      setCostUnitValue('');
      setCostStatus('Saved unit cost and refreshed profit calculations.');
      await loadOwnerProfitSections();
    } catch (err) {
      setCostStatus(err?.response?.data?.detail || 'Could not save unit cost.');
    } finally {
      setSavingCost(false);
    }
  };

  if (loading) return <LoadingSpinner message="Computing revenue analytics..." />;

  const currency = data?.currency || profitData?.currency || 'USD';
  const monthly = data?.monthly_revenue || [];
  const topProducts = data?.top_revenue_products || [];
  const monthlyProfit = profitData?.monthly_profit || [];
  const seasonalProfit = profitData?.seasonal_profit || [];

  const sortedByProfitDesc = [...productProfits].sort(
    (a, b) => (b?.profit ?? 0) - (a?.profit ?? 0)
  );
  const sortedByProfitAsc = [...productProfits].sort(
    (a, b) => (a?.profit ?? 0) - (b?.profit ?? 0)
  );
  const top10Profitable =
    Array.isArray(profitData?.top_10_profitable_products) &&
    profitData.top_10_profitable_products.length > 0
      ? [...profitData.top_10_profitable_products].sort(
          (a, b) => (b?.profit ?? 0) - (a?.profit ?? 0)
        )
      : sortedByProfitDesc.slice(0, 10);

  const positiveProfitItems = sortedByProfitDesc.filter((item) => (item?.profit ?? 0) > 0);
  const mostProfitable =
    positiveProfitItems.length > 0
      ? positiveProfitItems.slice(0, 5)
      : sortedByProfitDesc.slice(0, 5);

  const lossProfitItems = sortedByProfitAsc.filter((item) => (item?.profit ?? 0) < 0);
  const leastProfitable =
    lossProfitItems.length > 0
      ? lossProfitItems.slice(0, 5)
      : sortedByProfitAsc.slice(0, 5);

  const totalRevenue =
    typeof profitData?.total_revenue === 'number'
      ? profitData.total_revenue
      : data?.total_revenue || 0;

  const hasCostConfig =
    profitData?.profit_status === 'configured' ||
    (Array.isArray(profitData?.product_costs) && profitData.product_costs.length > 0) ||
    (typeof profitData?.total_cost === 'number' && profitData.total_cost > 0);

  const totalCost = hasCostConfig && typeof profitData?.total_cost === 'number' ? profitData.total_cost : null;
  const netProfit =
    hasCostConfig && typeof profitData?.net_profit === 'number'
      ? profitData.net_profit
      : hasCostConfig && totalCost !== null
        ? totalRevenue - totalCost
        : null;

  const marginPercent =
    hasCostConfig && typeof profitData?.profit_margin_percent === 'number'
      ? profitData.profit_margin_percent.toFixed(2)
      : hasCostConfig && netProfit !== null && totalRevenue > 0
        ? ((netProfit / totalRevenue) * 100).toFixed(2)
        : null;

  const revVsCostChartData = hasCostConfig
    ? [
        { name: 'Total Revenue', amount: totalRevenue },
        { name: 'Total Cost', amount: totalCost ?? 0 },
        { name: 'Net Profit', amount: netProfit ?? 0 },
      ]
    : [{ name: 'Total Revenue', amount: totalRevenue }];

  const columns = [
    { header: 'Product Description', accessor: 'product_name' },
    {
      header: 'Total Revenue',
      accessor: 'revenue',
      render: (row) => (
        <span className="font-semibold text-emerald-400">
          {formatCurrency(row.revenue, currency)}
        </span>
      ),
    },
  ];

  const profitColumns = [
    { header: 'Product', accessor: 'product_name' },
    {
      header: 'Revenue',
      accessor: 'revenue',
      render: (row) => formatCurrency(row.revenue || 0, currency),
    },
    {
      header: 'Cost',
      accessor: 'cost',
      render: (row) => formatCurrency(row.cost || 0, currency),
    },
    {
      header: 'Profit',
      accessor: 'profit',
      render: (row) => {
        const pVal = row.profit ?? 0;
        return (
          <span className={`font-semibold ${pVal >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {formatCurrency(pVal, currency)}
          </span>
        );
      },
    },
  ];

  return (
    <main className="bp-page-shell">
      <header className="bp-hero-banner">
        <span className="bp-badge-accent">
          <DollarSign className="h-3.5 w-3.5" /> Financial &amp; Margin Intelligence
        </span>
        <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-100">
          Revenue &amp; Profit Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Computed from recorded prices, order quantities, and verified unit costs ({currency})
        </p>
      </header>

      <ErrorMessage message={error} />

      <section aria-label="Primary revenue KPIs" className="owner-kpi-grid-3">
        <StatCard
          title="Total Retail Revenue"
          value={formatCurrency(data?.total_revenue || 0, currency)}
          icon={DollarSign}
          accent="emerald"
        />
        <StatCard
          title="Average Order Value"
          value={formatCurrency(data?.average_order_value || 0, currency)}
          icon={ShoppingCart}
          accent="indigo"
        />
        <StatCard
          title="Top Earning Product"
          value={topProducts[0]?.product_name || 'Not available'}
          subtitle={topProducts[0] ? formatCurrency(topProducts[0].revenue, currency) : 'No product revenue'}
          icon={Award}
          accent="amber"
        />
      </section>

      {true && (
        <section className="bp-panel space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-100">
                Owner Profit &amp; Cost Summary
              </h2>
              <p className="text-xs text-slate-400">
                {hasCostConfig
                  ? `Profit = Revenue - Cost | Margin: ${marginPercent ?? '0.00'}%`
                  : 'Profit and cost figures require unit cost entries before profit is calculated'}
              </p>
            </div>
            {profitData?.missing_cost_notice && (
              <span className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
                {profitData?.missing_cost_notice}
              </span>
            )}
          </div>

          <div className="owner-kpi-grid-3">
            <StatCard
              title="Total Cost"
              value={
                hasCostConfig && totalCost !== null
                  ? formatCurrency(totalCost, currency)
                  : 'Cost data required'
              }
              subtitle={hasCostConfig ? 'Recorded unit cost basis' : 'Save unit costs below'}
              icon={PackageCheck}
              accent="amber"
            />
            <StatCard
              title="Net Profit"
              value={
                hasCostConfig && netProfit !== null
                  ? formatCurrency(netProfit, currency)
                  : 'Cost data required'
              }
              subtitle={
                hasCostConfig ? 'Revenue minus unit cost' : 'Requires verified cost data'
              }
              icon={TrendingUp}
              accent="emerald"
            />
            <StatCard
              title="Profit Margin"
              value={hasCostConfig && marginPercent !== null ? `${marginPercent}%` : 'Cost data required'}
              subtitle={
                hasCostConfig
                  ? '((Revenue - Cost) / Revenue) * 100'
                  : 'Requires cost & revenue data'
              }
              icon={DollarSign}
              accent="indigo"
            />
          </div>

          <form
            onSubmit={handleSaveUnitCost}
            className="flex flex-wrap items-end gap-3 border-t border-fuchsia-500/15 pt-4"
          >
            <div className="min-w-48 flex-1">
              <label className="auth-label">Product Name</label>
              <input
                type="text"
                value={costProductName}
                onChange={(e) => setCostProductName(e.target.value)}
                placeholder="e.g., WHITE HANGING HEART T-LIGHT HOLDER"
                className="auth-input"
              />
            </div>
            <div className="w-36">
              <label className="auth-label">Unit Cost ({currency})</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={costUnitValue}
                onChange={(e) => setCostUnitValue(e.target.value)}
                placeholder="0.00"
                className="auth-input"
              />
            </div>
            <button
              type="submit"
              disabled={savingCost}
              className="bp-btn-primary disabled:opacity-50"
            >
              {savingCost ? 'Saving...' : 'Save Unit Cost'}
            </button>
            {costStatus && <p className="w-full text-xs font-medium text-slate-300">{costStatus}</p>}
          </form>

          <div className="owner-analytics-grid">
            <div className="rounded-xl border border-fuchsia-500/20 bg-[#160b29]/80 p-4">
              <h3 className="mb-3 text-sm font-bold text-slate-100">
                Revenue vs. Cost Overview
              </h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revVsCostChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(168, 85, 247, 0.16)" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                    <Bar dataKey="amount" name="Amount" fill="#a855f7" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-fuchsia-500/20 bg-[#160b29]/80 p-4">
              <h3 className="mb-3 text-sm font-bold text-slate-100">Monthly Profit Trend</h3>
              {monthlyProfit.length === 0 ? (
                <p className="py-16 text-center text-xs text-slate-400">
                  No monthly profit breakdown available yet.
                </p>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyProfit}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(168, 85, 247, 0.16)" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                      <Bar dataKey="profit" name="Monthly Profit" fill="#059669" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="owner-analytics-grid">
            <div className="rounded-xl border border-fuchsia-500/20 bg-[#160b29]/80 p-4">
              <h3 className="mb-3 text-sm font-bold text-slate-100">
                Top 10 Profitable Products
              </h3>
              {top10Profitable.length === 0 ? (
                <p className="py-12 text-center text-xs text-slate-400">
                  No product profitability rows available.
                </p>
              ) : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={top10Profitable}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(168, 85, 247, 0.16)" />
                      <XAxis
                        dataKey="product_name"
                        tick={{ fontSize: 10 }}
                        interval={0}
                        angle={-15}
                        textAnchor="end"
                        height={50}
                      />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                      <Bar dataKey="profit" name="Profit" fill="#059669" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-fuchsia-500/20 bg-[#160b29]/80 p-4">
              <h3 className="mb-3 text-sm font-bold text-slate-100">Product Margin (%)</h3>
              {top10Profitable.length === 0 ? (
                <p className="py-12 text-center text-xs text-slate-400">
                  No margin rows available.
                </p>
              ) : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={top10Profitable}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(168, 85, 247, 0.16)" />
                      <XAxis
                        dataKey="product_name"
                        tick={{ fontSize: 10 }}
                        interval={0}
                        angle={-15}
                        textAnchor="end"
                        height={50}
                      />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val) => `${val}%`} />
                      <Bar
                        dataKey="margin_percent"
                        name="Margin %"
                        fill="#8b5cf6"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="owner-analytics-grid">
            <div className="rounded-xl border border-fuchsia-500/20 p-4">
              <h3 className="mb-2 text-sm font-bold text-slate-100">
                Most &amp; Least Profitable Products
              </h3>
              <div className="space-y-2 text-xs">
                <div>
                  <span className="font-semibold text-emerald-400">Most Profitable: </span>
                  {mostProfitable
                    .slice(0, 3)
                    .map(
                      (p) =>
                        `${p.product_name} (${formatCurrency(p.profit || 0, currency)})`
                    )
                    .join(', ') || 'Not available'}
                </div>
                <div>
                  <span className="font-semibold text-slate-200">Least Profitable: </span>
                  {leastProfitable
                    .slice(0, 3)
                    .map(
                      (p) =>
                        `${p.product_name} (${formatCurrency(p.profit || 0, currency)})`
                    )
                    .join(', ') || 'Not available'}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-fuchsia-500/20 p-4">
              <h3 className="mb-2 text-sm font-bold text-slate-100">
                Seasonal Profit Breakdown
              </h3>
              {seasonalProfit.length === 0 ? (
                <p className="text-xs text-slate-400">No seasonal profit data available.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {seasonalProfit.map((s, idx) => (
                    <div
                      key={s.season || s.label || idx}
                      className="rounded-lg bg-[#1d0f36]/80 px-2.5 py-1.5"
                    >
                      <div className="font-semibold text-slate-100">{s.season || s.label}</div>
                      <div className="text-slate-300">
                        Profit: {formatCurrency(s.profit || 0, currency)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {productProfits.length > 0 && (
            <div className="pt-2">
              <h3 className="mb-2 text-sm font-bold text-slate-100">Product Profitability</h3>
              <DataTable
                columns={profitColumns}
                data={productProfits}
                searchPlaceholder="Filter profitable products..."
                emptyMessage="No product cost data available."
              />
            </div>
          )}

          {bundleProfits.length > 0 && (
            <div className="pt-2">
              <h3 className="mb-2 text-sm font-bold text-slate-100">
                Bundle Profitability Comparison
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {bundleProfits.slice(0, 8).map((b, idx) => (
                  <div
                    key={b.bundle_id || idx}
                    className="rounded-xl border border-fuchsia-500/20 bg-[#160b29]/80 p-3.5 text-sm"
                  >
                    <div className="font-semibold text-slate-100">
                      {(b.products || []).join(' + ')}
                    </div>
                    <div className="mt-1 text-xs text-slate-300">
                      Revenue: {formatCurrency(b.revenue || 0, currency)} | Cost:{' '}
                      {formatCurrency(b.cost || 0, currency)} | Profit:{' '}
                      {formatCurrency(b.profit || 0, currency)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <section className="bp-panel">
        <h2 className="mb-4 text-base font-bold text-slate-100">Monthly Revenue Trajectory</h2>
        {monthly.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">
            No monthly revenue data available. Upload a retail dataset with invoice dates and prices.
          </p>
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(168, 85, 247, 0.16)" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                <Area
                  type="monotone"
                  dataKey="total_revenue"
                  name="Revenue"
                  stroke="#c084fc"
                  fill="rgba(168, 85, 247, 0.25)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-100">Top Revenue-Generating Products</h2>
        <DataTable
          columns={columns}
          data={topProducts}
          searchPlaceholder="Filter top products..."
          emptyMessage="No product revenue records available."
        />
      </section>
    </main>
  );
}
