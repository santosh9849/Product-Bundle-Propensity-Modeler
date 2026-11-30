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
      setProductProfits(Array.isArray(prodRes?.products) ? prodRes.products : Array.isArray(prodRes) ? prodRes : []);
      setBundleProfits(Array.isArray(bunRes?.bundles) ? bunRes.bundles : Array.isArray(bunRes) ? bunRes : []);
    } catch {
      // Optional owner profit endpoints; keep revenue analytics active if unavailable or restricted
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
  const sortedByProfitDesc = [...productProfits].sort((a, b) => (b?.profit ?? 0) - (a?.profit ?? 0));
  const sortedByProfitAsc = [...productProfits].sort((a, b) => (a?.profit ?? 0) - (b?.profit ?? 0));
  const top10Profitable =
    Array.isArray(profitData?.top_10_profitable_products) && profitData.top_10_profitable_products.length > 0
      ? [...profitData.top_10_profitable_products].sort((a, b) => (b?.profit ?? 0) - (a?.profit ?? 0))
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
      : (data?.total_revenue || 0);
  const totalCost = typeof profitData?.total_cost === 'number' ? profitData.total_cost : 0;
  const hasCostConfig =
    profitData?.profit_status === 'configured' ||
    (Array.isArray(profitData?.product_costs) && profitData.product_costs.length > 0) ||
    totalCost > 0;
  const netProfit =
    hasCostConfig && typeof profitData?.net_profit === 'number'
      ? profitData.net_profit
      : 0;
  const marginPercent =
    hasCostConfig && typeof profitData?.profit_margin_percent === 'number'
      ? profitData.profit_margin_percent.toFixed(2)
      : (hasCostConfig && totalRevenue > 0
          ? ((netProfit / totalRevenue) * 100).toFixed(2)
          : '0.00');

  const revVsCostChartData = [
    { name: 'Total Revenue', amount: totalRevenue },
    { name: 'Total Cost', amount: totalCost },
    { name: 'Net Profit', amount: netProfit },
  ];

  const columns = [
    { header: 'Product Description', accessor: 'product_name' },
    {
      header: 'Total Revenue',
      accessor: 'revenue',
      render: (row) => <span className="font-semibold text-emerald-700">{formatCurrency(row.revenue, currency)}</span>,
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
          <span className={`font-semibold ${pVal >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            {formatCurrency(pVal, currency)}
          </span>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Revenue &amp; Profit Analytics</h1>
        <p className="text-sm text-slate-500">Calculated dynamically from uploaded retail prices, quantities, and unit costs ({currency})</p>
      </div>
      <ErrorMessage message={error} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard title="Total Retail Revenue" value={formatCurrency(data?.total_revenue || 0, currency)} icon={DollarSign} accent="emerald" />
        <StatCard title="Average Order Value" value={formatCurrency(data?.average_order_value || 0, currency)} icon={ShoppingCart} accent="indigo" />
        <StatCard title="Top Earning Product" value={topProducts[0]?.product_name || 'N/A'} subtitle={topProducts[0] ? formatCurrency(topProducts[0].revenue, currency) : ''} icon={Award} accent="amber" />
      </div>

      {profitData && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">Owner Profit &amp; Cost Summary</h2>
              <p className="text-xs text-slate-500">
                Profit = Revenue - Cost | Margin: {marginPercent}% ({profitData.profit_label || 'Net Profit'})
              </p>
            </div>
            {profitData.missing_cost_notice && (
              <span className="rounded bg-amber-50 px-3 py-1 text-xs text-amber-800 border border-amber-200">
                {profitData.missing_cost_notice}
              </span>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard title="Total Cost" value={formatCurrency(totalCost, currency)} icon={PackageCheck} accent="amber" />
            <StatCard title="Net Profit" value={formatCurrency(netProfit, currency)} subtitle={hasCostConfig ? 'Revenue minus unit cost' : 'Enter unit costs to compute'} icon={TrendingUp} accent="emerald" />
            <StatCard title="Profit Margin" value={`${marginPercent}%`} subtitle={hasCostConfig && totalRevenue > 0 ? '((Revenue - Cost) / Revenue) * 100' : 'Requires cost data & revenue'} icon={DollarSign} accent="indigo" />
          </div>

          <form onSubmit={handleSaveUnitCost} className="flex flex-wrap items-end gap-3 pt-2 border-t border-slate-100">
            <div className="flex-1 min-w-48">
              <label className="block text-xs font-medium text-slate-700 mb-1">Product Name</label>
              <input
                type="text"
                value={costProductName}
                onChange={(e) => setCostProductName(e.target.value)}
                placeholder="e.g., WHITE HANGING HEART T-LIGHT HOLDER"
                className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div className="w-36">
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit Cost ({currency})</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={costUnitValue}
                onChange={(e) => setCostUnitValue(e.target.value)}
                placeholder="0.00"
                className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={savingCost}
              className="rounded bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {savingCost ? 'Saving...' : 'Save Unit Cost'}
            </button>
            {costStatus && <p className="w-full text-xs text-slate-600">{costStatus}</p>}
          </form>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-slate-100 p-4">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Revenue vs. Cost Overview</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revVsCostChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                    <Bar dataKey="amount" name="Amount" fill="#0f766e" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-lg border border-slate-100 p-4">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Monthly Profit Trend</h3>
              {monthlyProfit.length === 0 ? (
                <p className="py-16 text-center text-xs text-slate-500">No monthly profit breakdown available.</p>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyProfit}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                      <Bar dataKey="profit" name="Monthly Profit" fill="#2563eb" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-slate-100 p-4">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Top 10 Profitable Products</h3>
              {top10Profitable.length === 0 ? (
                <p className="py-12 text-center text-xs text-slate-500">No product profitability rows available.</p>
              ) : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={top10Profitable}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="product_name" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" height={50} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                      <Bar dataKey="profit" name="Profit" fill="#059669" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-100 p-4">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Product Margin (%)</h3>
              {top10Profitable.length === 0 ? (
                <p className="py-12 text-center text-xs text-slate-500">No margin rows available.</p>
              ) : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={top10Profitable}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="product_name" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" height={50} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val) => `${val}%`} />
                      <Bar dataKey="margin_percent" name="Margin %" fill="#7c3aed" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-slate-200 p-4">
              <h3 className="text-sm font-bold text-slate-900 mb-2">Most &amp; Least Profitable Products</h3>
              <div className="space-y-2 text-xs">
                <div>
                  <span className="font-semibold text-emerald-700">Most Profitable: </span>
                  {mostProfitable.slice(0, 3).map((p) => `${p.product_name} (${formatCurrency(p.profit || 0, currency)})`).join(', ') || 'N/A'}
                </div>
                <div>
                  <span className="font-semibold text-slate-700">Least Profitable: </span>
                  {leastProfitable.slice(0, 3).map((p) => `${p.product_name} (${formatCurrency(p.profit || 0, currency)})`).join(', ') || 'N/A'}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-4">
              <h3 className="text-sm font-bold text-slate-900 mb-2">Seasonal Profit Breakdown</h3>
              {seasonalProfit.length === 0 ? (
                <p className="text-xs text-slate-500">No seasonal profit data available.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {seasonalProfit.map((s, idx) => (
                    <div key={s.season || s.label || idx} className="rounded bg-slate-50 px-2.5 py-1.5">
                      <div className="font-semibold text-slate-800">{s.season || s.label}</div>
                      <div className="text-slate-600">Profit: {formatCurrency(s.profit || 0, currency)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {productProfits.length > 0 && (
            <div className="pt-2">
              <h3 className="mb-2 text-sm font-semibold text-slate-900">Product Profitability</h3>
              <DataTable columns={profitColumns} data={productProfits} searchPlaceholder="Filter profitable products..." emptyMessage="No product cost data available." />
            </div>
          )}

          {bundleProfits.length > 0 && (
            <div className="pt-2">
              <h3 className="mb-2 text-sm font-semibold text-slate-900">Bundle Profitability Comparison</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {bundleProfits.slice(0, 8).map((b, idx) => (
                  <div key={b.bundle_id || idx} className="rounded-lg border border-slate-200 p-3 text-sm">
                    <div className="font-semibold text-slate-900">{(b.products || []).join(' + ')}</div>
                    <div className="mt-1 text-xs text-slate-600">
                      Revenue: {formatCurrency(b.revenue || 0, currency)} | Cost: {formatCurrency(b.cost || 0, currency)} | Profit: {formatCurrency(b.profit || 0, currency)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="mb-4 text-base font-bold text-slate-900">Monthly Revenue Trajectory</h2>
        {monthly.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">No monthly revenue data available. Upload a retail dataset with invoice dates and prices.</p>
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                <Area type="monotone" dataKey="total_revenue" name="Revenue" stroke="#059669" fill="#d1fae5" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div>
        <h2 className="mb-3 text-base font-bold text-slate-900">Top Revenue-Generating Products</h2>
        <DataTable columns={columns} data={topProducts} searchPlaceholder="Filter top products..." emptyMessage="No product revenue records available." />
      </div>
    </div>
  );
}
