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