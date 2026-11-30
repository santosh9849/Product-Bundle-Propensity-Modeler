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