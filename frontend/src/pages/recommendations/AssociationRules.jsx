import React, { useEffect, useState } from 'react';
import { Download, GitBranch } from 'lucide-react';
import recommendationService from '../../services/recommendationService';
import DataTable from '../../components/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatPercent } from '../../utils/formatters';
import { downloadCsv } from '../../utils/exportCsv';

export default function AssociationRules() {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadRules = async () => {
      try {
        const data = await recommendationService.getAssociationRules();
        setRules(data.rules || data || []);
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load association rules.');
      } finally {
        setLoading(false);
      }
    };
    loadRules();
  }, []);

  const handleExport = () => {
    const rows = rules.map((row) => ({
      antecedents: (row.antecedents || []).join(', '),
      consequents: (row.consequents || []).join(', '),
      support: formatPercent(row.support),
      confidence: formatPercent(row.confidence),
      lift: Number(row.lift ?? 0).toFixed(3),
    }));
    downloadCsv('apriori_association_rules.csv', rows);
  };

  const columns = [
    {
      header: 'Antecedents (If Bought)',
      accessor: (row) => (row.antecedents || []).join(', '),
    },
    {
      header: 'Consequents (Then Bought)',
      accessor: (row) => (row.consequents || []).join(', '),
    },
    { header: 'Support', accessor: (row) => formatPercent(row.support) },
    { header: 'Confidence', accessor: (row) => formatPercent(row.confidence) },
    {
      header: 'Lift',
      accessor: 'lift',
      render: (row) => (
        <span className="font-bold text-indigo-700">{Number(row.lift).toFixed(3)}</span>
      ),
    },
  ];

  if (loading) return <LoadingSpinner message="Loading Apriori association rules..." />;

  return (
    <main className="bp-page-shell">
      <header className="bp-hero-banner flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="bp-badge-accent">
            <GitBranch className="h-3.5 w-3.5" /> {rules.length} Active Rules
          </span>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
            Apriori Association Rules
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Frequent itemset rules ranked by support, confidence, and lift
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          disabled={rules.length === 0}
          className="bp-btn-secondary disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </header>

      <ErrorMessage message={error} />

      <DataTable
        columns={columns}
        data={rules}
        searchPlaceholder="Search product names in rules..."
        emptyMessage="No association rules available yet."
      />
    </main>
  );
}
