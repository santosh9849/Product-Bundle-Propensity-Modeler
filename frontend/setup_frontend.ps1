$folders = @(
    "src/utils",
    "src/hooks",
    "src/components",
    "src/context",
    "src/services",
    "src/layouts",
    "src/pages/datasets",
    "src/pages/recommendations",
    "src/pages/analytics",
    "src/pages/inventory"
)

foreach ($f in $folders) {
    New-Item -ItemType Directory -Force -Path $f | Out-Null
}

function Write-CodeFile {
    param([string]$Path, [string]$Content)
    [System.IO.File]::WriteAllText((Join-Path (Get-Location) $Path), $Content, [System.Text.UTF8Encoding]::new($false))
}

Write-CodeFile "src/index.css" @'
@import "tailwindcss";

@layer base {
  body {
    font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    background-color: #f8fafc;
    color: #0f172a;
  }
}
'@

Write-CodeFile "src/main.jsx" @'
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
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

Write-CodeFile "src/utils/formatters.js" @'
const CURRENCY_SYMBOLS = { USD: '$', GBP: '£', EUR: '€', INR: '₹', CAD: 'CA$', AUD: 'A$' };

export function formatCurrency(amount, currencyCode = 'USD') {
  const num = Number(amount) || 0;
  const symbol = CURRENCY_SYMBOLS[currencyCode?.toUpperCase()] || `${currencyCode || '$'} `;
  return `${symbol}${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatNumber(value) {
  return (Number(value) || 0).toLocaleString('en-US');
}

export function formatPercent(value, decimals = 2) {
  return `${((Number(value) || 0) * 100).toFixed(decimals)}%`;
}

export function formatDate(dateString) {
  if (!dateString) return '—';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatFileSize(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(2)} ${units[i]}`;
}
'@

Write-CodeFile "src/hooks/useAuth.js" @'
import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
'@

Write-CodeFile "src/services/api.js" @'
import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('access_token');
      if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
'@

Write-CodeFile "src/services/authService.js" @'
import api from './api';

const authService = {
  async register(payload) { const { data } = await api.post('/auth/register', payload); return data; },
  async login(credentials) { const { data } = await api.post('/auth/login', credentials); return data; },
  async getMe() { const { data } = await api.get('/auth/me'); return data; },
  async updateProfile(payload) { const { data } = await api.put('/users/profile', payload); return data; },
  async changePassword(payload) { const { data } = await api.put('/users/password', payload); return data; },
};

export default authService;
'@

Write-CodeFile "src/services/datasetService.js" @'
import api from './api';

