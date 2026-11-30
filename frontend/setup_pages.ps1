function Write-CodeFile {
    param([string]$Path, [string]$Content)
    $fullPath = Join-Path (Get-Location) $Path
    $dir = Split-Path $fullPath -Parent
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    [System.IO.File]::WriteAllText($fullPath, $Content, [System.Text.UTF8Encoding]::new($false))
}

# 1. LandingPage.jsx
Write-CodeFile "src/pages/LandingPage.jsx" @'
import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, TrendingUp, Warehouse, ShieldCheck, ArrowRight } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useAuth } from '../hooks/useAuth';

export default function LandingPage() {
  const { isAuthenticated } = useAuth();

  const features = [
    {
      icon: Sparkles,
      title: 'Apriori Bundle Discovery',
      desc: 'Uncover high-lift product pairs and cross-selling opportunities directly from your transaction logs.',
    },
    {
      icon: TrendingUp,
      title: 'Revenue & Seasonal Intelligence',
      desc: 'Track top revenue drivers, monthly demand spikes, and seasonal shifts across multi-currency datasets.',
    },
    {
      icon: Warehouse,
      title: 'Smart Inventory & Reorder Alerts',
      desc: 'Monitor warehouse stock levels and automatically pinpoint SKUs below reorder thresholds.',
    },
    {
      icon: ShieldCheck,
      title: 'Private Multi-Tenant Workspace',
      desc: 'Every business dataset, column mapping, and ML run is isolated strictly to your authenticated account.',
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-20 text-center sm:px-6 lg:px-8">
          <span className="inline-flex items-center rounded-full bg-indigo-50 px-3.5 py-1 text-xs font-semibold text-indigo-700">
            Data-Driven Retail &amp; Market Basket Platform
          </span>
          <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
            Turn Raw Sales Data into{' '}
            <span className="text-indigo-600">High-Converting Bundles</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base text-slate-600 sm:text-lg">
            Upload any CSV or Excel sales, transaction, or inventory dataset. Map your columns in
            seconds and run Apriori association modeling, seasonal forecasting, and stock health checks.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
              >
                Go to Your Dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
                >
                  Create Free Business Account <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/login"
                  className="rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Sign In
                </Link>
              </>
            )}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{desc}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
'@

# 2. Register.jsx
Write-CodeFile "src/pages/Register.jsx" @'
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import ErrorMessage from '../components/ErrorMessage';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    full_name: '',
    business_name: '',
    email: '',
    password: '',
    confirm_password: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) { setError('Password must be at least 8 characters long.'); return; }
    if (form.password !== form.confirm_password) { setError('Passwords do not match.'); return; }

    setSubmitting(true);
    try {
      await register({
        full_name: form.full_name,
        business_name: form.business_name || null,
        email: form.email,
        password: form.password,
      });
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.detail || 'Registration failed. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <Link to="/" className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <BarChart3 className="h-6 w-6" />
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">Create your account</h1>
          <p className="mt-1 text-sm text-slate-500">Start analyzing datasets and discovering product bundles</p>
        </div>

        <ErrorMessage message={error} />

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Full Name *</label>
            <input type="text" name="full_name" required value={form.full_name} onChange={handleChange} placeholder="Jane Doe" className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Business / Store Name</label>
            <input type="text" name="business_name" value={form.business_name} onChange={handleChange} placeholder="Acme Retail Co." className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Work Email *</label>
            <input type="email" name="email" required value={form.email} onChange={handleChange} placeholder="jane@company.com" className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Password *</label>
            <input type="password" name="password" required value={form.password} onChange={handleChange} placeholder="Minimum 8 characters" className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Confirm Password *</label>
            <input type="password" name="confirm_password" required value={form.confirm_password} onChange={handleChange} placeholder="Re-enter password" className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none" />
          </div>
          <button type="submit" disabled={submitting} className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-700">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
'@

# 3. Login.jsx
Write-CodeFile "src/pages/Login.jsx" @'
import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import ErrorMessage from '../components/ErrorMessage';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login({ email, password });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <Link to="/" className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <BarChart3 className="h-6 w-6" />
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in to access your analytics workspace</p>
        </div>

        <ErrorMessage message={error} />

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Email Address</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Password</label>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none" />
          </div>
          <button type="submit" disabled={submitting} className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-semibold text-indigo-600 hover:text-indigo-700">Create one</Link>
        </p>
      </div>
    </div>
  );
}
'@

