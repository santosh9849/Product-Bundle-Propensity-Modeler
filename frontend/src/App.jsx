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
import ConsumerDashboard from './pages/ConsumerDashboard';
import AlgorithmComparison from './pages/AlgorithmComparison';
import AiAgent from './pages/AiAgent';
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
        <Route path="/agent" element={<AiAgent />} />
        <Route path="/consumer" element={<ConsumerDashboard />} />
        <Route path="/algorithms/comparison" element={<AlgorithmComparison />} />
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