const datasetService = {
  async uploadDataset(formData) {
    const { data } = await api.post('/datasets/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
    return data;
  },
  async listDatasets() { const { data } = await api.get('/datasets'); return data; },
  async getDatasetPreview(datasetId, limit = 20) { const { data } = await api.get(`/datasets/${datasetId}/preview`, { params: { limit } }); return data; },
  async saveColumnMapping(datasetId, mappingPayload) { const { data } = await api.post(`/datasets/${datasetId}/map-columns`, mappingPayload); return data; },
  async runAnalysis(datasetId, params) { const { data } = await api.post(`/datasets/${datasetId}/analyze`, params); return data; },
  async listAnalyses() { const { data } = await api.get('/analyses'); return data; },
  async getAnalysisStatus(analysisId) { const { data } = await api.get(`/analyses/${analysisId}`); return data; },
  async deleteDataset(datasetId) { const { data } = await api.delete(`/datasets/${datasetId}`); return data; },
};

export default datasetService;
'@

Write-CodeFile "src/services/recommendationService.js" @'
import api from './api';

const recommendationService = {
  async getBundles(params = {}) { const { data } = await api.get('/recommendations/bundles', { params }); return data; },
  async getAssociationRules(params = {}) { const { data } = await api.get('/recommendations/rules', { params }); return data; },
};

export default recommendationService;
'@

Write-CodeFile "src/services/analyticsService.js" @'
import api from './api';

const analyticsService = {
  async getDashboardOverview(datasetId) { const { data } = await api.get('/dashboard/overview', { params: datasetId ? { dataset_id: datasetId } : {} }); return data; },
  async getRevenueAnalytics(datasetId) { const { data } = await api.get('/revenue', { params: datasetId ? { dataset_id: datasetId } : {} }); return data; },
  async getSeasonalAnalytics(datasetId) { const { data } = await api.get('/seasonal', { params: datasetId ? { dataset_id: datasetId } : {} }); return data; },
};

export default analyticsService;
'@

Write-CodeFile "src/context/AuthContext.jsx" @'
import React, { createContext, useState, useEffect, useCallback } from 'react';
import authService from '../services/authService';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('access_token'));
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    localStorage.removeItem('access_token');
    setToken(null);
    setUser(null);
  }, []);

  const fetchCurrentUser = useCallback(async () => {
    const storedToken = localStorage.getItem('access_token');
    if (!storedToken) { setLoading(false); return; }
    try {
      const profile = await authService.getMe();
      setUser(profile);
    } catch {
      logout();
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => { fetchCurrentUser(); }, [fetchCurrentUser]);

  const login = async (credentials) => {
    const data = await authService.login(credentials);
    localStorage.setItem('access_token', data.access_token);
    setToken(data.access_token);
    const profile = data.user || (await authService.getMe());
    setUser(profile);
    return profile;
  };

  const register = async (payload) => {
    const data = await authService.register(payload);
    if (data.access_token) {
      localStorage.setItem('access_token', data.access_token);
      setToken(data.access_token);
      const profile = data.user || (await authService.getMe());
      setUser(profile);
    }
    return data;
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, isAuthenticated: Boolean(token && user), isAdmin: user?.role === 'admin', login, register, logout, refreshUser: fetchCurrentUser }}>
      {children}
    </AuthContext.Provider>
  );
}
'@

Write-CodeFile "src/components/LoadingSpinner.jsx" @'
import React from 'react';

export default function LoadingSpinner({ message = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-12">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
      <p className="mt-3 text-sm font-medium text-slate-600">{message}</p>
    </div>
  );
}
'@

Write-CodeFile "src/components/ErrorMessage.jsx" @'
import React from 'react';
import { AlertCircle } from 'lucide-react';

