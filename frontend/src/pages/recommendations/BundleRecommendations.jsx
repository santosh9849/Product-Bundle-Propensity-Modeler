import React, { useEffect, useState } from 'react';
import { Sparkles, ArrowRight, Download, Layers } from 'lucide-react';
import recommendationService from '../../services/recommendationService';
import StatCard from '../../components/StatCard';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatNumber, formatPercent } from '../../utils/formatters';
import { downloadCsv } from '../../utils/exportCsv';

export default function BundleRecommendations() {
  const [bundles, setBundles] = useState([]);
  const [minLift, setMinLift] = useState(1.0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchBundles = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await recommendationService.getBundles({ min_lift: minLift });
      setBundles(data.bundles || data || []);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load product bundles.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBundles();
  }, [minLift]);

  const handleExport = () => {
    const rows = bundles.map((b, idx) => ({
      bundle_rank: idx + 1,
      antecedents: (b.antecedents || []).join(' + '),
      consequents: (b.consequents || []).join(' + '),
      lift: Number(b.lift ?? 0).toFixed(3),
      confidence: formatPercent(b.confidence),
      support: formatPercent(b.support),
    }));
    downloadCsv(`bundle_recommendations_lift_${minLift}x.csv`, rows);
  };

  if (loading) return <LoadingSpinner message="Generating product bundle cards..." />;

  const topLiftVal =
    bundles.length > 0
      ? Math.max(...bundles.map((b) => Number(b.lift || 0)))
      : null;

  return (
    <main className="bp-page-shell">
      <header className="bp-hero-banner flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <span className="bp-badge-accent">
            <Sparkles className="h-3.5 w-3.5" /> Association Rule Merchandising
          </span>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
            Product Bundle Recommendations
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Cross-sell item pairs ranked by lift propensity score
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="text-xs font-semibold text-slate-600">Minimum Lift:</label>
          <select
            value={minLift}
            onChange={(e) => setMinLift(Number(e.target.value))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700"
          >
            <option value={1.0}>1.0x (All Positive)</option>
            <option value={1.5}>1.5x (Strong)</option>
            <option value={2.0}>2.0x (Very Strong)</option>
            <option value={3.0}>3.0x+ (High Affinity)</option>
          </select>
          <button
            type="button"
            onClick={handleExport}
            disabled={bundles.length === 0}
            className="bp-btn-secondary disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Export CSV
          </button>
        </div>
      </header>

      <ErrorMessage message={error} onRetry={fetchBundles} />

      <section aria-label="Bundle summary metrics" className="owner-kpi-grid-3">
        <StatCard
          title="Matching Bundles"
          value={formatNumber(bundles.length)}
          subtitle={`At minimum lift ${minLift.toFixed(1)}x`}
          icon={Layers}
          accent="indigo"
        />
        <StatCard
          title="Peak Bundle Lift"
          value={topLiftVal !== null ? `${topLiftVal.toFixed(2)}x` : 'Not available'}
          subtitle="Highest co-purchase lift in set"
          icon={Sparkles}
          accent="emerald"
        />
        <StatCard
          title="Lift Threshold"
          value={`${minLift.toFixed(1)}x`}
          subtitle="Active association filter"
          icon={ArrowRight}
          accent="sky"
        />
      </section>

      {bundles.length === 0 ? (
        <div className="owner-empty-box text-sm text-slate-500">
          No product bundles found matching your filter. Upload a transaction dataset or lower your
          lift threshold.
        </div>
      ) : (
        <section className="owner-bundle-grid">
          {bundles.map((b, idx) => (
            <article key={b.id || idx} className="owner-bundle-card">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="bp-badge-accent">
                    <Sparkles className="h-3.5 w-3.5" /> Bundle #{idx + 1}
                  </span>
                  <span className="owner-lift-pill">{Number(b.lift).toFixed(2)}x Lift</span>
                </div>
                <div className="mt-4 space-y-2">
                  <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                    When Customer Buys
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(b.antecedents || []).map((item) => (
                      <span
                        key={item}
                        className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5 pt-1 text-xs font-semibold text-indigo-700">
                    <ArrowRight className="h-3.5 w-3.5" /> Recommend Together With
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(b.consequents || []).map((item) => (
                      <span
                        key={item}
                        className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-900"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs">
                <div>
                  <span className="text-slate-500">Confidence: </span>
                  <strong className="text-slate-900">{formatPercent(b.confidence)}</strong>
                </div>
                <div className="text-right">
                  <span className="text-slate-500">Support: </span>
                  <strong className="text-slate-900">{formatPercent(b.support)}</strong>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
