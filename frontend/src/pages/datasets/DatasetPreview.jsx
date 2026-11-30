import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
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
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dataset Preview</h1>
          <p className="text-sm text-slate-500">Step 2 of 3 — Verify detected columns and sample rows before mapping</p>
        </div>
        <Link to={`/datasets/${id}/map`} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">
          Proceed to Column Mapping <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <ErrorMessage message={error} />

      {preview && (
        <>
          <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-4">
            <div><p className="text-xs text-slate-500">Filename</p><p className="mt-1 truncate text-sm font-bold text-slate-900">{preview.original_filename}</p></div>
            <div><p className="text-xs text-slate-500">Category</p><p className="mt-1 text-sm font-bold text-indigo-600 uppercase">{preview.dataset_type}</p></div>
            <div><p className="text-xs text-slate-500">Total Rows</p><p className="mt-1 text-sm font-bold text-slate-900">{formatNumber(preview.row_count)}</p></div>
            <div><p className="text-xs text-slate-500">File Size</p><p className="mt-1 text-sm font-bold text-slate-900">{formatFileSize(preview.file_size_bytes)}</p></div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-700 uppercase">
                <tr>{columns.map((col) => (<th key={col} className="px-4 py-3 whitespace-nowrap">{col}</th>))}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50">
                    {columns.map((col) => (<td key={col} className="px-4 py-2.5 whitespace-nowrap text-slate-700">{row[col] !== null && row[col] !== undefined ? String(row[col]) : '—'}</td>))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}