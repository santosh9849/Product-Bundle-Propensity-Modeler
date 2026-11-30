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