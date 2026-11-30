function Write-Utf8NoBom {
    param([string]$RelPath, [string]$Content)
    $fullPath = Join-Path (Get-Location) $RelPath
    $dir = Split-Path $fullPath -Parent
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    [System.IO.File]::WriteAllText($fullPath, $Content, [System.Text.UTF8Encoding]::new($false))
}

Write-Utf8NoBom "src\main.jsx" @'
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
'@

Write-Utf8NoBom "src\App.jsx" @'
import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate, Link, useNavigate, useParams } from 'react-router-dom';
import MainLayout from './layouts/MainLayout';
import AdminLayout from './layouts/AdminLayout';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import Navbar from './components/Navbar';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import { useAuth } from './context/AuthContext';
import api from './services/api';

function StarterLanding() {
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <section className="mx-auto max-w-5xl px-6 py-20 text-center">
        <span className="inline-block rounded-full bg-indigo-50 px-3.5 py-1 text-xs font-semibold text-indigo-700">
          Market Basket &amp; Retail Intelligence
        </span>
        <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Product Bundle Propensity Modeler
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 sm:text-lg">
          Upload your transaction, retail, or inventory datasets to uncover high-lift product bundles,
          seasonal revenue trends, and automated reorder insights.
        </p>
        <div className="mt-8 flex justify-center gap-4">
          <Link
            to="/register"
            className="rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
          >
            Create Business Account
          </Link>
          <Link
            to="/login"
            className="rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Sign In
          </Link>
        </div>
      </section>
    </div>
  );
}

