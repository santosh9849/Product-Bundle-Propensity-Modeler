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

  const columns = [
    { header: 'Product', accessor: 'product_name' },
    { header: 'Warehouse', accessor: 'warehouse' },
    { header: 'Current Stock', accessor: (row) => formatNumber(row.stock) },
    { header: 'Reorder Level', accessor: (row) => formatNumber(row.reorder_level) },
    {
      header: 'Status',
      accessor: 'status',
      render: (row) => (
        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${row.status === 'Reorder Required' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
          {row.status}
        </span>
      ),
    },
  ];

  if (loading) return <LoadingSpinner message="Loading warehouse inventory..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Inventory Management</h1>
        <p className="text-sm text-slate-500">Real warehouse stock levels from your uploaded inventory datasets</p>
      </div>
      <ErrorMessage message={error} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard title="Total Inventory SKUs" value={formatNumber(summary.total)} icon={Warehouse} accent="indigo" />
        <StatCard title="Available Stock" value={formatNumber(summary.available)} icon={CheckCircle2} accent="emerald" />
        <StatCard title="Reorder Required" value={formatNumber(summary.reorder_required)} icon={AlertTriangle} accent="rose" />
      </div>
      <DataTable columns={columns} data={items} searchPlaceholder="Search product or warehouse..." emptyMessage="No inventory dataset uploaded yet. Upload an inventory CSV to monitor stock." />
    </div>
  );
}