import api from './api';

const datasetService = {
  async uploadDataset(formData) {
    const { data } = await api.post('/datasets/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
    return data;
  },
  async listDatasets() { const { data } = await api.get('/datasets'); return data; },
  async getDatasetPreview(datasetId, limit = 20) { const { data } = await api.get(`/datasets/${datasetId}/preview`, { params: { limit } }); return data; },
  async saveColumnMapping(datasetId, mappingPayload) { const { data } = await api.post(`/datasets/${datasetId}/map-columns`, mappingPayload); return data; },
  async runAnalysis(datasetId, params) { const { data } = await api.post(`/datasets/${datasetId}/analyze`, params); return data; },
  async listAnalyses() { const { data } = await api.get('/analyses'); return data; },
  async getAnalysisStatus(analysisId) { const { data } = await api.get(`/analyses/${analysisId}`); return data; },
  async deleteDataset(datasetId) { const { data } = await api.delete(`/datasets/${datasetId}`); return data; },
};

export default datasetService;