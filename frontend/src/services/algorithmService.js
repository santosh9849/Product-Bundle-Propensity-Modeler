import api from './api';

const algorithmService = {
  runBenchmark: async ({ datasetId, minSupport = 0.01, minConfidence = 0.2 } = {}) => {
    const params = { min_support: minSupport, min_confidence: minConfidence };
    if (datasetId) params.dataset_id = datasetId;
    const response = await api.get('/algorithms/benchmark', { params });
    return response.data;
  },

  getResults: async ({ datasetId, minSupport = 0.01, minConfidence = 0.2 } = {}) => {
    const params = { min_support: minSupport, min_confidence: minConfidence };
    if (datasetId) params.dataset_id = datasetId;
    const response = await api.get('/algorithms/results', { params });
    return response.data;
  },

  getBestAlgorithm: async ({ datasetId, minSupport = 0.01, minConfidence = 0.2 } = {}) => {
    const params = { min_support: minSupport, min_confidence: minConfidence };
    if (datasetId) params.dataset_id = datasetId;
    const response = await api.get('/algorithms/best', { params });
    return response.data;
  },

  getExplanations: async ({ datasetId, minSupport = 0.01, minConfidence = 0.2 } = {}) => {
    const params = { min_support: minSupport, min_confidence: minConfidence };
    if (datasetId) params.dataset_id = datasetId;
    const response = await api.get('/algorithms/explanations', { params });
    return response.data;
  },
};

export default algorithmService;
