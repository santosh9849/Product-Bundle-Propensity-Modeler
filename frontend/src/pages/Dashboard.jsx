import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShoppingBag,
  Sparkles,
  DollarSign,
  AlertTriangle,
  Upload,
  ArrowUpRight,
  TrendingUp,
  Package,
  Layers,
  GitBranch,
  Wallet,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import analyticsService from '../services/analyticsService';
import datasetService from '../services/datasetService';
import StatCard from '../components/StatCard';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import { formatCurrency, formatNumber, formatPercent } from '../utils/formatters';

export default function Dashboard() {
  const [datasets, setDatasets] = useState([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState('');
  const [overview, setOverview] = useState(null);
  const [profitSummary, setProfitSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = async (datasetId = '') => {
    setLoading(true);
    setError('');
    try {
      const [dsRes, ovRes] = await Promise.all([
        datasetService.listDatasets(),
        analyticsService.getDashboardOverview(datasetId || undefined),
      ]);
      const dsList = dsRes.datasets || dsRes || [];
      setDatasets(dsList);
      setOverview(ovRes);
      if (!datasetId && ovRes?.active_dataset_id) {
        setSelectedDatasetId(ovRes.active_dataset_id);
      }

      try {
        const profRes = await analyticsService.getOwnerProfitSummary(datasetId || undefined);
        setProfitSummary(profRes);
      } catch {
        setProfitSummary(null);
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDatasetChange = (e) => {
    const newId = e.target.value;
    setSelectedDatasetId(newId);
    loadData(newId);
  };

  if (loading) return <LoadingSpinner message="Calculating workspace metrics..." />;

  const summary = overview?.summary || {};
  const currency = overview?.currency || 'USD';
  const topBundles = overview?.top_bundles || [];
  const monthlyChart = overview?.monthly_demand || [];

  const totalRevenueVal =
    typeof summary.total_revenue === 'number'
      ? summary.total_revenue
      : typeof profitSummary?.total_revenue === 'number'
        ? profitSummary.total_revenue
        : null;

  const hasCostData =
    typeof profitSummary?.total_cost === 'number' &&
    profitSummary?.has_cost_data !== false;

  const totalCostVal = hasCostData ? Number(profitSummary.total_cost) : null;
  const totalProfitVal =
    hasCostData && typeof profitSummary?.total_profit === 'number'
      ? Number(profitSummary.total_profit)
      : hasCostData && totalRevenueVal !== null && totalCostVal !== null
        ? totalRevenueVal - totalCostVal
        : null;

  const profitPercentVal =
    hasCostData && typeof profitSummary?.profit_percentage === 'number'
      ? Number(profitSummary.profit_percentage)
      : hasCostData && totalProfitVal !== null && totalRevenueVal && totalRevenueVal > 0
        ? (totalProfitVal / totalRevenueVal) * 100
        : null;

  return (
    <main className="bp-page-shell">
      <header className="bp-hero-banner flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="bp-badge-accent">
            <TrendingUp className="h-3.5 w-3.5" /> Company Owner Intelligence
          </span>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-purple-50">
            Business Analytics Overview
          </h1>
          <p className="mt-1 text-sm text-[#a79eb8]">
            Live KPIs, revenue trajectory, and bundle propensity metrics from your processed datasets
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {datasets.length > 0 && (
            <select
              value={selectedDatasetId}
              onChange={handleDatasetChange}
              aria-label="Select processed dataset"
              className="rounded-xl border border-purple-400/20 bg-[#120c1a] px-3.5 py-2 text-sm font-medium text-purple-100 transition focus:border-purple-400 focus:outline-none"
            >
              <option value="">Latest Processed Dataset</option>
              {datasets.map((ds) => (
                <option key={ds.id || ds._id} value={ds.id || ds._id}>
                  {ds.original_filename} ({ds.dataset_type})
                </option>
              ))}
            </select>
          )}
          <Link to="/datasets/upload" className="bp-btn-primary">
            <Upload className="h-4 w-4" /> Upload Dataset
          </Link>
        </div>
      </header>

      <ErrorMessage message={error} onRetry={() => loadData(selectedDatasetId)} />

      {!overview?.has_data ? (
        <div className="owner-empty-box">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-purple-400/30 bg-purple-500/15 text-purple-300">
            <Sparkles className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-purple-50">No Processed Datasets Yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#a79eb8]">
            Upload a transaction, retail, or inventory CSV/Excel file to generate real-time product
            bundles, revenue trends, and stock reorder alerts.
          </p>
          <Link to="/datasets/upload" className="bp-btn-primary mt-6 px-5 py-2.5 text-sm">
            Upload Your First Dataset <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <>
          <section aria-label="Core workspace KPIs" className="owner-kpi-grid">
            <StatCard
              title="Total Revenue"
              value={
                totalRevenueVal !== null
                  ? formatCurrency(totalRevenueVal, currency)
                  : 'Not available'
              }
              subtitle={
                typeof summary.average_order_value === 'number'
                  ? `Avg Order: ${formatCurrency(summary.average_order_value, currency)}`
                  : 'Recorded dataset revenue'
              }
              icon={DollarSign}
              accent="emerald"
            />
            <StatCard
              title="Total Transactions"
              value={
                typeof summary.total_transactions === 'number'
                  ? formatNumber(summary.total_transactions)
                  : 'Not available'
              }
              subtitle="Evaluated transaction records"
              icon={ShoppingBag}
              accent="indigo"
            />
            <StatCard
              title="Total Products"
              value={
                typeof summary.unique_products === 'number'
                  ? formatNumber(summary.unique_products)
                  : 'Not available'
              }
              subtitle="Unique catalog items in dataset"
              icon={Package}
              accent="sky"
            />
            <StatCard
              title="Frequent Itemsets"
              value={
                typeof summary.frequent_itemsets_count === 'number'
                  ? formatNumber(summary.frequent_itemsets_count)
                  : 'Not available'
              }
              subtitle="Discovered co-occurrence sets"
              icon={Layers}
              accent="indigo"
            />
          </section>

          <section aria-label="Rules and cost profitability summary" className="owner-kpi-grid">
            <StatCard
              title="Association Rules"
              value={
                typeof summary.association_rules_count === 'number'
                  ? formatNumber(summary.association_rules_count)
                  : 'Not available'
              }
              subtitle="Active bundle propensity rules"
              icon={GitBranch}
              accent="sky"
            />
            <StatCard
              title="Total Cost"
              value={
                hasCostData && totalCostVal !== null
                  ? formatCurrency(totalCostVal, currency)
                  : 'Cost data required'
              }
              subtitle={
                hasCostData
                  ? 'Verified unit cost basis'
                  : 'Add unit cost data to compute cost'
              }
              icon={Wallet}
              accent="amber"
            />
            <StatCard
              title="Total Profit"
              value={
                hasCostData && totalProfitVal !== null
                  ? formatCurrency(totalProfitVal, currency)
                  : 'Cost data required'
              }
              subtitle={
                hasCostData && profitPercentVal !== null
                  ? `Profit Margin: ${profitPercentVal.toFixed(1)}%`
                  : 'Requires reliable cost information'
              }
              icon={TrendingUp}
              accent="emerald"
            />
            <StatCard
              title="Reorder Alerts"
              value={
                typeof summary.reorder_required_count === 'number'
                  ? formatNumber(summary.reorder_required_count)
                  : 'Not available'
              }
              subtitle={
                typeof summary.inventory_records_count === 'number'
                  ? `Out of ${formatNumber(summary.inventory_records_count)} inventory items`
                  : 'Inventory threshold status'
              }
              icon={AlertTriangle}
              accent="amber"
            />
          </section>

          {!hasCostData && (
            <div className="owner-profit-banner">
              <span>
                <strong>Profit &amp; Cost Notice:</strong> Total Cost, Total Profit, and Profit
                Percentage require reliable unit cost data from your cost records before profit is
                calculated.
              </span>
              <Link
                to="/analytics/revenue"
                className="shrink-0 font-semibold text-purple-300 hover:text-purple-200"
              >
                View Revenue &amp; Cost Details &rarr;
              </Link>
            </div>
          )}

          <div className="owner-analytics-grid">
            <div className="bp-panel">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-purple-50">Monthly Revenue Trend</h2>
                  <p className="text-xs text-[#a79eb8]">
                    Revenue trajectory across recorded billing periods
                  </p>
                </div>
                {summary.highest_demand_month && (
                  <span className="bp-badge-profit">
                    Peak: {summary.highest_demand_month}
                  </span>
                )}
              </div>
              {monthlyChart.length === 0 ? (
                <p className="py-12 text-center text-sm text-[#a79eb8]">
                  Monthly revenue data not available for the active dataset.
                </p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(192, 132, 252, 0.14)" />
                      <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#b8aecb' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#b8aecb' }} />
                      <Tooltip
                        formatter={(val) => formatCurrency(val, currency)}
                        contentStyle={{
                          backgroundColor: '#161020',
                          borderColor: 'rgba(192, 132, 252, 0.3)',
                          borderRadius: '12px',
                          color: '#faf5ff',
                        }}
                      />
                      <Bar
                        dataKey="total_revenue"
                        name="Revenue"
                        fill="#9333ea"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bp-panel">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-purple-50">Top Recommended Bundles</h2>
                  <p className="text-xs text-[#a79eb8]">Highest-lift co-purchase combinations</p>
                </div>
                <Link
                  to="/recommendations/bundles"
                  className="text-xs font-semibold text-purple-300 hover:text-purple-200"
                >
                  View all &rarr;
                </Link>
              </div>
              {topBundles.length === 0 ? (
                <p className="py-12 text-center text-sm text-[#a79eb8]">
                  No association rules generated for the active dataset yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {topBundles.slice(0, 5).map((rule, idx) => (
                    <div key={rule.id || idx} className="owner-bundle-row">
                      <div className="min-w-0 pr-2">
                        <p className="truncate text-sm font-semibold text-purple-50">
                          {rule.antecedents?.join(', ')} + {rule.consequents?.join(', ')}
                        </p>
                        <p className="text-xs text-[#a79eb8]">
                          Confidence: {formatPercent(rule.confidence)} | Support:{' '}
                          {formatPercent(rule.support)}
                        </p>
                      </div>
                      <span className="owner-lift-pill">
                        {Number(rule.lift).toFixed(2)}x Lift
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </main>
  );
}
