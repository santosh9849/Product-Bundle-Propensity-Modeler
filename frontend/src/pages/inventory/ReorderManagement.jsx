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
    { header: 'Current Stock', accessor: 'stock', render: (row) => <span className="font-bold text-red-600">{formatNumber(row.stock)}</span> },
    { header: 'Reorder Threshold', accessor: (row) => formatNumber(row.reorder_level) },
    { header: 'Recommended Restock Qty', accessor: 'recommended_order_qty', render: (row) => <span className="rounded-md bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">+{formatNumber(row.recommended_order_qty)} units</span> },
  ];

  if (loading) return <LoadingSpinner message="Checking low-stock thresholds..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Reorder Management</h1>
            <p className="text-sm text-slate-500">Products at or below their reorder level requiring immediate replenishment</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleExport}
          disabled={items.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>
      <ErrorMessage message={error} />
      <DataTable columns={columns} data={items} searchPlaceholder="Filter low-stock items..." emptyMessage="All monitored products are currently above their reorder levels." />
    </div>
  );
}