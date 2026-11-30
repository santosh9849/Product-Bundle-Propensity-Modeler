import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Play } from 'lucide-react';
import datasetService from '../../services/datasetService';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';

const FIELD_DEFINITIONS = {
  transaction: [
    { key: 'transaction_id', label: 'Transaction / Order ID', required: true },
    { key: 'product_name', label: 'Product Name / Description', required: true },
    { key: 'quantity', label: 'Quantity (Optional)', required: false },
    { key: 'timestamp', label: 'Order Date / Timestamp (Optional)', required: false },
  ],
  retail: [
    { key: 'transaction_id', label: 'Invoice / Order ID', required: true },
    { key: 'product_name', label: 'Product Description / Name', required: true },
    { key: 'quantity', label: 'Quantity Sold', required: true },
    { key: 'price', label: 'Unit Price', required: true },
    { key: 'timestamp', label: 'Invoice / Order Date', required: true },
  ],
  inventory: [
    { key: 'product_name', label: 'Product Name / SKU', required: true },
    { key: 'warehouse', label: 'Warehouse / Location', required: true },
    { key: 'stock', label: 'Current Stock Quantity', required: true },
    { key: 'reorder_level', label: 'Reorder Threshold Level', required: true },
  ],
};

export default function ColumnMapping() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [dataset, setDataset] = useState(null);
  const [mapping, setMapping] = useState({});
  const [minSupport, setMinSupport] = useState(0.01);
  const [minConfidence, setMinConfidence] = useState(0.2);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const init = async () => {
      try {
        const data = await datasetService.getDatasetPreview(id, 5);
        setDataset(data);
        const cols = data.columns || [];
        const fields = FIELD_DEFINITIONS[data.dataset_type] || FIELD_DEFINITIONS.transaction;
        const autoMap = {};
        fields.forEach(({ key }) => {
          const match = cols.find((c) => {
            const norm = c.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (key === 'transaction_id') return ['orderid', 'invoiceno', 'invoice', 'transactionid'].includes(norm);
            if (key === 'product_name') return ['productname', 'description', 'product', 'itemname'].includes(norm);
            if (key === 'quantity') return ['quantity', 'qty', 'unitssold'].includes(norm);
            if (key === 'price') return ['price', 'unitprice', 'amount'].includes(norm);
            if (key === 'timestamp') return ['invoicedate', 'orderdate', 'date', 'timestamp'].includes(norm);
            if (key === 'warehouse') return ['warehouse', 'location', 'store'].includes(norm);
            if (key === 'stock') return ['stock', 'onhand', 'inventory'].includes(norm);
            if (key === 'reorder_level') return ['reorderlevel', 'reorder', 'minstock'].includes(norm);
            return false;
          });
          if (match) autoMap[key] = match;
        });
        setMapping(autoMap);
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load dataset columns.');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [id]);

  const handleRunPipeline = async (e) => {
    e.preventDefault();
    setError('');
    const fields = FIELD_DEFINITIONS[dataset?.dataset_type] || FIELD_DEFINITIONS.transaction;
    for (const f of fields) {
      if (f.required && !mapping[f.key]) { setError(`Please select a CSV column for "${f.label}".`); return; }
    }
    setSubmitting(true);
    try {
      await datasetService.saveColumnMapping(id, { column_mapping: mapping });
      await datasetService.runAnalysis(id, { min_support: Number(minSupport), min_confidence: Number(minConfidence) });
      navigate('/datasets/history');
    } catch (err) {
      setError(err.response?.data?.detail || 'Validation failed or analysis could not be queued.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner message="Inspecting file headers..." />;

  const fields = FIELD_DEFINITIONS[dataset?.dataset_type] || FIELD_DEFINITIONS.transaction;
  const csvColumns = dataset?.columns || [];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Map Dataset Columns</h1>
        <p className="text-sm text-slate-500">Step 3 of 3 — Match your CSV/Excel headers to the platform&apos;s standard analytics fields</p>
      </div>
      <ErrorMessage message={error} />
      <form onSubmit={handleRunPipeline} className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="space-y-4">
          {fields.map((field) => (
            <div key={field.key} className="grid items-center gap-2 border-b border-slate-100 pb-4 sm:grid-cols-2">
              <div>
                <p className="text-sm font-semibold text-slate-800">{field.label} {field.required && <span className="text-red-500">*</span>}</p>
                <p className="text-xs text-slate-500">Internal key: {field.key}</p>
              </div>
              <select value={mapping[field.key] || ''} onChange={(e) => setMapping({ ...mapping, [field.key]: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none">
                <option value="">-- Select Column --</option>
                {csvColumns.map((col) => (<option key={col} value={col}>{col}</option>))}
              </select>
            </div>
          ))}
        </div>

        {dataset?.dataset_type !== 'inventory' && (
          <div className="rounded-lg bg-slate-50 p-4">
            <h3 className="text-sm font-bold text-slate-800">Apriori Threshold Parameters</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-600">Minimum Support (0.001 â€“ 0.5)</label>
                <input type="number" step="0.001" min="0.001" max="0.5" value={minSupport} onChange={(e) => setMinSupport(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Minimum Confidence (0.05 â€“ 1.0)</label>
                <input type="number" step="0.05" min="0.05" max="1.0" value={minConfidence} onChange={(e) => setMinConfidence(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            <Play className="h-4 w-4" />
            {submitting ? 'Starting ML Pipeline...' : 'Save Mapping & Run Analysis'}
          </button>
        </div>
      </form>
    </div>
  );
}