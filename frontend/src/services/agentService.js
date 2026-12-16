import api from "./api";

export async function queryBundleAgent({ query, limit = 10, onlyHighReorderRisk = null, source = null }) {
  const response = await api.post("/agent/query", {
    query,
    limit,
    only_high_reorder_risk: onlyHighReorderRisk,
    source,
  });
  return response.data;
}
