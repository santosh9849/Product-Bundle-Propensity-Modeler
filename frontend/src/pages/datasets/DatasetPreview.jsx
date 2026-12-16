import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowRight, Table } from 'lucide-react';
import datasetService from '../../services/datasetService';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatNumber, formatFileSize } from '../../utils/formatters';

export default function DatasetPreview() {
  const { id } = useParams();
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchPreview = async () => {
      setLoading(true);
      try {
        const data = await datasetService.getDatasetPreview(id, 15);
        setPreview(data);
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load dataset preview.');
      } finally {
        setLoading(false);
      }
    };
    fetchPreview();
  }, [id]);

  if (loading) return <LoadingSpinner message="Loading sample rows..." />;

  const columns = preview?.columns || [];
  const rows = preview?.rows || [];

  return (
    <main className="bp-page-shell">
      <header className="bp-hero-banner flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="bp-badge-accent">
            <Table className="h-3.5 w-3.5" /> Step 2 of 3 ? Preview
          </span>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
            Dataset Preview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Verify detected columns and sample rows before mapping fields
          </p>
        </div>
        <Link to={`/datasets/${id}/map`} className="bp-btn-primary">
          Proceed to Column Mapping <ArrowRight className="h-4 w-4" />
        </Link>
      </header>

      <ErrorMessage message={error} />

      {preview && (
        <>
          <div className="owner-kpi-grid">
            <div className="bp-panel p-4">
              <p className="text-xs font-medium text-slate-500">Filename</p>
              <p className="mt-1 truncate text-sm font-bold text-slate-900">
                {preview.original_filename}
              </p>
            </div>
            <div className="bp-panel p-4">
              <p className="text-xs font-medium text-slate-500">Category</p>
              <p className="mt-1 text-sm font-bold uppercase text-indigo-700">
                {preview.dataset_type}
              </p>
            </div>
            <div className="bp-panel p-4">
              <p className="text-xs font-medium text-slate-500">Total Rows</p>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {formatNumber(preview.row_count)}
              </p>
            </div>
            <div className="bp-panel p-4">
              <p className="text-xs font-medium text-slate-500">File Size</p>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {formatFileSize(preview.file_size_bytes)}
              </p>
            </div>
          </div>

          <div className="bp-panel overflow-x-auto p-0">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase text-slate-700">
                <tr>
                  {columns.map((col) => (
                    <th key={col} className="whitespace-nowrap px-4 py-3">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50">
                    {columns.map((col) => (
                      <td
                        key={col}
                        className="whitespace-nowrap px-4 py-2.5 text-slate-700"
                      >
                        {row[col] !== null && row[col] !== undefined
                          ? String(row[col])
                          : '?'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}
