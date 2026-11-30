cd "C:\Product Bundle Propensity Modeler\frontend"

$scriptContent = @'
function Write-Utf8NoBom {
    param([string]$RelPath, [string]$Content)
    $fullPath = Join-Path (Get-Location) $RelPath
    $dir = Split-Path $fullPath -Parent
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    [System.IO.File]::WriteAllText($fullPath, $Content, [System.Text.UTF8Encoding]::new($false))
}

$mojibakeDash = ([char]0x00E2) + ([char]0x20AC) + ([char]0x201D)
$emDash = [char]0x2014

Get-ChildItem -Path "src" -Recurse -Include *.js,*.jsx | ForEach-Object {
    $text = [System.IO.File]::ReadAllText($_.FullName)
    $updated = $text.Replace($mojibakeDash, $emDash)
    $updated = $updated.Replace('Track Celery background job progress and historical ML runs', 'Track background analysis job progress and historical ML runs')
    if ($updated -ne $text) {
        [System.IO.File]::WriteAllText($_.FullName, $updated, [System.Text.UTF8Encoding]::new($false))
        Write-Host "Cleaned text in $($_.Name)" -ForegroundColor Cyan
    }
}

Write-Utf8NoBom "src\utils\exportCsv.js" @'
export function downloadCsv(filename, rows) {
  if (!rows || rows.length === 0) return;

  const headers = Object.keys(rows[0]);
  const escapeCell = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes('"') || str.includes(',') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvLines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ];

  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
'@

Write-Utf8NoBom "src\services\adminService.js" @'
import api from './api';

const adminService = {
  async getStats() {
    const { data } = await api.get('/admin/stats');
    return data;
  },
  async getUsers() {
    const { data } = await api.get('/admin/users');
    return data;
  },
  async toggleUserStatus(userId, isActive) {
    const { data } = await api.patch(`/admin/users/${userId}/status`, { is_active: isActive });
    return data;
  },
  async getAuditLogs() {
    const { data } = await api.get('/admin/audit-logs');
    return data;
  },
};

export default adminService;
'@

Write-Utf8NoBom "src\pages\admin\AdminOverview.jsx" @'
import React, { useEffect, useState } from 'react';
import { Users, Database, Cpu, ShieldCheck } from 'lucide-react';
import adminService from '../../services/adminService';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';

