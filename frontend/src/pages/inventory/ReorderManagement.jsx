import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import api from '../../services/api';
import DataTable from '../../components/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatNumber } from '../../utils/formatters';
import { downloadCsv } from '../../utils/exportCsv';

export default function ReorderManagement() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadReorders = async () => {
      try {
        const { data } = await api.get('/inventory/reorder');
        setItems(data.items || data || []);
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load reorder alerts.');
      } finally {
        setLoading(false);
      }
    };
    loadReorders();
  }, []);

  const handleExport = () => {
    const rows = items.map((row) => ({
      product_name: row.product_name,
      warehouse: row.warehouse,
      current_stock: row.stock,
      reorder_level: row.reorder_level,
      recommended_restock_qty: row.recommended_order_qty,
    }));
    downloadCsv('reorder_recommendations.csv', rows);
  };

  const columns = [
    { header: 'Product', accessor: 'product_name' },
    { header: 'Warehouse', accessor: 'warehouse' },
    {
      header: 'Current Stock',
      accessor: 'stock',
      render: (row) => (
        <span className="font-bold text-rose-700">{formatNumber(row.stock)}</span>
      ),
    },
    {
      header: 'Reorder Threshold',
      accessor: (row) => formatNumber(row.reorder_level),
    },
    {
      header: 'Recommended Restock Qty',
      accessor: 'recommended_order_qty',
      render: (row) => (
        <span className="rounded-md bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
          +{formatNumber(row.recommended_order_qty)} units
        </span>
      ),
    },
  ];

  if (loading) return <LoadingSpinner message="Checking low-stock thresholds..." />;

  return (
    <main className="bp-page-shell">
      <header className="bp-hero-banner flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="bp-badge-accent">
            <AlertTriangle className="h-3.5 w-3.5" /> {items.length} Replenishment Alerts
          </span>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
            Reorder Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Products at or below their reorder level requiring immediate replenishment
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          disabled={items.length === 0}
          className="bp-btn-secondary disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </header>

      <ErrorMessage message={error} />

      <DataTable
        columns={columns}
        data={items}
        searchPlaceholder="Filter low-stock items..."
        emptyMessage="All monitored products are currently above their reorder levels."
      />
    </main>
  );
}
