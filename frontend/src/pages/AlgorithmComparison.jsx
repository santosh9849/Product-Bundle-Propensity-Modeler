import React, { useEffect, useState } from 'react';
import { Cpu } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import algorithmService from '../services/algorithmService';

export default function AlgorithmComparison() {
  const [data, setData] = useState(null);
  const [minSupport, setMinSupport] = useState(0.01);
  const [minConfidence, setMinConfidence] = useState(0.2);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchBenchmark = async (sup = minSupport, conf = minConfidence) => {
    setLoading(true);
    setError('');
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      setLoading(false);
      setError(
        'Benchmark took too long to respond. Click Run Benchmark to retry or check backend logs.'
      );
    }, 120000);
    try {
      const res = await algorithmService.runBenchmark({
        minSupport: Number(sup),
        minConfidence: Number(conf),
      });
      if (!timedOut) setData(res);
    } catch (err) {
      if (!timedOut) {
        setError(
          err?.response?.data?.detail || err?.message || 'Failed to run algorithm benchmark.'
        );
      }
    } finally {
      clearTimeout(timer);
      if (!timedOut) setLoading(false);
    }
  };

  useEffect(() => {
    fetchBenchmark();
  }, []);

  const algorithms = data?.algorithms || [];
  const ruleAlgorithms = algorithms.filter(
    (a) => !String(a?.key || a?.algorithm || '').toLowerCase().includes('collaborative')
  );
  const collabAlgorithms = algorithms.filter((a) =>
    String(a?.key || a?.algorithm || '').toLowerCase().includes('collaborative')
  );
  const best = data?.best_algorithm || null;
  const explanations = data?.explanations || [];

  return (
    <main className="bp-page-shell">
      <header className="bp-hero-banner flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="bp-badge-accent">
            <Cpu className="h-3.5 w-3.5" /> Model Evaluation Suite
          </span>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900">
            Algorithm Benchmark &amp; Selection
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Compares Apriori, FP-Growth, ECLAT, and Collaborative Filtering using normalized speed
            (30%), memory (20%), recommendation quality (35%), and rule quality &amp; coverage (15%).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-1.5 font-medium text-slate-700">
            <span>Min Support:</span>
            <input
              type="number"
              step="0.005"
              min="0.001"
              max="1"
              value={minSupport}
              onChange={(e) => setMinSupport(e.target.value)}
              className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
            />
          </label>
          <label className="flex items-center gap-1.5 font-medium text-slate-700">
            <span>Min Confidence:</span>
            <input
              type="number"
              step="0.05"
              min="0"
              max="1"
              value={minConfidence}
              onChange={(e) => setMinConfidence(e.target.value)}
              className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
            />
          </label>
          <button
            type="button"
            onClick={() => fetchBenchmark(minSupport, minConfidence)}
            className="bp-btn-primary"
          >
            Run Benchmark
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bp-panel text-sm text-slate-600">
          Benchmarking algorithms on dataset...
        </div>
      ) : !data?.has_sufficient_data ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {data?.message || 'Insufficient transaction or product data for benchmarking.'}
        </div>
      ) : (
        <>
          {best && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-5 space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Best-Performing Algorithm for Your Dataset
              </div>
              <div className="text-xl font-bold text-slate-900">
                {best.algorithm} ? Weighted Score: {best.weighted_score}
              </div>
              <p className="text-sm text-slate-700">
                Dataset: {data.dataset_name || data.dataset_id || 'Active Dataset'} | Transactions:{' '}
                {data.transactions_evaluated} | Products: {data.unique_products_evaluated} | Rules:{' '}
                {best.rules_count}
              </p>
            </div>
          )}

          <div className="bp-panel overflow-x-auto p-0">
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-bold uppercase tracking-wider text-slate-700">
              Frequent Itemset &amp; Association Rule Mining (Apriori, FP-Growth, ECLAT)
            </div>
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Algorithm</th>
                  <th className="px-4 py-3">Suitable</th>
                  <th className="px-4 py-3">Time (ms)</th>
                  <th className="px-4 py-3">Memory (MB)</th>
                  <th className="px-4 py-3">Frequent Itemsets</th>
                  <th className="px-4 py-3">Rules</th>
                  <th className="px-4 py-3">Avg Lift</th>
                  <th className="px-4 py-3">Coverage</th>
                  <th className="px-4 py-3">Weighted Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ruleAlgorithms.map((alg) => (
                  <tr
                    key={alg.key}
                    className={best?.key === alg.key ? 'bg-emerald-50/60' : 'hover:bg-slate-50/60'}
                  >
                    <td className="px-4 py-3 font-medium">#{alg.rank}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{alg.algorithm}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          alg.suitable
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {alg.suitable ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td className="px-4 py-3">{alg.execution_time_ms}</td>
                    <td className="px-4 py-3">{alg.peak_memory_mb}</td>
                    <td className="px-4 py-3">{alg.frequent_itemsets_count ?? '?'}</td>
                    <td className="px-4 py-3">{alg.rules_count}</td>
                    <td className="px-4 py-3">{alg.avg_lift}</td>
                    <td className="px-4 py-3">
                      {Math.round((alg.catalog_coverage || 0) * 100)}%
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{alg.weighted_score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {collabAlgorithms.length > 0 && (
            <div className="bp-panel overflow-x-auto p-0">
              <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-bold uppercase tracking-wider text-slate-700">
                Personalization / Recommendation Approach (Evaluated Separately from Association
                Rules)
              </div>
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Algorithm</th>
                    <th className="px-4 py-3">Suitable for Dataset</th>
                    <th className="px-4 py-3">Time (ms)</th>
                    <th className="px-4 py-3">Memory (MB)</th>
                    <th className="px-4 py-3">Coverage</th>
                    <th className="px-4 py-3">Weighted Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {collabAlgorithms.map((alg) => (
                    <tr key={alg.key} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-semibold text-slate-900">{alg.algorithm}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            alg.suitable
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {alg.suitable ? 'Suitable' : 'Limited / Cold-Start'}
                        </span>
                      </td>
                      <td className="px-4 py-3">{alg.execution_time_ms}</td>
                      <td className="px-4 py-3">{alg.peak_memory_mb}</td>
                      <td className="px-4 py-3">
                        {Math.round((alg.catalog_coverage || 0) * 100)}%
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">{alg.weighted_score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="owner-analytics-grid">
            <div className="bp-panel">
              <h2 className="mb-3 text-sm font-bold text-slate-900">
                Execution Time (ms ? Lower is Faster)
              </h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={algorithms}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="algorithm" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar
                      dataKey="execution_time_ms"
                      name="Time (ms)"
                      fill="#1e3a8a"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bp-panel">
              <h2 className="mb-3 text-sm font-bold text-slate-900">
                Weighted Score Comparison (0?100)
              </h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={algorithms}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="algorithm" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar
                      dataKey="weighted_score"
                      name="Weighted Score"
                      fill="#059669"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <section className="space-y-2.5">
            <h2 className="text-lg font-bold text-slate-900">
              Benchmark &amp; Selection Explanations
            </h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {explanations.map((exp, i) => (
                <div key={`${exp.algorithm}-${i}`} className="bp-panel space-y-1 p-4 text-sm">
                  <div className="font-semibold text-slate-900">{exp.algorithm}</div>
                  <p className="text-xs text-slate-600">{exp.explanation}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="bp-panel space-y-2 text-xs text-slate-700">
            <h2 className="text-base font-bold text-slate-900">
              Why Apriori Was Originally Selected &amp; How Models Compare
            </h2>
            <p>
              <strong>Why Apriori first:</strong> Apriori provides an interpretable baseline using
              support, confidence, and lift on basket transactions. However, its breadth-first
              candidate generation can scan data repeatedly when itemsets grow large.
            </p>
            <p>
              <strong>FP-Growth vs. ECLAT:</strong> FP-Growth compresses transactions into a prefix
              tree (FP-tree) to mine frequent itemsets without generating candidates at every pass,
              while ECLAT uses vertical transaction ID (TID) sets and intersections. Which wins
              depends on your dataset size, basket density, and support threshold.
            </p>
            <p>
              <strong>Collaborative Filtering:</strong> Focuses on user-item affinity and
              personalized recommendations rather than basket-level association rules, and is most
              effective when multi-user purchase histories are present.
            </p>
          </section>
        </>
      )}
    </main>
  );
}
