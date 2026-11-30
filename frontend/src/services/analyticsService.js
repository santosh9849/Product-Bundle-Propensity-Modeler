import api from './api';

const analyticsService = {
  async getDashboardOverview(datasetId) { const { data } = await api.get('/dashboard/overview', { params: datasetId ? { dataset_id: datasetId } : {} }); return data; },
  async getRevenueAnalytics(datasetId) { const { data } = await api.get('/revenue', { params: datasetId ? { dataset_id: datasetId } : {} }); return data; },
  async getSeasonalAnalytics(datasetId) { const { data } = await api.get('/seasonal', { params: datasetId ? { dataset_id: datasetId } : {} }); return data; },
};

export default analyticsService;