export default function AdminOverview() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    adminService
      .getStats()
      .then((data) => {
        if (active) setStats(data);
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.detail || 'Failed to load system metrics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingSpinner message="Loading platform metrics..." />;

  const cards = [
    { label: 'Total Users', value: stats?.total_users ?? 0, icon: Users, color: 'text-indigo-600 bg-indigo-50' },
    { label: 'Active Accounts', value: stats?.active_users ?? 0, icon: ShieldCheck, color: 'text-emerald-600 bg-emerald-50' },
    { label: 'Uploaded Datasets', value: stats?.total_datasets ?? 0, icon: Database, color: 'text-amber-600 bg-amber-50' },
    { label: 'Completed ML Jobs', value: stats?.completed_jobs ?? stats?.total_jobs ?? 0, icon: Cpu, color: 'text-sky-600 bg-sky-50' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin Console Overview</h1>
        <p className="mt-1 text-sm text-slate-500">Multi-tenant system usage, active accounts, and processing telemetry</p>
      </div>

      <ErrorMessage message={error} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">{label}</span>
              <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${color}`}>
                <Icon className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">{value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
'@

Write-Utf8NoBom "src\pages\admin\AdminUsers.jsx" @'
import React, { useEffect, useState } from 'react';
import adminService from '../../services/adminService';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminService.getUsers();
      setUsers(Array.isArray(data) ? data : data?.users || []);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load user directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleToggle = async (u) => {
    try {
      await adminService.toggleUserStatus(u.id || u._id, !u.is_active);
      await loadUsers();
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to update user status.');
    }
  };

  if (loading) return <LoadingSpinner message="Loading user accounts..." />;

  const filtered = users.filter((u) =>
    `${u.full_name || ''} ${u.email || ''} ${u.business_name || ''}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">User Management</h1>
        <p className="mt-1 text-sm text-slate-500">Manage tenant accounts, roles, and access status</p>
      </div>

      <ErrorMessage message={error} />

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, email, or store..."
            className="w-full max-w-sm rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <span className="text-xs font-medium text-slate-500">Showing {filtered.length} of {users.length} users</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((u) => (
                <tr key={u.id || u._id || u.email}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{u.full_name}</div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{u.business_name || '-'}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 uppercase">
                      {u.role || 'customer'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        u.is_active !== false ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {u.is_active !== false ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggle(u)}
                      className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {u.is_active !== false ? 'Suspend' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No user accounts matched your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
'@

Write-Utf8NoBom "src\pages\admin\AdminAuditLogs.jsx" @'
import React, { useEffect, useState } from 'react';
import adminService from '../../services/adminService';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';

export default function AdminAuditLogs() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    adminService
      .getAuditLogs()
      .then((data) => setLogs(Array.isArray(data) ? data : data?.logs || []))
      .catch((err) => setError(err.response?.data?.detail || 'Failed to load audit logs.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner message="Loading audit logs..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Security & Activity Audit Logs</h1>
        <p className="mt-1 text-sm text-slate-500">Chronological trail of authentication, dataset uploads, and admin actions</p>
      </div>

      <ErrorMessage message={error} />

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((log, idx) => (
              <tr key={log.id || log._id || idx}>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {log.timestamp || log.created_at ? new Date(log.timestamp || log.created_at).toLocaleString() : '-'}
                </td>
                <td className="px-4 py-3 font-medium text-slate-900">{log.action || log.event}</td>
                <td className="px-4 py-3 text-slate-600">{log.user_email || log.actor_id || 'System'}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{log.details || log.description || '-'}</td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                  No audit events recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
'@

Write-Utf8NoBom "src\App.jsx" @'
import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from './layouts/MainLayout';
import AdminLayout from './layouts/AdminLayout';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';

import LandingPage from './pages/LandingPage';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Profile from './pages/Profile';

import DatasetUpload from './pages/datasets/DatasetUpload';
import DatasetPreview from './pages/datasets/DatasetPreview';
import ColumnMapping from './pages/datasets/ColumnMapping';
import DatasetHistory from './pages/datasets/DatasetHistory';

import BundleRecommendations from './pages/recommendations/BundleRecommendations';
import AssociationRules from './pages/recommendations/AssociationRules';

import RevenueAnalytics from './pages/analytics/RevenueAnalytics';
import SeasonalAnalysis from './pages/analytics/SeasonalAnalysis';
import DemandAnalysis from './pages/analytics/DemandAnalysis';

import Inventory from './pages/inventory/Inventory';
import ReorderManagement from './pages/inventory/ReorderManagement';

import AdminOverview from './pages/admin/AdminOverview';
import AdminUsers from './pages/admin/AdminUsers';
import AdminAuditLogs from './pages/admin/AdminAuditLogs';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/datasets/upload" element={<DatasetUpload />} />
        <Route path="/datasets/:id/preview" element={<DatasetPreview />} />
        <Route path="/datasets/:id/map" element={<ColumnMapping />} />
        <Route path="/datasets/history" element={<DatasetHistory />} />
        <Route path="/analyses" element={<DatasetHistory />} />
        <Route path="/recommendations/bundles" element={<BundleRecommendations />} />
        <Route path="/recommendations/rules" element={<AssociationRules />} />
        <Route path="/analytics/revenue" element={<RevenueAnalytics />} />
        <Route path="/analytics/seasonal" element={<SeasonalAnalysis />} />
        <Route path="/analytics/demand" element={<DemandAnalysis />} />
        <Route path="/inventory" element={<Inventory />} />
        <Route path="/inventory/reorder" element={<ReorderManagement />} />
      </Route>

      <Route
        path="/admin"
        element={
          <AdminRoute>
            <AdminLayout />
          </AdminRoute>
        }
      >
        <Route index element={<AdminOverview />} />
        <Route path="users" element={<AdminUsers />} />
        <Route path="audit-logs" element={<AdminAuditLogs />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
'@

Write-Host "UI text polish, CSV export helper, and Admin Console routes applied!" -ForegroundColor Green
'@

[System.IO.File]::WriteAllText(
    "C:\Product Bundle Propensity Modeler\frontend\finish_project.ps1",
    $scriptContent,
    [System.Text.UTF8Encoding]::new($false)
)

powershell -ExecutionPolicy Bypass -File .\finish_project.ps1