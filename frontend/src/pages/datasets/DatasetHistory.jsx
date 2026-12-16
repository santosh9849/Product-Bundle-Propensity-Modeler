import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Upload, Trash2, History } from 'lucide-react';
import datasetService from '../../services/datasetService';
import DataTable from '../../components/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatDate, formatNumber } from '../../utils/formatters';

export default function DatasetHistory() {
  const [analyses, setAnalyses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState('');
  const [error, setError] = useState('');

  const fetchHistory = useCallback(async () => {
    try {
      const data = await datasetService.listAnalyses();
      setAnalyses(data.analyses || data || []);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load analysis history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
    const timer = setInterval(() => {
      fetchHistory();
    }, 4000);
    return () => clearInterval(timer);
  }, [fetchHistory]);

  const handleDelete = async (row) => {
    const targetId = row.dataset_id || row.id || row._id;
    if (!targetId) {
      setError('Missing dataset ID for this record.');
      return;
    }
    const label = row.dataset_name || targetId;
    if (!window.confirm(`Delete dataset "${label}" and its analysis results?`)) return;

    setDeletingId(targetId);
    setError('');
    try {
      await datasetService.deleteDataset(targetId);
      await fetchHistory();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to delete dataset.');
    } finally {
      setDeletingId('');
    }
  };

  const statusBadge = (status) => {
    const styles = {
      COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      PROCESSING: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
      FAILED: 'bg-red-50 text-red-700 border-red-200',
    };
    return (
      <span
        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
          styles[status] || 'bg-slate-100 text-slate-700'
        }`}
      >
        {status}
      </span>
    );
  };

  const columns = [
    { header: 'Dataset', accessor: 'dataset_name' },
    {
      header: 'Type',
      accessor: 'dataset_type',
      render: (row) => <span className="uppercase">{row.dataset_type}</span>,
    },
    {
      header: 'Status',
      accessor: 'status',
      render: (row) => (
        <div>
          {statusBadge(row.status)}
          {row.error_message && (
            <p
              className="mt-1 max-w-xs truncate text-xs text-red-600"
              title={row.error_message}
            >
              {row.error_message}
            </p>
          )}
        </div>
      ),
    },
    {
      header: 'Transactions',
      accessor: (row) => formatNumber(row.summary?.total_transactions || 0),
    },
    {
      header: 'Rules Found',
      accessor: (row) => formatNumber(row.summary?.association_rules_count || 0),
    },
    { header: 'Created At', accessor: (row) => formatDate(row.created_at) },
    {
      header: 'Actions',
      accessor: (row) => row.dataset_id || row.id || row._id,
      render: (row) => {
        const targetId = row.dataset_id || row.id || row._id;
        const busy = deletingId === targetId;
        return (
          <button
            type="button"
            disabled={busy || !targetId}
            onClick={() => handleDelete(row)}
            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" /> {busy ? 'Deleting...' : 'Delete'}
          </button>
        );
      },
    },
  ];

  if (loading) return <LoadingSpinner message="Loading processing history..." />;

  return (
    <main className="bp-page-shell">
      <header className="bp-hero-banner flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="bp-badge-accent">
            <History className="h-3.5 w-3.5" /> Pipeline Runs ({analyses.length})
          </span>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
            Dataset &amp; Analysis History
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track analysis job status, association rule counts, and stored datasets
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={fetchHistory} className="bp-btn-secondary">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <Link to="/datasets/upload" className="bp-btn-primary">
            <Upload className="h-4 w-4" /> Upload New
          </Link>
        </div>
      </header>

      <ErrorMessage message={error} onRetry={fetchHistory} />

      <DataTable
        columns={columns}
        data={analyses}
        searchPlaceholder="Filter by dataset or status..."
        emptyMessage="No analysis jobs found. Upload a dataset to start."
      />
    </main>
  );
}
