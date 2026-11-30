import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, FileSpreadsheet } from 'lucide-react';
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
    if (selected) { setFile(selected); setError(''); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) { setError('Please choose a CSV or Excel (.xlsx, .xls) file first.'); return; }
    const formData = new FormData();
    formData.append('file', file);
    formData.append('dataset_type', datasetType);
    formData.append('currency', currency);

    setUploading(true); setError('');
    try {
      const response = await datasetService.uploadDataset(formData);
      const datasetId = response.id || response._id || response.dataset?.id;
      navigate(`/datasets/${datasetId}/preview`);
    } catch (err) {
      setError(err.response?.data?.detail || 'Dataset upload failed. Check file type and size.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Upload Business Dataset</h1>
        <p className="text-sm text-slate-500">Step 1 of 3 — Upload your CSV or Excel file to inspect columns and map fields</p>
      </div>
      <ErrorMessage message={error} />
      <form onSubmit={handleSubmit} className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Dataset Category *</label>
            <select value={datasetType} onChange={(e) => setDatasetType(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none">
              <option value="retail">Retail Sales (Bundles + Revenue + Seasonal)</option>
              <option value="transaction">Market Basket Transactions (Bundles Only)</option>
              <option value="inventory">Warehouse Inventory &amp; Reorder Levels</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Dataset Currency</label>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={datasetType !== 'retail'} className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm disabled:bg-slate-100">
              <option value="USD">USD ($)</option>
              <option value="GBP">GBP (Â£)</option>
              <option value="EUR">EUR (â‚¬)</option>
              <option value="INR">INR (â‚¹)</option>
              <option value="CAD">CAD (CA$)</option>
              <option value="AUD">AUD (A$)</option>
            </select>
          </div>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-10 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
          <UploadCloud className="h-10 w-10 text-indigo-600" />
          <span className="mt-3 text-sm font-semibold text-slate-800">{file ? file.name : 'Click to select a CSV or Excel dataset'}</span>
          <span className="mt-1 text-xs text-slate-500">Supported formats: .csv, .xlsx, .xls (up to 50 MB)</span>
          <input type="file" accept=".csv,.xlsx,.xls" onChange={handleFileChange} className="hidden" />
        </label>

        {file && (
          <div className="flex items-center gap-3 rounded-lg border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
            <FileSpreadsheet className="h-5 w-5 text-indigo-600" />
            <span>Selected: <strong>{file.name}</strong> ({(file.size / (1024 * 1024)).toFixed(2)} MB)</span>
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={uploading || !file} className="rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            {uploading ? 'Uploading & Reading Headers...' : 'Upload & Preview Dataset'}
          </button>
        </div>
      </form>
    </div>
  );
}