# 4. Dashboard.jsx
Write-CodeFile "src/pages/Dashboard.jsx" @'
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, Sparkles, DollarSign, AlertTriangle, Upload, ArrowUpRight } from 'lucide-react';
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
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Business Analytics Overview</h1>
          <p className="text-sm text-slate-500">Live metrics computed dynamically from your processed datasets</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {datasets.length > 0 && (
            <select value={selectedDatasetId} onChange={handleDatasetChange} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-indigo-500 focus:outline-none">
              <option value="">Latest Processed Dataset</option>
              {datasets.map((ds) => (
                <option key={ds.id || ds._id} value={ds.id || ds._id}>{ds.original_filename} ({ds.dataset_type})</option>
              ))}
            </select>
          )}
          <Link to="/datasets/upload" className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
            <Upload className="h-4 w-4" /> Upload Dataset
          </Link>
        </div>
      </div>

      <ErrorMessage message={error} onRetry={() => loadData(selectedDatasetId)} />

      {!overview?.has_data ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-12 text-center">
          <Sparkles className="mx-auto h-10 w-10 text-indigo-500" />
          <h2 className="mt-4 text-lg font-bold text-slate-900">No Processed Datasets Yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            Upload a transaction, retail, or inventory CSV/Excel file to generate real-time product bundles, revenue trends, and stock reorder alerts.
          </p>
          <Link to="/datasets/upload" className="mt-6 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">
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
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Monthly Revenue Trend</h2>
                {summary.highest_demand_month && (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">Peak: {summary.highest_demand_month}</span>
                )}
              </div>
              {monthlyChart.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500">Upload a retail dataset with dates and prices to visualize monthly trends.</p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                      <Bar dataKey="total_revenue" name="Revenue" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Top Recommended Bundles</h2>
                <Link to="/recommendations/bundles" className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">View all &rarr;</Link>
              </div>
              {topBundles.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500">No association rules generated for the active dataset yet.</p>
              ) : (
                <div className="space-y-3">
                  {topBundles.slice(0, 5).map((rule, idx) => (
                    <div key={rule.id || idx} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 p-3">
                      <div className="pr-3">
                        <p className="text-sm font-semibold text-slate-900">{rule.antecedents?.join(', ')} + {rule.consequents?.join(', ')}</p>
                        <p className="text-xs text-slate-500">Confidence: {formatPercent(rule.confidence)} | Support: {formatPercent(rule.support)}</p>
                      </div>
                      <span className="shrink-0 rounded-md bg-indigo-100 px-2.5 py-1 text-xs font-bold text-indigo-700">{Number(rule.lift).toFixed(2)}x Lift</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
'@

# 5. Profile.jsx
Write-CodeFile "src/pages/Profile.jsx" @'
import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import authService from '../services/authService';
import ErrorMessage from '../components/ErrorMessage';

export default function Profile() {
  const { user, refreshUser } = useAuth();
  const [profileForm, setProfileForm] = useState({ full_name: user?.full_name || '', business_name: user?.business_name || '' });
  const [passwordForm, setPasswordForm] = useState({ current_password: '', new_password: '' });
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setError(''); setStatusMsg(''); setSaving(true);
    try {
      await authService.updateProfile(profileForm);
      await refreshUser();
      setStatusMsg('Profile details updated successfully.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSave = async (e) => {
    e.preventDefault();
    setError(''); setStatusMsg('');
    if (passwordForm.new_password.length < 8) { setError('New password must be at least 8 characters.'); return; }
    setSaving(true);
    try {
      await authService.changePassword(passwordForm);
      setPasswordForm({ current_password: '', new_password: '' });
      setStatusMsg('Password updated successfully.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not update password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Account &amp; Business Profile</h1>
        <p className="text-sm text-slate-500">Manage your organization details and credentials</p>
      </div>
      <ErrorMessage message={error} />
      {statusMsg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{statusMsg}</div>}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">Workspace Information</h2>
        <form onSubmit={handleProfileSave} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Email (Read-only)</label>
              <input type="email" disabled value={user?.email || ''} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm text-slate-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Role</label>
              <input type="text" disabled value={(user?.role || 'customer').toUpperCase()} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm text-slate-500" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Full Name</label>
              <input type="text" required value={profileForm.full_name} onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Business Name</label>
              <input type="text" value={profileForm.business_name} onChange={(e) => setProfileForm({ ...profileForm, business_name: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm" />
            </div>
          </div>
          <button type="submit" disabled={saving} className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">Save Changes</button>
        </form>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">Change Password</h2>
        <form onSubmit={handlePasswordSave} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Current Password</label>
              <input type="password" required value={passwordForm.current_password} onChange={(e) => setPasswordForm({ ...passwordForm, current_password: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">New Password</label>
              <input type="password" required value={passwordForm.new_password} onChange={(e) => setPasswordForm({ ...passwordForm, new_password: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm" />
            </div>
          </div>
          <button type="submit" disabled={saving} className="rounded-lg border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Update Password</button>
        </form>
      </div>
    </div>
  );
}
'@

# 6. DatasetUpload.jsx
Write-CodeFile "src/pages/datasets/DatasetUpload.jsx" @'
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, FileSpreadsheet } from 'lucide-react';
import datasetService from '../../services/datasetService';
import ErrorMessage from '../../components/ErrorMessage';

export default function DatasetUpload() {
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [datasetType, setDatasetType] = useState('retail');
  const [currency, setCurrency] = useState('USD');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (selected) { setFile(selected); setError(''); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) { setError('Please choose a CSV or Excel (.xlsx, .xls) file first.'); return; }
    const formData = new FormData();
    formData.append('file', file);
    formData.append('dataset_type', datasetType);
    formData.append('currency', currency);

    setUploading(true); setError('');
    try {
      const response = await datasetService.uploadDataset(formData);
      const datasetId = response.id || response._id || response.dataset?.id;
      navigate(`/datasets/${datasetId}/preview`);
    } catch (err) {
      setError(err.response?.data?.detail || 'Dataset upload failed. Check file type and size.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Upload Business Dataset</h1>
        <p className="text-sm text-slate-500">Step 1 of 3 — Upload your CSV or Excel file to inspect columns and map fields</p>
      </div>
      <ErrorMessage message={error} />
      <form onSubmit={handleSubmit} className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Dataset Category *</label>
            <select value={datasetType} onChange={(e) => setDatasetType(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none">
              <option value="retail">Retail Sales (Bundles + Revenue + Seasonal)</option>
              <option value="transaction">Market Basket Transactions (Bundles Only)</option>
              <option value="inventory">Warehouse Inventory &amp; Reorder Levels</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Dataset Currency</label>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={datasetType !== 'retail'} className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm disabled:bg-slate-100">
              <option value="USD">USD ($)</option>
              <option value="GBP">GBP (£)</option>
              <option value="EUR">EUR (€)</option>
              <option value="INR">INR (₹)</option>
              <option value="CAD">CAD (CA$)</option>
              <option value="AUD">AUD (A$)</option>
            </select>
          </div>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-10 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
          <UploadCloud className="h-10 w-10 text-indigo-600" />
          <span className="mt-3 text-sm font-semibold text-slate-800">{file ? file.name : 'Click to select a CSV or Excel dataset'}</span>
          <span className="mt-1 text-xs text-slate-500">Supported formats: .csv, .xlsx, .xls (up to 50 MB)</span>
          <input type="file" accept=".csv,.xlsx,.xls" onChange={handleFileChange} className="hidden" />
        </label>

        {file && (
          <div className="flex items-center gap-3 rounded-lg border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
            <FileSpreadsheet className="h-5 w-5 text-indigo-600" />
            <span>Selected: <strong>{file.name}</strong> ({(file.size / (1024 * 1024)).toFixed(2)} MB)</span>
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={uploading || !file} className="rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            {uploading ? 'Uploading & Reading Headers...' : 'Upload & Preview Dataset'}
          </button>
        </div>
      </form>
    </div>
  );
}
'@

# 7. DatasetPreview.jsx
Write-CodeFile "src/pages/datasets/DatasetPreview.jsx" @'
import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import datasetService from '../../services/datasetService';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatNumber, formatFileSize } from '../../utils/formatters';

export default function DatasetPreview() {
  const { id } = useParams();
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchPreview = async () => {
      setLoading(true);
      try {
        const data = await datasetService.getDatasetPreview(id, 15);
        setPreview(data);
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load dataset preview.');
      } finally {
        setLoading(false);
      }
    };
    fetchPreview();
  }, [id]);

  if (loading) return <LoadingSpinner message="Loading sample rows..." />;

  const columns = preview?.columns || [];
  const rows = preview?.rows || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dataset Preview</h1>
          <p className="text-sm text-slate-500">Step 2 of 3 — Verify detected columns and sample rows before mapping</p>
        </div>
        <Link to={`/datasets/${id}/map`} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">
          Proceed to Column Mapping <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <ErrorMessage message={error} />

      {preview && (
        <>
          <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-4">
            <div><p className="text-xs text-slate-500">Filename</p><p className="mt-1 truncate text-sm font-bold text-slate-900">{preview.original_filename}</p></div>
            <div><p className="text-xs text-slate-500">Category</p><p className="mt-1 text-sm font-bold text-indigo-600 uppercase">{preview.dataset_type}</p></div>
            <div><p className="text-xs text-slate-500">Total Rows</p><p className="mt-1 text-sm font-bold text-slate-900">{formatNumber(preview.row_count)}</p></div>
            <div><p className="text-xs text-slate-500">File Size</p><p className="mt-1 text-sm font-bold text-slate-900">{formatFileSize(preview.file_size_bytes)}</p></div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-700 uppercase">
                <tr>{columns.map((col) => (<th key={col} className="px-4 py-3 whitespace-nowrap">{col}</th>))}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50">
                    {columns.map((col) => (<td key={col} className="px-4 py-2.5 whitespace-nowrap text-slate-700">{row[col] !== null && row[col] !== undefined ? String(row[col]) : '—'}</td>))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
'@

# 8. ColumnMapping.jsx
Write-CodeFile "src/pages/datasets/ColumnMapping.jsx" @'
import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Play } from 'lucide-react';
import datasetService from '../../services/datasetService';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';

const FIELD_DEFINITIONS = {
  transaction: [
    { key: 'transaction_id', label: 'Transaction / Order ID', required: true },
    { key: 'product_name', label: 'Product Name / Description', required: true },
    { key: 'quantity', label: 'Quantity (Optional)', required: false },
    { key: 'timestamp', label: 'Order Date / Timestamp (Optional)', required: false },
  ],
  retail: [
    { key: 'transaction_id', label: 'Invoice / Order ID', required: true },
    { key: 'product_name', label: 'Product Description / Name', required: true },
    { key: 'quantity', label: 'Quantity Sold', required: true },
    { key: 'price', label: 'Unit Price', required: true },
    { key: 'timestamp', label: 'Invoice / Order Date', required: true },
  ],
  inventory: [
    { key: 'product_name', label: 'Product Name / SKU', required: true },
    { key: 'warehouse', label: 'Warehouse / Location', required: true },
    { key: 'stock', label: 'Current Stock Quantity', required: true },
    { key: 'reorder_level', label: 'Reorder Threshold Level', required: true },
  ],
};

export default function ColumnMapping() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [dataset, setDataset] = useState(null);
  const [mapping, setMapping] = useState({});
  const [minSupport, setMinSupport] = useState(0.01);
  const [minConfidence, setMinConfidence] = useState(0.2);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const init = async () => {
      try {
        const data = await datasetService.getDatasetPreview(id, 5);
        setDataset(data);
        const cols = data.columns || [];
        const fields = FIELD_DEFINITIONS[data.dataset_type] || FIELD_DEFINITIONS.transaction;
        const autoMap = {};
        fields.forEach(({ key }) => {
          const match = cols.find((c) => {
            const norm = c.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (key === 'transaction_id') return ['orderid', 'invoiceno', 'invoice', 'transactionid'].includes(norm);
            if (key === 'product_name') return ['productname', 'description', 'product', 'itemname'].includes(norm);
            if (key === 'quantity') return ['quantity', 'qty', 'unitssold'].includes(norm);
            if (key === 'price') return ['price', 'unitprice', 'amount'].includes(norm);
            if (key === 'timestamp') return ['invoicedate', 'orderdate', 'date', 'timestamp'].includes(norm);
            if (key === 'warehouse') return ['warehouse', 'location', 'store'].includes(norm);
            if (key === 'stock') return ['stock', 'onhand', 'inventory'].includes(norm);
            if (key === 'reorder_level') return ['reorderlevel', 'reorder', 'minstock'].includes(norm);
            return false;
          });
          if (match) autoMap[key] = match;
        });
        setMapping(autoMap);
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load dataset columns.');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [id]);

  const handleRunPipeline = async (e) => {
    e.preventDefault();
    setError('');
    const fields = FIELD_DEFINITIONS[dataset?.dataset_type] || FIELD_DEFINITIONS.transaction;
    for (const f of fields) {
      if (f.required && !mapping[f.key]) { setError(`Please select a CSV column for "${f.label}".`); return; }
    }
    setSubmitting(true);
    try {
      await datasetService.saveColumnMapping(id, { column_mapping: mapping });
      await datasetService.runAnalysis(id, { min_support: Number(minSupport), min_confidence: Number(minConfidence) });
      navigate('/datasets/history');
    } catch (err) {
      setError(err.response?.data?.detail || 'Validation failed or analysis could not be queued.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner message="Inspecting file headers..." />;

  const fields = FIELD_DEFINITIONS[dataset?.dataset_type] || FIELD_DEFINITIONS.transaction;
  const csvColumns = dataset?.columns || [];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Map Dataset Columns</h1>
        <p className="text-sm text-slate-500">Step 3 of 3 — Match your CSV/Excel headers to the platform&apos;s standard analytics fields</p>
      </div>
      <ErrorMessage message={error} />
      <form onSubmit={handleRunPipeline} className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="space-y-4">
          {fields.map((field) => (
            <div key={field.key} className="grid items-center gap-2 border-b border-slate-100 pb-4 sm:grid-cols-2">
              <div>
                <p className="text-sm font-semibold text-slate-800">{field.label} {field.required && <span className="text-red-500">*</span>}</p>
                <p className="text-xs text-slate-500">Internal key: {field.key}</p>
              </div>
              <select value={mapping[field.key] || ''} onChange={(e) => setMapping({ ...mapping, [field.key]: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none">
                <option value="">-- Select Column --</option>
                {csvColumns.map((col) => (<option key={col} value={col}>{col}</option>))}
              </select>
            </div>
          ))}
        </div>

        {dataset?.dataset_type !== 'inventory' && (
          <div className="rounded-lg bg-slate-50 p-4">
            <h3 className="text-sm font-bold text-slate-800">Apriori Threshold Parameters</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-600">Minimum Support (0.001 – 0.5)</label>
                <input type="number" step="0.001" min="0.001" max="0.5" value={minSupport} onChange={(e) => setMinSupport(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Minimum Confidence (0.05 – 1.0)</label>
                <input type="number" step="0.05" min="0.05" max="1.0" value={minConfidence} onChange={(e) => setMinConfidence(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            <Play className="h-4 w-4" />
            {submitting ? 'Starting ML Pipeline...' : 'Save Mapping & Run Analysis'}
          </button>
        </div>
      </form>
    </div>
  );
}
'@

# 9. DatasetHistory.jsx
Write-CodeFile "src/pages/datasets/DatasetHistory.jsx" @'
import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Upload } from 'lucide-react';
import datasetService from '../../services/datasetService';
import DataTable from '../../components/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatDate, formatNumber } from '../../utils/formatters';

export default function DatasetHistory() {
  const [analyses, setAnalyses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchHistory = useCallback(async () => {
    try {
      const data = await datasetService.listAnalyses();
      setAnalyses(data.analyses || data || []);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load analysis history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
    const timer = setInterval(() => { fetchHistory(); }, 4000);
    return () => clearInterval(timer);
  }, [fetchHistory]);

  const statusBadge = (status) => {
    const styles = {
      COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      PROCESSING: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
      FAILED: 'bg-red-50 text-red-700 border-red-200',
    };
    return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[status] || 'bg-slate-100 text-slate-700'}`}>{status}</span>;
  };

  const columns = [
    { header: 'Dataset', accessor: 'dataset_name' },
    { header: 'Type', accessor: 'dataset_type', render: (row) => <span className="uppercase">{row.dataset_type}</span> },
    {
      header: 'Status',
      accessor: 'status',
      render: (row) => (
        <div>
          {statusBadge(row.status)}
          {row.error_message && <p className="mt-1 max-w-xs truncate text-xs text-red-600" title={row.error_message}>{row.error_message}</p>}
        </div>
      ),
    },
    { header: 'Transactions', accessor: (row) => formatNumber(row.summary?.total_transactions || 0) },
    { header: 'Rules Found', accessor: (row) => formatNumber(row.summary?.association_rules_count || 0) },
    { header: 'Created At', accessor: (row) => formatDate(row.created_at) },
  ];

  if (loading) return <LoadingSpinner message="Loading processing history..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dataset &amp; Analysis History</h1>
          <p className="text-sm text-slate-500">Track Celery background job progress and historical ML runs</p>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={fetchHistory} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <Link to="/datasets/upload" className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
            <Upload className="h-4 w-4" /> Upload New
          </Link>
        </div>
      </div>
      <ErrorMessage message={error} onRetry={fetchHistory} />
      <DataTable columns={columns} data={analyses} searchPlaceholder="Filter by dataset or status..." emptyMessage="No analysis jobs found. Upload a dataset to start." />
    </div>
  );
}
'@

# 10. BundleRecommendations.jsx
Write-CodeFile "src/pages/recommendations/BundleRecommendations.jsx" @'
import React, { useEffect, useState } from 'react';
import { Sparkles, ArrowRight } from 'lucide-react';
import recommendationService from '../../services/recommendationService';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatPercent } from '../../utils/formatters';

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

  if (loading) return <LoadingSpinner message="Generating product bundle cards..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Product Bundle Recommendations</h1>
          <p className="text-sm text-slate-500">Actionable cross-sell combos ranked by lift propensity score</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">Minimum Lift:</label>
          <select value={minLift} onChange={(e) => setMinLift(Number(e.target.value))} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm">
            <option value={1.0}>1.0x (All Positive)</option>
            <option value={1.5}>1.5x (Strong)</option>
            <option value={2.0}>2.0x (Very Strong)</option>
            <option value={3.0}>3.0x+ (High Affinity)</option>
          </select>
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

# 11. AssociationRules.jsx
Write-CodeFile "src/pages/recommendations/AssociationRules.jsx" @'
import React, { useEffect, useState } from 'react';
import recommendationService from '../../services/recommendationService';
import DataTable from '../../components/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatPercent } from '../../utils/formatters';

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
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Apriori Association Rules</h1>
        <p className="text-sm text-slate-500">Complete table of frequent itemset rules with support, confidence, and lift</p>
      </div>
      <ErrorMessage message={error} />
      <DataTable columns={columns} data={rules} searchPlaceholder="Search product names in rules..." emptyMessage="No association rules available yet." />
    </div>
  );
}
'@

# 12. RevenueAnalytics.jsx
Write-CodeFile "src/pages/analytics/RevenueAnalytics.jsx" @'
import React, { useEffect, useState } from 'react';
import { DollarSign, ShoppingCart, Award } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import analyticsService from '../../services/analyticsService';
import StatCard from '../../components/StatCard';
import DataTable from '../../components/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatCurrency } from '../../utils/formatters';

export default function RevenueAnalytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const res = await analyticsService.getRevenueAnalytics();
        setData(res);
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load revenue analytics.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) return <LoadingSpinner message="Computing revenue analytics..." />;

  const currency = data?.currency || 'USD';
  const monthly = data?.monthly_revenue || [];
  const topProducts = data?.top_revenue_products || [];

  const columns = [
    { header: 'Product Description', accessor: 'product_name' },
    { header: 'Total Revenue', accessor: 'revenue', render: (row) => <span className="font-semibold text-emerald-700">{formatCurrency(row.revenue, currency)}</span> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Revenue Analytics</h1>
        <p className="text-sm text-slate-500">Calculated dynamically from uploaded retail prices and quantities ({currency})</p>
      </div>
      <ErrorMessage message={error} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard title="Total Retail Revenue" value={formatCurrency(data?.total_revenue || 0, currency)} icon={DollarSign} accent="emerald" />
        <StatCard title="Average Order Value" value={formatCurrency(data?.average_order_value || 0, currency)} icon={ShoppingCart} accent="indigo" />
        <StatCard title="Top Earning Product" value={topProducts[0]?.product_name || 'N/A'} subtitle={topProducts[0] ? formatCurrency(topProducts[0].revenue, currency) : ''} icon={Award} accent="amber" />
      </div>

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
'@

# 13. SeasonalAnalysis.jsx
Write-CodeFile "src/pages/analytics/SeasonalAnalysis.jsx" @'
import React, { useEffect, useState } from 'react';
import { CalendarRange, Sun } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import analyticsService from '../../services/analyticsService';
import StatCard from '../../components/StatCard';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatCurrency, formatNumber } from '../../utils/formatters';

export default function SeasonalAnalysis() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const res = await analyticsService.getSeasonalAnalytics();
        setData(res);
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load seasonal analysis.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) return <LoadingSpinner message="Analyzing seasonal demand cycles..." />;

  const currency = data?.currency || 'USD';
  const monthly = data?.monthly_demand || [];
  const seasonal = data?.seasonal_demand || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Seasonal &amp; Monthly Demand Analysis</h1>
        <p className="text-sm text-slate-500">Identify peak selling months and seasonal volume patterns</p>
      </div>
      <ErrorMessage message={error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard title="Highest Demand Month" value={data?.highest_demand_month || 'N/A'} subtitle="Peak unit volume & revenue month" icon={CalendarRange} accent="indigo" />
        <StatCard title="Highest Revenue Season" value={data?.highest_revenue_season || 'N/A'} subtitle="Top performing meteorological quarter" icon={Sun} accent="amber" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="mb-4 text-base font-bold text-slate-900">Monthly Quantity Sold</h2>
          {monthly.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">No monthly data available.</p>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthly}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(val) => formatNumber(val)} />
                  <Legend />
                  <Bar dataKey="total_quantity" name="Units Sold" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="mb-4 text-base font-bold text-slate-900">Revenue by Season</h2>
          {seasonal.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">No seasonal data available.</p>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={seasonal}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="season" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(val) => formatCurrency(val, currency)} />
                  <Legend />
                  <Bar dataKey="total_revenue" name="Seasonal Revenue" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
'@

# 14. DemandAnalysis.jsx
Write-CodeFile "src/pages/analytics/DemandAnalysis.jsx" @'
import React, { useEffect, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import analyticsService from '../../services/analyticsService';
import DataTable from '../../components/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatNumber } from '../../utils/formatters';

export default function DemandAnalysis() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const res = await analyticsService.getDashboardOverview();
        setOverview(res);
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load demand analysis.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) return <LoadingSpinner message="Analyzing product popularity & order cadence..." />;

  const topProducts = overview?.top_products || [];
  const ordersByHour = overview?.orders_by_hour || [];

  const columns = [
    { header: 'Product Name', accessor: 'product_name' },
    { header: 'Purchase Frequency', accessor: 'purchase_count', render: (row) => <span className="font-semibold text-indigo-700">{formatNumber(row.purchase_count)} orders</span> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Product Popularity &amp; Demand Analysis</h1>
        <p className="text-sm text-slate-500">Most frequently purchased items and hourly customer ordering patterns</p>
      </div>
      <ErrorMessage message={error} />

      {ordersByHour.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="mb-4 text-base font-bold text-slate-900">Order Volume by Hour of Day</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ordersByHour}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="hour" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => formatNumber(val)} />
                <Bar dataKey="order_count" name="Orders" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div>
        <h2 className="mb-3 text-base font-bold text-slate-900">Most Purchased Products</h2>
        <DataTable columns={columns} data={topProducts} searchPlaceholder="Search product popularity..." emptyMessage="No product demand records available yet." />
      </div>
    </div>
  );
}
'@

# 15. Inventory.jsx
Write-CodeFile "src/pages/inventory/Inventory.jsx" @'
import React, { useEffect, useState } from 'react';
import { Warehouse, CheckCircle2, AlertTriangle } from 'lucide-react';
import api from '../../services/api';
import StatCard from '../../components/StatCard';
import DataTable from '../../components/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatNumber } from '../../utils/formatters';

export default function Inventory() {
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({ total: 0, available: 0, reorder_required: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadInventory = async () => {
      try {
        const { data } = await api.get('/inventory');
        setItems(data.items || []);
        setSummary(data.summary || { total: 0, available: 0, reorder_required: 0 });
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load inventory records.');
      } finally {
        setLoading(false);
      }
    };
    loadInventory();
  }, []);

  const columns = [
    { header: 'Product', accessor: 'product_name' },
    { header: 'Warehouse', accessor: 'warehouse' },
    { header: 'Current Stock', accessor: (row) => formatNumber(row.stock) },
    { header: 'Reorder Level', accessor: (row) => formatNumber(row.reorder_level) },
    {
      header: 'Status',
      accessor: 'status',
      render: (row) => (
        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${row.status === 'Reorder Required' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
          {row.status}
        </span>
      ),
    },
  ];

  if (loading) return <LoadingSpinner message="Loading warehouse inventory..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Inventory Management</h1>
        <p className="text-sm text-slate-500">Real warehouse stock levels from your uploaded inventory datasets</p>
      </div>
      <ErrorMessage message={error} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard title="Total Inventory SKUs" value={formatNumber(summary.total)} icon={Warehouse} accent="indigo" />
        <StatCard title="Available Stock" value={formatNumber(summary.available)} icon={CheckCircle2} accent="emerald" />
        <StatCard title="Reorder Required" value={formatNumber(summary.reorder_required)} icon={AlertTriangle} accent="rose" />
      </div>
      <DataTable columns={columns} data={items} searchPlaceholder="Search product or warehouse..." emptyMessage="No inventory dataset uploaded yet. Upload an inventory CSV to monitor stock." />
    </div>
  );
}
'@

# 16. ReorderManagement.jsx
Write-CodeFile "src/pages/inventory/ReorderManagement.jsx" @'
import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import api from '../../services/api';
import DataTable from '../../components/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatNumber } from '../../utils/formatters';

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
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reorder Management</h1>
          <p className="text-sm text-slate-500">Products at or below their reorder level requiring immediate replenishment</p>
        </div>
      </div>
      <ErrorMessage message={error} />
      <DataTable columns={columns} data={items} searchPlaceholder="Filter low-stock items..." emptyMessage="All monitored products are currently above their reorder levels." />
    </div>
  );
}
'@

Write-Host "All 16 page files populated successfully!" -ForegroundColor Green