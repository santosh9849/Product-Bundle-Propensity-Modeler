import React, { useEffect, useMemo, useState } from "react";
import { Sparkles, AlertTriangle, CheckCircle2, Search, Layers, X, Download } from "lucide-react";

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const API_BASE = RAW_API_BASE.endsWith("/api/v1") ? RAW_API_BASE.slice(0, -7) : RAW_API_BASE;

const SAMPLE_PROMPTS = [
  {
    label: "All Modules Result + Why",
    query: "Give me results and explanations across bundle analysis, algorithm comparison, revenue, profit, demand, seasonal, and inventory.",
    module: "",
    keyword: "",
    onlyHighRisk: false,
  },
  {
    label: "Revenue, Profit, Demand & Seasonal",
    query: "Explain our revenue, profit unit costs, demand peaks, and seasonal performance.",
    module: "seasonal",
    keyword: "",
    onlyHighRisk: false,
  },
  {
    label: "Algorithm Comparison & Top Bundles",
    query: "Compare algorithm lift and confidence and explain the top ranked product bundles.",
    module: "algorithms",
    keyword: "",
    onlyHighRisk: false,
  },
  {
    label: "Belgaum & Gokak Reorder Alerts",
    query: "Explain which inventory items need urgent reorder in Belgaum and Gokak and why.",
    module: "inventory",
    keyword: "Banana",
    onlyHighRisk: true,
  },
];

function formatValue(val) {
  if (val == null) return "—";
  if (typeof val === "number") return val.toLocaleString();
  if (typeof val === "string") return val;
  if (Array.isArray(val)) return `${val.length} items`;
  if (typeof val === "object") {
    return Object.entries(val)
      .map(([k, v]) => `${k}: ${v}`)
      .join(", ");
  }
  return String(val);
}

