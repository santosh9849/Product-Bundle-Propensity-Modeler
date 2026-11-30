import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, Sparkles, DollarSign, AlertTriangle, Upload, ArrowUpRight, TrendingUp } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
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
      if (!datasetId && ovRes?.active_dataset_id) setSelectedDatasetId(ovRes.active_dataset_id);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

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

  return (
    <main className="bp-page-shell">
      <div className="bp-panel flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <TrendingUp className="h-3.5 w-3.5" /> Owner Intelligence Workspace
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Business Analytics Overview</h1>
          <p className="text-sm text-slate-500">Live metrics computed dynamically from your processed datasets</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {datasets.length > 0 && (
            <select
              value={selectedDatasetId}
              onChange={handleDatasetChange}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 transition focus:border-indigo-500 focus:bg-white focus:outline-none"
            >
              <option value="">Latest Processed Dataset</option>
              {datasets.map((ds) => (
                <option key={ds.id || ds._id} value={ds.id || ds._id}>
                  {ds.original_filename} ({ds.dataset_type})
                </option>
              ))}
            </select>
          )}
          <Link
            to="/datasets/upload"
            className="bp-btn-primary"
          >
            <Upload className="h-4 w-4" /> Upload Dataset
          </Link>
        </div>
      </div>

      <ErrorMessage message={error} onRetry={() => loadData(selectedDatasetId)} />

      {!overview?.has_data ? (
        <div className="bp-card border-2 border-dashed border-slate-300 p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <Sparkles className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">No Processed Datasets Yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            Upload a transaction, retail, or inventory CSV/Excel file to generate real-time product bundles, revenue trends, and stock reorder alerts.
          </p>
          <Link
            to="/datasets/upload"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
          >
            Upload Your First Dataset <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard title="Total Transactions" value={formatNumber(summary.total_transactions)} subtitle={`${formatNumber(summary.unique_products)} unique products`} icon={ShoppingBag} accent="indigo" />
            <StatCard title="Association Rules" value={formatNumber(summary.association_rules_count)} subtitle={`${formatNumber(summary.frequent_itemsets_count)} frequent itemsets`} icon={Sparkles} accent="sky" />
            <StatCard title="Total Revenue" value={formatCurrency(summary.total_revenue, currency)} subtitle={`Avg Order: ${formatCurrency(summary.average_order_value, currency)}`} icon={DollarSign} accent="emerald" />
            <StatCard title="Reorder Alerts" value={formatNumber(summary.reorder_required_count)} subtitle={`Out of ${formatNumber(summary.inventory_records_count)} inventory items`} icon={AlertTriangle} accent="amber" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="bp-panel">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Monthly Revenue Trend</h2>
                  <p className="text-xs text-slate-500">Revenue trajectory across recorded billing periods</p>
                </div>
                {summary.highest_demand_month && (
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
                    Peak: {summary.highest_demand_month}
                  </span>
                )}
              </div>
              {monthlyChart.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500">Upload a retail dataset with dates and prices to visualize monthly trends.</p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                      <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                      <Bar dataKey="total_revenue" name="Revenue" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bp-panel">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Top Recommended Bundles</h2>
                  <p className="text-xs text-slate-500">Highest-lift co-purchase combinations</p>
                </div>
                <Link to="/recommendations/bundles" className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">
                  View all &rarr;
                </Link>
              </div>
              {topBundles.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500">No association rules generated for the active dataset yet.</p>
              ) : (
                <div className="space-y-3">
                  {topBundles.slice(0, 5).map((rule, idx) => (
                    <div
                      key={rule.id || idx}
                      className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 transition hover:border-indigo-200 hover:bg-indigo-50/40"
                    >
                      <div className="pr-3">
                        <p className="text-sm font-semibold text-slate-900">
                          {rule.antecedents?.join(', ')} + {rule.consequents?.join(', ')}
                        </p>
                        <p className="text-xs text-slate-500">
                          Confidence: {formatPercent(rule.confidence)} | Support: {formatPercent(rule.support)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-lg bg-indigo-100 px-2.5 py-1 text-xs font-bold text-indigo-700">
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
