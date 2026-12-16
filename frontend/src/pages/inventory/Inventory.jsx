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
  const [onlyReorder, setOnlyReorder] = useState(false);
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

  const visibleItems = onlyReorder
    ? items.filter((row) => row.status === 'Reorder Required')
    : items;

  const columns = [
    { header: 'Product', accessor: 'product_name' },
    { header: 'Warehouse', accessor: 'warehouse' },
    { header: 'Current Stock', accessor: (row) => formatNumber(row.stock) },
    { header: 'Reorder Level', accessor: (row) => formatNumber(row.reorder_level) },
    {
      header: 'Status',
      accessor: 'status',
      render: (row) => (
        <span
          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            row.status === 'Reorder Required'
              ? 'bg-red-50 text-red-700'
              : 'bg-emerald-50 text-emerald-700'
          }`}
        >
          {row.status}
        </span>
      ),
    },
  ];

  if (loading) return <LoadingSpinner message="Loading warehouse inventory..." />;

  return (
    <main className="bp-page-shell">
      <header className="bp-hero-banner flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="bp-badge-accent">
            <Warehouse className="h-3.5 w-3.5" /> Stock &amp; Replenishment
          </span>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
            Inventory Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Warehouse stock levels and reorder thresholds from uploaded inventory datasets
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyReorder((prev) => !prev)}
            className={onlyReorder ? 'bp-btn-primary' : 'bp-btn-secondary'}
          >
            <AlertTriangle className="h-4 w-4" />
            {onlyReorder ? 'Showing Reorder Only' : 'Filter Reorder Alerts'}
          </button>
        </div>
      </header>

      <ErrorMessage message={error} />

      <section aria-label="Inventory summary KPIs" className="owner-kpi-grid-3">
        <StatCard
          title="Total Inventory SKUs"
          value={formatNumber(summary.total)}
          icon={Warehouse}
          accent="indigo"
        />
        <StatCard
          title="Available Stock"
          value={formatNumber(summary.available)}
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Reorder Required"
          value={formatNumber(summary.reorder_required)}
          icon={AlertTriangle}
          accent="rose"
        />
      </section>

      <section className="space-y-3">
        <DataTable
          columns={columns}
          data={visibleItems}
          searchPlaceholder="Search product or warehouse..."
          emptyMessage={
            onlyReorder
              ? 'No items currently require reordering.'
              : 'No inventory dataset uploaded yet. Upload an inventory CSV to monitor stock.'
          }
        />
      </section>
    </main>
  );
}