function DashboardView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/dashboard/overview')
      .then((res) => setData(res.data))
      .catch(() => setData({ has_data: false, summary: {}, top_bundles: [] }))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-6 text-sm text-slate-600">Loading dashboard...</div>;

  const s = data?.summary || {};
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard Overview</h1>
          <p className="text-sm text-slate-500">Basket propensity KPIs, top bundles, and revenue metrics.</p>
        </div>
        <Link
          to="/datasets/upload"
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Upload Dataset
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Transactions</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{s.total_transactions ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Unique Products</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{s.unique_products ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Association Rules</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{s.association_rules_count ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Revenue ({data?.currency || 'USD'})</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{s.total_revenue ?? 0}</p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-3">Top Bundle Recommendations</h2>
        {data?.top_bundles?.length ? (
          <div className="divide-y divide-slate-100">
            {data.top_bundles.map((b) => (
              <div key={b.id} className="py-2.5 flex items-center justify-between text-sm">
                <span className="font-medium text-slate-800">
                  {b.antecedents.join(', ')} &rarr; {b.consequents.join(', ')}
                </span>
                <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full">
                  Lift {b.lift} | Conf {(b.confidence * 100).toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            No completed analysis yet. Upload a dataset and run column mapping to generate bundle rules.
          </p>
        )}
      </div>
    </div>
  );
}

function ProfileView() {
  const { user, refreshUser } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [businessName, setBusinessName] = useState(user?.business_name || '');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await api.put('/users/profile', { full_name: fullName, business_name: businessName || null });
      await refreshUser();
      setMsg('Profile updated.');
    } catch (ex) {
      setErr(ex.response?.data?.detail || 'Failed to update profile.');
    }
  };

  return (
    <div className="max-w-xl rounded-xl border border-slate-200 bg-white p-6 space-y-4">
      <h1 className="text-xl font-bold text-slate-900">User Profile</h1>
      <p className="text-sm text-slate-500">Email: {user?.email} (Role: {user?.role})</p>
      {msg && <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm text-emerald-700">{msg}</div>}
      {err && <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{err}</div>}
      <form onSubmit={handleProfileSave} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Business Name</label>
          <input
            type="text"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
          Save Profile
        </button>
      </form>
    </div>
  );
}

function DatasetUploadView() {
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [datasetType, setDatasetType] = useState('retail');
  const [currency, setCurrency] = useState('USD');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setError('Please select a CSV or Excel file.');
      return;
    }
    setError('');
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('dataset_type', datasetType);
      formData.append('currency', currency);
      const res = await api.post('/datasets/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      navigate(`/datasets/${res.data.id}/preview`);
    } catch (ex) {
      setError(ex.response?.data?.detail || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-xl rounded-xl border border-slate-200 bg-white p-6 space-y-4">
      <h1 className="text-xl font-bold text-slate-900">Dataset Upload</h1>
      {error && <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</div>}
      <form onSubmit={handleUpload} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Dataset Type</label>
          <select
            value={datasetType}
            onChange={(e) => setDatasetType(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="retail">Retail (transactions + quantity + price + timestamp)</option>
            <option value="transaction">Transaction (basket items per transaction)</option>
            <option value="inventory">Inventory (warehouse stock &amp; reorder levels)</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Currency</label>
          <input
            type="text"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">File (.csv, .xlsx, .xls)</label>
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="w-full text-sm text-slate-600"
          />
        </div>
        <button
          type="submit"
          disabled={uploading}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {uploading ? 'Uploading...' : 'Upload & Preview'}
        </button>
      </form>
    </div>
  );
}

function DatasetPreviewView() {
  const { id } = useParams();
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    api.get(`/datasets/${id}/preview?limit=15`).then((res) => setPreview(res.data)).catch(() => setPreview(null));
  }, [id]);

  if (!preview) return <div className="p-6 text-sm text-slate-500">Loading dataset preview...</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Dataset Preview: {preview.original_filename}</h1>
          <p className="text-sm text-slate-500">Type: {preview.dataset_type} | Rows: {preview.row_count}</p>
        </div>
        <Link to={`/datasets/${id}/map`} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
          Map Columns &rarr;
        </Link>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              {preview.columns.map((c) => (
                <th key={c} className="px-3 py-2 font-semibold text-slate-700">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {preview.rows.map((row, idx) => (
              <tr key={idx}>
                {preview.columns.map((c) => (
                  <td key={c} className="px-3 py-2 text-slate-600">{String(row[c] ?? '')}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ColumnMappingView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [preview, setPreview] = useState(null);
  const [mapping, setMapping] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get(`/datasets/${id}/preview?limit=5`).then((res) => {
      setPreview(res.data);
      const cols = res.data.columns || [];
      const guess = (names) => cols.find((c) => names.includes(c.toLowerCase())) || '';
      setMapping(
        res.data.column_mapping || {
          transaction_id: guess(['transaction_id', 'invoice_no', 'order_id', 'basket_id']),
          product_name: guess(['product_name', 'item', 'product', 'description']),
          quantity: guess(['quantity', 'qty']),
          price: guess(['price', 'unit_price', 'amount']),
          timestamp: guess(['timestamp', 'date', 'invoice_date']),
          warehouse: guess(['warehouse', 'location', 'store']),
          stock: guess(['stock', 'quantity', 'on_hand']),
          reorder_level: guess(['reorder_level', 'reorder_point', 'min_stock']),
        }
      );
    });
  }, [id]);

  const handleRun = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const cleaned = Object.fromEntries(Object.entries(mapping).filter(([, v]) => Boolean(v)));
      await api.post(`/datasets/${id}/map-columns`, { column_mapping: cleaned });
      await api.post(`/datasets/${id}/analyze`, { min_support: 0.01, min_confidence: 0.2 });
      navigate('/analyses');
    } catch (ex) {
      setError(ex.response?.data?.detail || 'Mapping or analysis failed.');
    } finally {
      setSaving(false);
    }
  };

  if (!preview) return <div className="p-6 text-sm text-slate-500">Loading columns...</div>;

  const fieldsByType = {
    transaction: ['transaction_id', 'product_name'],
    retail: ['transaction_id', 'product_name', 'quantity', 'price', 'timestamp'],
    inventory: ['product_name', 'warehouse', 'stock', 'reorder_level'],
  };
  const fields = fieldsByType[preview.dataset_type] || ['transaction_id', 'product_name'];

  return (
    <div className="max-w-xl rounded-xl border border-slate-200 bg-white p-6 space-y-4">
      <h1 className="text-xl font-bold text-slate-900">Column Mapping ({preview.dataset_type})</h1>
      {error && <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</div>}
      <form onSubmit={handleRun} className="space-y-3">
        {fields.map((field) => (
          <div key={field}>
            <label className="block text-sm font-medium text-slate-700 mb-1">{field}</label>
            <select
              value={mapping[field] || ''}
              onChange={(e) => setMapping((prev) => ({ ...prev, [field]: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">-- Select column --</option>
              {preview.columns.map((col) => (
                <option key={col} value={col}>{col}</option>
              ))}
            </select>
          </div>
        ))}
        <button
          type="submit"
          disabled={saving}
          className="mt-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {saving ? 'Queueing Analysis...' : 'Save Mapping & Run Analysis'}
        </button>
      </form>
    </div>
  );
}

function AnalysesHistoryView() {
  const [items, setItems] = useState([]);

  const load = () => {
    api.get('/analyses').then((res) => setItems(res.data.analyses || [])).catch(() => setItems([]));
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">Analysis History</h1>
        <button onClick={load} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
          Refresh
        </button>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {items.length ? items.map((a) => (
          <div key={a.id} className="p-4 flex items-center justify-between text-sm">
            <div>
              <p className="font-semibold text-slate-900">{a.dataset_name} ({a.dataset_type})</p>
              <p className="text-xs text-slate-500">Rules: {a.summary?.association_rules_count ?? 0} | Tx: {a.summary?.total_transactions ?? 0}</p>
            </div>
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">{a.status}</span>
          </div>
        )) : <p className="p-6 text-sm text-slate-500">No analysis jobs yet.</p>}
      </div>
    </div>
  );
}

function BundlesView() {
  const [bundles, setBundles] = useState([]);
  useEffect(() => {
    api.get('/recommendations/bundles').then((res) => setBundles(res.data.bundles || [])).catch(() => setBundles([]));
  }, []);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">Bundle Recommendations</h1>
      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {bundles.length ? bundles.map((b) => (
          <div key={b.id} className="p-4 flex items-center justify-between text-sm">
            <span className="font-medium text-slate-900">{b.antecedents.join(', ')} &rarr; {b.consequents.join(', ')}</span>
            <span className="text-xs text-slate-600">Lift: <strong>{b.lift}</strong> | Conf: {(b.confidence * 100).toFixed(1)}% | Sup: {(b.support * 100).toFixed(2)}%</span>
          </div>
        )) : <p className="p-6 text-sm text-slate-500">No bundle rules available yet.</p>}
      </div>
    </div>
  );
}

function InventoryView() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    api.get('/inventory').then((res) => setItems(res.data.items || [])).catch(() => setItems([]));
  }, []);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">Inventory Management</h1>
      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {items.length ? items.map((i) => (
          <div key={i.id} className="p-4 flex items-center justify-between text-sm">
            <div>
              <p className="font-semibold text-slate-900">{i.product_name} ({i.warehouse})</p>
              <p className="text-xs text-slate-500">Stock: {i.stock} | Reorder Level: {i.reorder_level} | Suggested Order: {i.recommended_order_qty}</p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{i.status}</span>
          </div>
        )) : <p className="p-6 text-sm text-slate-500">No inventory records yet.</p>}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<StarterLanding />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardView />} />
        <Route path="/profile" element={<ProfileView />} />
        <Route path="/datasets/upload" element={<DatasetUploadView />} />
        <Route path="/datasets/:id/preview" element={<DatasetPreviewView />} />
        <Route path="/datasets/:id/map" element={<ColumnMappingView />} />
        <Route path="/analyses" element={<AnalysesHistoryView />} />
        <Route path="/recommendations/bundles" element={<BundlesView />} />
        <Route path="/recommendations/rules" element={<BundlesView />} />
        <Route path="/inventory" element={<InventoryView />} />
        <Route path="/inventory/reorder" element={<InventoryView />} />
      </Route>

      <Route
        path="/admin"
        element={
          <AdminRoute>
            <AdminLayout />
          </AdminRoute>
        }
      >
        <Route index element={<DashboardView />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
'@

Write-Host "Updated src/main.jsx and src/App.jsx with live pages!" -ForegroundColor Green