export default function ErrorMessage({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div className="flex-1">
          <p className="text-sm font-medium">{message}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="mt-2 text-xs font-semibold text-red-700 underline hover:text-red-900">
              Try again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
'@

Write-CodeFile "src/components/StatCard.jsx" @'
import React from 'react';

export default function StatCard({ title, value, subtitle, icon: Icon, accent = 'indigo' }) {
  const accentStyles = {
    indigo: 'bg-indigo-50 text-indigo-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    sky: 'bg-sky-50 text-sky-600',
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:shadow-md">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        {Icon && (
          <div className={`rounded-lg p-2.5 ${accentStyles[accent] || accentStyles.indigo}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
      <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
      {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
    </div>
  );
}
'@

Write-CodeFile "src/components/DataTable.jsx" @'
import React, { useState, useMemo } from 'react';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';

export default function DataTable({ columns, data = [], searchPlaceholder = 'Search records...', pageSize = 10, emptyMessage = 'No records found.' }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const filteredData = useMemo(() => {
    if (!searchTerm.trim()) return data;
    const term = searchTerm.toLowerCase();
    return data.filter((row) =>
      columns.some((col) => {
        const rawVal = typeof col.accessor === 'function' ? col.accessor(row) : row[col.accessor];
        return String(rawVal ?? '').toLowerCase().includes(term);
      })
    );
  }, [data, columns, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredData.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = filteredData.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-col justify-between gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
            placeholder={searchPlaceholder}
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
          />
        </div>
        <span className="text-xs font-medium text-slate-500">Showing {paginatedRows.length} of {filteredData.length} records</span>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold tracking-wider text-slate-600 uppercase">
            <tr>
              {columns.map((col) => (<th key={col.header} className="px-4 py-3">{col.header}</th>))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {paginatedRows.length === 0 ? (
              <tr><td colSpan={columns.length} className="px-4 py-8 text-center text-slate-500">{emptyMessage}</td></tr>
            ) : (
              paginatedRows.map((row, idx) => (
                <tr key={row.id || row._id || idx} className="hover:bg-slate-50">
                  {columns.map((col) => (
                    <td key={col.header} className="px-4 py-3 whitespace-nowrap text-slate-700">
                      {col.render ? col.render(row) : typeof col.accessor === 'function' ? col.accessor(row) : row[col.accessor]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <span>Page <strong>{safePage}</strong> of <strong>{totalPages}</strong></span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={safePage <= 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40">
              <ChevronLeft className="h-4 w-4" /> Prev
            </button>
            <button type="button" disabled={safePage >= totalPages} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40">
              Next <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
'@

Write-CodeFile "src/components/ProtectedRoute.jsx" @'
import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import LoadingSpinner from './LoadingSpinner';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingSpinner message="Verifying session..." />;
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}
'@

Write-CodeFile "src/components/Navbar.jsx" @'
import React from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, LogOut, User, Shield } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to={isAuthenticated ? '/dashboard' : '/'} className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white"><BarChart3 className="h-5 w-5" /></div>
          <span className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">BundlePropensity</span>
        </Link>
        <div className="flex items-center gap-3">
          {isAuthenticated ? (
            <>
              {isAdmin && (
                <Link to="/admin" className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100">
                  <Shield className="h-3.5 w-3.5" /> Admin
                </Link>
              )}
              <Link to="/profile" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
                <User className="h-4 w-4 text-slate-500" />
                <span className="hidden sm:inline">{user?.full_name || user?.email}</span>
              </Link>
              <button type="button" onClick={logout} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
                <LogOut className="h-4 w-4" /><span className="hidden sm:inline">Logout</span>
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Log in</Link>
              <Link to="/register" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">Get Started</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
'@

Write-CodeFile "src/components/Sidebar.jsx" @'
import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Upload, History, Sparkles, GitBranch, DollarSign, CalendarRange, TrendingUp, Warehouse, AlertTriangle, UserCircle } from 'lucide-react';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/datasets/upload', label: 'Upload Dataset', icon: Upload },
  { to: '/datasets/history', label: 'Dataset & Job History', icon: History },
  { to: '/recommendations/bundles', label: 'Bundle Recommendations', icon: Sparkles },
  { to: '/recommendations/rules', label: 'Association Rules', icon: GitBranch },
  { to: '/analytics/revenue', label: 'Revenue Analytics', icon: DollarSign },
  { to: '/analytics/seasonal', label: 'Seasonal Analysis', icon: CalendarRange },
  { to: '/analytics/demand', label: 'Demand Analysis', icon: TrendingUp },
  { to: '/inventory', label: 'Inventory', icon: Warehouse },
  { to: '/inventory/reorder', label: 'Reorder Management', icon: AlertTriangle },
  { to: '/profile', label: 'Profile', icon: UserCircle },
];

export default function Sidebar() {
  return (
    <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
      <nav className="flex flex-col gap-1 p-4">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
            <Icon className="h-4 w-4 shrink-0" />
            {label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
'@

Write-CodeFile "src/components/Footer.jsx" @'
import React from 'react';

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
      Product Bundle Propensity Modeler &copy; {new Date().getFullYear()} — Multi-Tenant Retail &amp; Market Basket Analytics
    </footer>
  );
}
'@

Write-CodeFile "src/layouts/MainLayout.jsx" @'
import React from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import Footer from '../components/Footer';

export default function MainLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <div className="mx-auto flex w-full max-w-7xl flex-1">
        <Sidebar />
        <main className="flex-1 p-4 sm:p-6 lg:p-8"><Outlet /></main>
      </div>
      <Footer />
    </div>
  );
}
'@

Write-Host "Core files written! Now run setup_pages.ps1 or verify empty files." -ForegroundColor Green