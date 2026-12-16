import React, { useEffect, useState } from 'react';
import { TrendingUp, Clock, Award } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import analyticsService from '../../services/analyticsService';
import StatCard from '../../components/StatCard';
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
  const peakHourEntry = [...ordersByHour].sort(
    (a, b) => (b?.order_count ?? 0) - (a?.order_count ?? 0)
  )[0];

  const columns = [
    { header: 'Product Name', accessor: 'product_name' },
    {
      header: 'Purchase Frequency',
      accessor: 'purchase_count',
      render: (row) => (
        <span className="font-semibold text-indigo-700">
          {formatNumber(row.purchase_count)} orders
        </span>
      ),
    },
  ];

  return (
    <main className="bp-page-shell">
      <header className="bp-hero-banner">
        <span className="bp-badge-accent">
          <TrendingUp className="h-3.5 w-3.5" /> Demand &amp; Cadence Insights
        </span>
        <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
          Product Popularity &amp; Demand Analysis
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Most frequently ordered catalog items and hourly transaction volume
        </p>
      </header>

      <ErrorMessage message={error} />

      <section aria-label="Demand highlights" className="owner-kpi-grid-3">
        <StatCard
          title="Most Ordered Item"
          value={topProducts[0]?.product_name || 'Not available'}
          subtitle={
            topProducts[0]
              ? `${formatNumber(topProducts[0].purchase_count)} orders`
              : 'No order frequency data'
          }
          icon={Award}
          accent="indigo"
        />
        <StatCard
          title="Peak Order Hour"
          value={peakHourEntry?.hour != null ? `${peakHourEntry.hour}:00` : 'Not available'}
          subtitle={
            peakHourEntry
              ? `${formatNumber(peakHourEntry.order_count)} orders in peak hour`
              : 'Hourly timestamp data required'
          }
          icon={Clock}
          accent="sky"
        />
        <StatCard
          title="Ranked Demand SKUs"
          value={formatNumber(topProducts.length)}
          subtitle="Products with recorded order counts"
          icon={TrendingUp}
          accent="emerald"
        />
      </section>

      {ordersByHour.length > 0 && (
        <section className="bp-panel">
          <h2 className="mb-4 text-base font-bold text-slate-900">Order Volume by Hour of Day</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ordersByHour}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="hour" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => formatNumber(val)} />
                <Bar
                  dataKey="order_count"
                  name="Orders"
                  fill="#1e3a8a"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">Most Purchased Products</h2>
        <DataTable
          columns={columns}
          data={topProducts}
          searchPlaceholder="Search product popularity..."
          emptyMessage="No product demand records available yet."
        />
      </section>
    </main>
  );
}
