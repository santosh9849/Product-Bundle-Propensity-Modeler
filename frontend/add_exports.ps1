cd "C:\Product Bundle Propensity Modeler\frontend"

$exportScript = @'
function Write-Utf8NoBom {
    param([string]$RelPath, [string]$Content)
    $fullPath = Join-Path (Get-Location) $RelPath
    $dir = Split-Path $fullPath -Parent
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    [System.IO.File]::WriteAllText($fullPath, $Content, [System.Text.UTF8Encoding]::new($false))
}

Write-Utf8NoBom "src\pages\recommendations\BundleRecommendations.jsx" @'
import React, { useEffect, useState } from 'react';
import { Sparkles, ArrowRight, Download } from 'lucide-react';
import recommendationService from '../../services/recommendationService';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatPercent } from '../../utils/formatters';
import { downloadCsv } from '../../utils/exportCsv';

export default function BundleRecommendations() {
  const [bundles, setBundles] = useState([]);
  const [minLift, setMinLift] = useState(1.0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchBundles = async () => {
    setLoading(true); setError('');
    try {
      const data = await recommendationService.getBundles({ min_lift: minLift });
      setBundles(data.bundles || data || []);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load product bundles.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchBundles(); }, [minLift]);

  const handleExport = () => {
    const rows = bundles.map((b, idx) => ({
      bundle_rank: idx + 1,
      antecedents: (b.antecedents || []).join(' + '),
      consequents: (b.consequents || []).join(' + '),
      lift: Number(b.lift ?? 0).toFixed(3),
      confidence: formatPercent(b.confidence),
      support: formatPercent(b.support),
    }));
    downloadCsv(`bundle_recommendations_lift_${minLift}x.csv`, rows);
  };

  if (loading) return <LoadingSpinner message="Generating product bundle cards..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Product Bundle Recommendations</h1>
          <p className="text-sm text-slate-500">Actionable cross-sell combos ranked by lift propensity score</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">Minimum Lift:</label>
          <select value={minLift} onChange={(e) => setMinLift(Number(e.target.value))} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm">
            <option value={1.0}>1.0x (All Positive)</option>
            <option value={1.5}>1.5x (Strong)</option>
            <option value={2.0}>2.0x (Very Strong)</option>
            <option value={3.0}>3.0x+ (High Affinity)</option>
          </select>
          <button
            type="button"
            onClick={handleExport}
            disabled={bundles.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Export CSV
          </button>
        </div>
      </div>

      <ErrorMessage message={error} onRetry={fetchBundles} />

      {bundles.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No product bundles found matching your filter. Upload a transaction dataset or lower your Apriori thresholds.
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {bundles.map((b, idx) => (
            <div key={b.id || idx} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                    <Sparkles className="h-3.5 w-3.5" /> Bundle #{idx + 1}
                  </span>
                  <span className="text-sm font-extrabold text-emerald-600">{Number(b.lift).toFixed(2)}x Lift</span>
                </div>
                <div className="mt-4 space-y-2">
                  <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">When Customer Buys</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(b.antecedents || []).map((item) => (<span key={item} className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800">{item}</span>))}
                  </div>
                  <div className="flex items-center gap-1.5 pt-1 text-xs font-semibold text-indigo-600">
                    <ArrowRight className="h-3.5 w-3.5" /> Recommend Together With
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(b.consequents || []).map((item) => (<span key={item} className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800">{item}</span>))}
                  </div>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs">
                <div><span className="text-slate-500">Confidence: </span><strong className="text-slate-900">{formatPercent(b.confidence)}</strong></div>
                <div className="text-right"><span className="text-slate-500">Support: </span><strong className="text-slate-900">{formatPercent(b.support)}</strong></div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
'@

Write-Utf8NoBom "src\pages\recommendations\AssociationRules.jsx" @'
import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import recommendationService from '../../services/recommendationService';
import DataTable from '../../components/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatPercent } from '../../utils/formatters';
import { downloadCsv } from '../../utils/exportCsv';

export default function AssociationRules() {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadRules = async () => {
      try {
        const data = await recommendationService.getAssociationRules();
        setRules(data.rules || data || []);
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load association rules.');
      } finally {
        setLoading(false);
      }
    };
    loadRules();
  }, []);

  const handleExport = () => {
    const rows = rules.map((row) => ({
      antecedents: (row.antecedents || []).join(', '),
      consequents: (row.consequents || []).join(', '),
      support: formatPercent(row.support),
      confidence: formatPercent(row.confidence),
      lift: Number(row.lift ?? 0).toFixed(3),
    }));
    downloadCsv('apriori_association_rules.csv', rows);
  };

  const columns = [
    { header: 'Antecedents (If Bought)', accessor: (row) => (row.antecedents || []).join(', ') },
    { header: 'Consequents (Then Bought)', accessor: (row) => (row.consequents || []).join(', ') },
    { header: 'Support', accessor: (row) => formatPercent(row.support) },
    { header: 'Confidence', accessor: (row) => formatPercent(row.confidence) },
    { header: 'Lift', accessor: 'lift', render: (row) => <span className="font-bold text-indigo-600">{Number(row.lift).toFixed(3)}</span> },
  ];

  if (loading) return <LoadingSpinner message="Loading Apriori association rules..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Apriori Association Rules</h1>
          <p className="text-sm text-slate-500">Complete table of frequent itemset rules with support, confidence, and lift</p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          disabled={rules.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>
      <ErrorMessage message={error} />
      <DataTable columns={columns} data={rules} searchPlaceholder="Search product names in rules..." emptyMessage="No association rules available yet." />
    </div>
  );
}
'@

Write-Utf8NoBom "src\pages\inventory\ReorderManagement.jsx" @'
import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import api from '../../services/api';
import DataTable from '../../components/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatNumber } from '../../utils/formatters';
import { downloadCsv } from '../../utils/exportCsv';

export default function ReorderManagement() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadReorders = async () => {
      try {
        const { data } = await api.get('/inventory/reorder');
        setItems(data.items || data || []);
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load reorder alerts.');
      } finally {
        setLoading(false);
      }
    };
    loadReorders();
  }, []);

  const handleExport = () => {
    const rows = items.map((row) => ({
      product_name: row.product_name,
      warehouse: row.warehouse,
      current_stock: row.stock,
      reorder_level: row.reorder_level,
      recommended_restock_qty: row.recommended_order_qty,
    }));
    downloadCsv('reorder_recommendations.csv', rows);
  };

  const columns = [
    { header: 'Product', accessor: 'product_name' },
    { header: 'Warehouse', accessor: 'warehouse' },
    { header: 'Current Stock', accessor: 'stock', render: (row) => <span className="font-bold text-red-600">{formatNumber(row.stock)}</span> },
    { header: 'Reorder Threshold', accessor: (row) => formatNumber(row.reorder_level) },
    { header: 'Recommended Restock Qty', accessor: 'recommended_order_qty', render: (row) => <span className="rounded-md bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">+{formatNumber(row.recommended_order_qty)} units</span> },
  ];

  if (loading) return <LoadingSpinner message="Checking low-stock thresholds..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Reorder Management</h1>
            <p className="text-sm text-slate-500">Products at or below their reorder level requiring immediate replenishment</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleExport}
          disabled={items.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>
      <ErrorMessage message={error} />
      <DataTable columns={columns} data={items} searchPlaceholder="Filter low-stock items..." emptyMessage="All monitored products are currently above their reorder levels." />
    </div>
  );
}
'@

Write-Host "CSV export buttons added to BundleRecommendations, AssociationRules, and ReorderManagement!" -ForegroundColor Green
'@

[System.IO.File]::WriteAllText(
    "C:\Product Bundle Propensity Modeler\frontend\add_exports.ps1",
    $exportScript,
    [System.Text.UTF8Encoding]::new($false)
)

powershell -ExecutionPolicy Bypass -File .\add_exports.ps1