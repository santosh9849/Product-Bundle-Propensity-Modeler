function Write-Utf8NoBom {
    param([string]$RelPath, [string]$Content)
    $fullPath = Join-Path (Get-Location) $RelPath
    $dir = Split-Path $fullPath -Parent
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    [System.IO.File]::WriteAllText($fullPath, $Content, [System.Text.UTF8Encoding]::new($false))
}

Write-Utf8NoBom "src\context\AuthContext.jsx" @'
import React, { createContext, useState, useEffect, useCallback } from 'react';
import authService from '../services/authService';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem('user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('access_token') || null);
  const [loading, setLoading] = useState(true);

  const fetchMe = useCallback(async () => {
    const savedToken = localStorage.getItem('access_token');
    if (!savedToken) {
      setLoading(false);
      return;
    }
    try {
      const me = await authService.getMe();
      setUser(me);
      localStorage.setItem('user', JSON.stringify(me));
    } catch {
      localStorage.removeItem('access_token');
      localStorage.removeItem('user');
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  const login = async (credentials) => {
    const payload =
      typeof credentials === 'string'
        ? { email: credentials, password: arguments[1] }
        : credentials;
    const data = await authService.login(payload);
    localStorage.setItem('access_token', data.access_token);
    localStorage.setItem('user', JSON.stringify(data.user));
    setToken(data.access_token);
    setUser(data.user);
    return data.user;
  };

  const register = async (formPayload) => {
    const data = await authService.register(formPayload);
    localStorage.setItem('access_token', data.access_token);
    localStorage.setItem('user', JSON.stringify(data.user));
    setToken(data.access_token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        isAdmin: user?.role === 'admin',
        login,
        register,
        logout,
        refreshUser: fetchMe,
      }}
    >
      {children}
    </AuthContext.Provider>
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
        <Route index element={<Dashboard />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
'@

Write-Host "Wired existing pages and AuthContext cleanly!" -ForegroundColor Green