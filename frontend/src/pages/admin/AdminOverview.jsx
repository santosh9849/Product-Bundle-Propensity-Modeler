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
        if (active)
          setError(err.response?.data?.detail || 'Failed to load system metrics.');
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
    {
      label: 'Total Users',
      value: stats?.total_users ?? 0,
      icon: Users,
      color: 'text-indigo-700 bg-indigo-50',
    },
    {
      label: 'Active Accounts',
      value: stats?.active_users ?? 0,
      icon: ShieldCheck,
      color: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Uploaded Datasets',
      value: stats?.total_datasets ?? 0,
      icon: Database,
      color: 'text-amber-700 bg-amber-50',
    },
    {
      label: 'Completed ML Jobs',
      value: stats?.completed_jobs ?? stats?.total_jobs ?? 0,
      icon: Cpu,
      color: 'text-sky-700 bg-sky-50',
    },
  ];

  return (
    <main className="bp-page-shell">
      <header className="bp-hero-banner">
        <span className="bp-badge-accent">
          <ShieldCheck className="h-3.5 w-3.5" /> System Administration
        </span>
        <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
          Admin Console Overview
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Multi-tenant system usage, active accounts, and processing telemetry
        </p>
      </header>

      <ErrorMessage message={error} />

      <div className="owner-kpi-grid">
        {cards.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bp-panel">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">{label}</span>
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-lg ${color}`}
              >
                <Icon className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">{value}</p>
          </div>
        ))}
      </div>
    </main>
  );
}
