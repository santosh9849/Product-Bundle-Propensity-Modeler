import React, { useEffect, useState } from 'react';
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
    try {
      const res = await algorithmService.runBenchmark({
        minSupport: Number(sup),
        minConfidence: Number(conf),
      });
      setData(res);
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || 'Failed to run algorithm benchmark.');
    } finally {
      setLoading(false);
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
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Algorithm Benchmark &amp; Selection</h1>
          <p className="text-sm text-gray-600">
            Compares Apriori, FP-Growth, ECLAT, and Collaborative Filtering using normalized speed (30%), memory (20%), recommendation quality (35%), and rule quality &amp; coverage (15%).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-1">
            <span>Min Support:</span>
            <input
              type="number"
              step="0.005"
              min="0.001"
              max="1"
              value={minSupport}
              onChange={(e) => setMinSupport(e.target.value)}
              className="w-20 border rounded px-2 py-1"
            />
          </label>
          <label className="flex items-center gap-1">
            <span>Min Confidence:</span>
            <input
              type="number"
              step="0.05"
              min="0"
              max="1"
              value={minConfidence}
              onChange={(e) => setMinConfidence(e.target.value)}
              className="w-20 border rounded px-2 py-1"
            />
          </label>
          <button
            type="button"
            onClick={() => fetchBenchmark(minSupport, minConfidence)}
            className="px-4 py-1.5 rounded bg-blue-600 text-white font-medium hover:bg-blue-700"
          >
            Run Benchmark
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}

      {loading ? (
        <div className="text-sm text-gray-600">Benchmarking algorithms on dataset...</div>
      ) : !data?.has_sufficient_data ? (
        <div className="p-4 rounded border bg-amber-50 text-sm text-amber-800">
          {data?.message || 'Insufficient transaction or product data for benchmarking.'}
        </div>
      ) : (
        <>
          {best && (
            <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50 space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                Best-Performing Algorithm for Your Dataset
              </div>
              <div className="text-xl font-bold text-gray-900">
                {best.algorithm} — Weighted Score: {best.weighted_score}
              </div>
              <p className="text-sm text-gray-700">
                Dataset: {data.dataset_name || data.dataset_id || 'Active Dataset'} | Transactions: {data.transactions_evaluated} | Products: {data.unique_products_evaluated} | Rules: {best.rules_count}
              </p>
            </div>
          )}

          <div className="overflow-x-auto border rounded-lg bg-white shadow-sm">
            <div className="px-4 py-2.5 border-b bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-700">
              Frequent Itemset &amp; Association Rule Mining (Apriori, FP-Growth, ECLAT)
            </div>
            <table className="min-w-full text-left text-sm">
              <thead className="bg-gray-50 border-b text-xs uppercase text-gray-600">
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
              <tbody className="divide-y">
                {ruleAlgorithms.map((alg) => (
                  <tr key={alg.key} className={best?.key === alg.key ? 'bg-emerald-50/50' : ''}>
                    <td className="px-4 py-3 font-medium">#{alg.rank}</td>
                    <td className="px-4 py-3 font-semibold text-gray-900">{alg.algorithm}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded text-xs ${
                          alg.suitable ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-700'
                        }`}
                      >
                        {alg.suitable ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td className="px-4 py-3">{alg.execution_time_ms}</td>
                    <td className="px-4 py-3">{alg.peak_memory_mb}</td>
                    <td className="px-4 py-3">{alg.frequent_itemsets_count ?? '—'}</td>
                    <td className="px-4 py-3">{alg.rules_count}</td>
                    <td className="px-4 py-3">{alg.avg_lift}</td>
                    <td className="px-4 py-3">{Math.round((alg.catalog_coverage || 0) * 100)}%</td>
                    <td className="px-4 py-3 font-bold text-gray-900">{alg.weighted_score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {collabAlgorithms.length > 0 && (
            <div className="overflow-x-auto border rounded-lg bg-white shadow-sm">
              <div className="px-4 py-2.5 border-b bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-700">
                Personalization / Recommendation Approach (Evaluated Separately from Association Rules)
              </div>
              <table className="min-w-full text-left text-sm">
                <thead className="bg-gray-50 border-b text-xs uppercase text-gray-600">
                  <tr>
                    <th className="px-4 py-3">Algorithm</th>
                    <th className="px-4 py-3">Suitable for Dataset</th>
                    <th className="px-4 py-3">Time (ms)</th>
                    <th className="px-4 py-3">Memory (MB)</th>
                    <th className="px-4 py-3">Coverage</th>
                    <th className="px-4 py-3">Weighted Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {collabAlgorithms.map((alg) => (
                    <tr key={alg.key}>
                      <td className="px-4 py-3 font-semibold text-gray-900">{alg.algorithm}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded text-xs ${
                            alg.suitable ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {alg.suitable ? 'Suitable' : 'Limited / Cold-Start'}
                        </span>
                      </td>
                      <td className="px-4 py-3">{alg.execution_time_ms}</td>
                      <td className="px-4 py-3">{alg.peak_memory_mb}</td>
                      <td className="px-4 py-3">{Math.round((alg.catalog_coverage || 0) * 100)}%</td>
                      <td className="px-4 py-3 font-bold text-gray-900">{alg.weighted_score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="border rounded-lg bg-white p-4 shadow-sm">
              <h2 className="text-sm font-bold text-gray-900 mb-3">Execution Time (ms — Lower is Faster)</h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={algorithms}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="algorithm" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="execution_time_ms" name="Time (ms)" fill="#2563eb" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="border rounded-lg bg-white p-4 shadow-sm">
              <h2 className="text-sm font-bold text-gray-900 mb-3">Weighted Score Comparison (0–100)</h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={algorithms}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="algorithm" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="weighted_score" name="Weighted Score" fill="#059669" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-gray-900">Benchmark &amp; Selection Explanations</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {explanations.map((exp, i) => (
                <div key={`${exp.algorithm}-${i}`} className="border rounded-lg p-3 bg-white text-sm space-y-1">
                  <div className="font-semibold text-gray-900">{exp.algorithm}</div>
                  <p className="text-gray-600 text-xs">{exp.explanation}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="border rounded-lg bg-white p-5 shadow-sm space-y-2 text-xs text-gray-700">
            <h2 className="text-base font-bold text-gray-900">Why Apriori Was Originally Selected &amp; How Models Compare</h2>
            <p>
              <strong>Why Apriori first:</strong> Apriori provides an interpretable baseline using support, confidence, and lift on basket transactions. However, its breadth-first candidate generation can scan data repeatedly when itemsets grow large.
            </p>
            <p>
              <strong>FP-Growth vs. ECLAT:</strong> FP-Growth compresses transactions into a prefix tree (FP-tree) to mine frequent itemsets without generating candidates at every pass, while ECLAT uses vertical transaction ID (TID) sets and intersections. Which wins depends on your dataset size, basket density, and support threshold.
            </p>
            <p>
              <strong>Collaborative Filtering:</strong> Focuses on user-item affinity and personalized recommendations rather than basket-level association rules, and is most effective when multi-user purchase histories are present.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
