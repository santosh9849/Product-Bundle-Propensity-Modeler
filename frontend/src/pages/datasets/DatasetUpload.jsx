import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, FileSpreadsheet, CheckCircle2 } from 'lucide-react';
import datasetService from '../../services/datasetService';
import ErrorMessage from '../../components/ErrorMessage';

export default function DatasetUpload() {
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [datasetType, setDatasetType] = useState('retail');
  const [currency, setCurrency] = useState('USD');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (selected) {
      setFile(selected);
      setError('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setError('Please choose a CSV or Excel (.xlsx, .xls) file first.');
      return;
    }
    const formData = new FormData();
    formData.append('file', file);
    formData.append('dataset_type', datasetType);
    formData.append('currency', currency);

    setUploading(true);
    setError('');
    try {
      const response = await datasetService.uploadDataset(formData);
      const datasetId = response.id || response._id || response.dataset?.id;
      navigate(`/datasets/${datasetId}/preview`);
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Dataset upload failed. Check file type and size.'
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <main className="bp-page-shell mx-auto max-w-3xl">
      <header className="bp-hero-banner">
        <span className="bp-badge-accent">
          <UploadCloud className="h-3.5 w-3.5" /> Step 1 of 3 ? Ingestion
        </span>
        <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
          Upload Business Dataset
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Upload a CSV or Excel file to inspect columns, map fields, and run propensity analytics
        </p>
      </header>

      <ErrorMessage message={error} />

      <form onSubmit={handleSubmit} className="bp-panel space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="dataset-category" className="auth-label">
              Dataset Category *
            </label>
            <select
              id="dataset-category"
              value={datasetType}
              onChange={(e) => setDatasetType(e.target.value)}
              className="auth-input"
            >
              <option value="retail">Retail Sales (Bundles + Revenue + Seasonal)</option>
              <option value="transaction">Market Basket Transactions (Bundles Only)</option>
              <option value="inventory">Warehouse Inventory &amp; Reorder Levels</option>
            </select>
          </div>
          <div>
            <label htmlFor="dataset-currency" className="auth-label">
              Dataset Currency
            </label>
            <select
              id="dataset-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              disabled={datasetType !== 'retail'}
              className="auth-input disabled:cursor-not-allowed disabled:bg-slate-100"
            >
              <option value="USD">USD ($)</option>
              <option value="GBP">GBP (?)</option>
              <option value="EUR">EUR (?)</option>
              <option value="INR">INR (?)</option>
              <option value="CAD">CAD (CA$)</option>
              <option value="AUD">AUD (A$)</option>
            </select>
          </div>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/80 p-10 text-center transition hover:border-indigo-500 hover:bg-indigo-50/40">
          <UploadCloud className="h-10 w-10 text-indigo-700" />
          <span className="mt-3 text-sm font-semibold text-slate-800">
            {file ? file.name : 'Click to select a CSV or Excel dataset'}
          </span>
          <span className="mt-1 text-xs text-slate-500">
            Supported formats: .csv, .xlsx, .xls (up to 50 MB)
          </span>
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        {file && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-sm text-indigo-950">
            <div className="flex min-w-0 items-center gap-3">
              <FileSpreadsheet className="h-5 w-5 shrink-0 text-indigo-700" />
              <span className="truncate">
                Selected: <strong>{file.name}</strong> (
                {(file.size / (1024 * 1024)).toFixed(2)} MB)
              </span>
            </div>
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={uploading || !file}
            className="bp-btn-primary disabled:opacity-50"
          >
            {uploading ? 'Uploading & Reading Headers...' : 'Upload & Preview Dataset'}
          </button>
        </div>
      </form>
    </main>
  );
}