function downloadBundlesCsv(rows, filename = "ai_agent_bundles.csv") {
  if (!rows || rows.length === 0) return;
  const headers = [
    "Bundle",
    "Score",
    "Lift",
    "Confidence",
    "Avg Margin %",
    "Avg Unit Cost",
    "High Reorder Risk",
    "Warehouse Alerts",
  ];
  const escapeCsv = (val) => {
    const str = val == null ? "" : String(val);
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = [
    headers.map(escapeCsv).join(","),
    ...rows.map((b) => {
      const alerts = Object.entries(b.reorder_alerts || {})
        .filter(([, locs]) => Array.isArray(locs) && locs.length > 0)
        .map(([prod, locs]) => `${prod}: ${locs.join("; ")}`)
        .join(" | ");
      return [
        b.bundle,
        b.bundle_score,
        b.lift,
        b.confidence,
        b.avg_margin_pct ?? "",
        b.avg_unit_cost ?? "",
        b.has_high_reorder_risk ? "HIGH" : "Normal",
        alerts || "None",
      ]
        .map(escapeCsv)
        .join(",");
    }),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function AiAgent() {
  const [query, setQuery] = useState(SAMPLE_PROMPTS[0].query);
  const [moduleName, setModuleName] = useState("");
  const [keyword, setKeyword] = useState("");
  const [onlyHighRisk, setOnlyHighRisk] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  async function executeQuery(qText, modVal, riskVal) {
    if (!qText.trim()) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_BASE}/api/v1/agent/query`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(localStorage.getItem("access_token")
            ? { Authorization: `Bearer ${localStorage.getItem("access_token")}` }
            : {}),
        },
        body: JSON.stringify({
          query: qText.trim(),
          limit: 15,
          only_high_reorder_risk: riskVal ? true : null,
          module: modVal || null,
        }),
      });
      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.detail || `Request failed (${response.status})`);
      }
      const data = await response.json();
      setResult(data);
    } catch (err) {
      setError(err.message || "Failed to query AI Agent");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    executeQuery(query, moduleName, onlyHighRisk);
  }, []);

  function handleSubmit(e) {
    e.preventDefault();
    executeQuery(query, moduleName, onlyHighRisk);
  }

  function applyPreset(preset) {
    setQuery(preset.query);
    setModuleName(preset.module);
    setKeyword(preset.keyword || "");
    setOnlyHighRisk(preset.onlyHighRisk);
    executeQuery(preset.query, preset.module, preset.onlyHighRisk);
  }

  const filteredBundles = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    const list = result?.ranked_bundles || [];
    if (!kw) return list;
    return list.filter((b) => {
      const alertsText = JSON.stringify(b.reorder_alerts || {}).toLowerCase();
      return (b.bundle || "").toLowerCase().includes(kw) || alertsText.includes(kw);
    });
  }, [result, keyword]);

  return (
    <div className="space-y-6 text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-purple-400/15 bg-[#120b1c] p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-600/25 text-purple-300">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-white">Multi-Module AI Project Agent</h1>
            <p className="text-xs text-slate-400">
              Results and explanations across Bundle, Algorithm, Revenue, Profit, Demand, Seasonal, and Inventory modules
            </p>
          </div>
        </div>
        {result?.database && (
          <span className="rounded-lg border border-purple-400/20 bg-purple-950/50 px-3 py-1 text-xs text-purple-200">
            DB: {result.database} ({filteredBundles.length} shown / {result.counts?.matched_rules ?? 0} unique)
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {SAMPLE_PROMPTS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => applyPreset(preset)}
            className="rounded-xl border border-purple-400/20 bg-[#120b1c] px-3 py-1.5 text-xs font-medium text-purple-200 transition hover:border-purple-400/50 hover:bg-purple-950/50"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex flex-wrap items-center gap-3 rounded-2xl border border-purple-400/15 bg-[#120b1c] p-4"
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask about algorithm comparison, revenue, profit, demand, bundle analysis, inventory, or seasonal trends..."
          className="min-w-[240px] flex-1 rounded-xl border border-purple-400/20 bg-[#09060d] px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-purple-400 focus:outline-none"
        />

        <div className="relative flex items-center">
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Filter product or warehouse..."
            className="w-52 rounded-xl border border-purple-400/20 bg-[#09060d] py-2 pl-3 pr-8 text-sm text-white placeholder-slate-500 focus:border-purple-400 focus:outline-none"
          />
          {keyword && (
            <button
              type="button"
              onClick={() => setKeyword("")}
              aria-label="Clear filter"
              className="absolute right-2.5 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <select
          value={moduleName}
          onChange={(e) => setModuleName(e.target.value)}
          className="rounded-xl border border-purple-400/20 bg-[#09060d] px-3 py-2 text-sm text-slate-200 focus:border-purple-400 focus:outline-none"
        >
          <option value="">Auto-Detect Modules</option>
          <option value="bundles">Bundle Analysis</option>
          <option value="algorithms">Algorithm Comparison</option>
          <option value="revenue">Revenue Analytics</option>
          <option value="profit">Profit &amp; Cost Analysis</option>
          <option value="demand">Demand Analysis</option>
          <option value="seasonal">Seasonal Analysis</option>
          <option value="inventory">Inventory Analysis</option>
          <option value="datasets">Datasets &amp; History</option>
          <option value="admin">Admin &amp; Audit Logs</option>
        </select>

        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-purple-400/15 bg-[#09060d] px-3 py-2 text-sm text-slate-300">
          <input
            type="checkbox"
            checked={onlyHighRisk}
            onChange={(e) => setOnlyHighRisk(e.target.checked)}
            className="rounded border-purple-400/30 accent-purple-500"
          />
          High Reorder Risk Only
        </label>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-700 to-purple-500 px-4 py-2 text-sm font-medium text-white shadow-md shadow-purple-950/60 transition hover:opacity-95 disabled:opacity-50"
        >
          <Search className="h-4 w-4" />
          {loading ? "Analyzing..." : "Run Agent Query"}
        </button>

        <button
          type="button"
          onClick={() => downloadBundlesCsv(filteredBundles)}
          disabled={filteredBundles.length === 0}
          className="inline-flex items-center gap-2 rounded-xl border border-purple-400/25 bg-[#09060d] px-3.5 py-2 text-sm font-medium text-purple-200 transition hover:border-purple-400/50 hover:bg-purple-950/40 disabled:opacity-40"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-purple-400/25 bg-purple-950/30 p-4 text-sm leading-relaxed text-purple-100">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-purple-300">
              AI Result &amp; Explanation
            </div>
            {result.answer}
          </div>

          {result.module_insights && (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {Object.entries(result.module_insights).map(([modKey, payload]) => {
                const { explanation, ...metrics } = payload || {};
                return (
                  <div
                    key={modKey}
                    className="rounded-2xl border border-purple-400/15 bg-[#120b1c] p-4 text-xs text-slate-300"
                  >
                    <div className="mb-2 flex items-center gap-2 text-sm font-semibold capitalize text-white">
                      <Layers className="h-4 w-4 text-purple-300" />
                      {modKey} Module
                    </div>
                    {explanation && (
                      <p className="mb-3 rounded-lg bg-[#09060d] p-2.5 leading-relaxed text-purple-100">
                        {explanation}
                      </p>
                    )}
                    <dl className="space-y-1.5">
                      {Object.entries(metrics).map(([k, v]) => (
                        <div key={k} className="flex items-start justify-between gap-2 border-b border-purple-400/10 pb-1">
                          <dt className="capitalize text-slate-400">{k.replace(/_/g, " ")}</dt>
                          <dd className="text-right font-medium text-purple-100">{formatValue(v)}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                );
              })}
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-purple-400/15 bg-[#120b1c]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-purple-400/15 bg-[#09060d] text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Bundle</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Lift</th>
                  <th className="px-4 py-3">Confidence</th>
                  <th className="px-4 py-3">Avg Margin / Cost</th>
                  <th className="px-4 py-3">Reorder Risk</th>
                  <th className="px-4 py-3">Warehouse Alerts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-400/10">
                {filteredBundles.map((b, idx) => {
                  const alertsList = Object.entries(b.reorder_alerts || {})
                    .filter(([, locs]) => Array.isArray(locs) && locs.length > 0)
                    .map(([prod, locs]) => `${prod}: ${locs.join(", ")}`);

                  const marginOrCost =
                    b.avg_margin_pct != null
                      ? `${b.avg_margin_pct}%`
                      : b.avg_unit_cost != null
                        ? `$${b.avg_unit_cost} cost`
                        : "N/A";

                  return (
                    <tr key={idx} className="hover:bg-purple-950/25">
                      <td className="px-4 py-3 font-medium text-white">{b.bundle}</td>
                      <td className="px-4 py-3 font-semibold text-purple-300">{b.bundle_score}</td>
                      <td className="px-4 py-3 text-slate-300">{b.lift}</td>
                      <td className="px-4 py-3 text-slate-300">{b.confidence}</td>
                      <td className="px-4 py-3 text-slate-300">{marginOrCost}</td>
                      <td className="px-4 py-3">
                        {b.has_high_reorder_risk ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                            <AlertTriangle className="h-3.5 w-3.5" /> HIGH
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Normal
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-300">
                        {alertsList.length > 0 ? alertsList.join(" | ") : "None"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}




