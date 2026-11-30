import api from './api';

const analyticsService = {
  async getDashboardOverview(datasetId) {
    const { data } = await api.get('/dashboard/overview', {
      params: datasetId ? { dataset_id: datasetId } : {},
    });
    return data;
  },

  async getRevenueAnalytics(datasetId) {
    const { data } = await api.get('/revenue', {
      params: datasetId ? { dataset_id: datasetId } : {},
    });
    return data;
  },

  async getSeasonalAnalytics(datasetId) {
    const { data } = await api.get('/seasonal', {
      params: datasetId ? { dataset_id: datasetId } : {},
    });
    return data;
  },

  async getOwnerProfitSummary(datasetId) {
    const { data } = await api.get('/owner/profit', {
      params: datasetId ? { dataset_id: datasetId } : {},
    });
    return data;
  },

  async getOwnerRevenueBreakdown(datasetId) {
    const { data } = await api.get('/owner/revenue', {
      params: datasetId ? { dataset_id: datasetId } : {},
    });
    return data;
  },

  async getOwnerProductProfitability(datasetId) {
    const { data } = await api.get('/owner/product-profitability', {
      params: datasetId ? { dataset_id: datasetId } : {},
    });
    return data;
  },

  async getOwnerBundleProfitability(datasetId) {
    const { data } = await api.get('/owner/bundle-profitability', {
      params: datasetId ? { dataset_id: datasetId } : {},
    });
    return data;
  },

  async getOwnerCosts(datasetId) {
    const { data } = await api.get('/owner/costs', {
      params: datasetId ? { dataset_id: datasetId } : {},
    });
    return data;
  },

  async saveOwnerCosts(costs, datasetId) {
    const first = Array.isArray(costs) ? costs[0] : costs;
    const payload = {
      product_name: first?.product_name,
      unit_cost: Number(first?.unit_cost ?? 0),
    };
    const { data } = await api.post('/owner/costs', payload, {
      params: datasetId ? { dataset_id: datasetId } : {},
    });
    return data;
  },
};

export default analyticsService;
