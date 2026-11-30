import api from './api';

const consumerService = {
  getRecommendations: async ({ datasetId, search, limit = 20 } = {}) => {
    const params = { limit };
    if (datasetId) params.dataset_id = datasetId;
    if (search) params.search = search;
    const response = await api.get('/consumer/recommendations', { params });
    return response.data;
  },

  getBundles: async ({ datasetId, minLift = 1.0, limit = 20 } = {}) => {
    const params = { min_lift: minLift, limit };
    if (datasetId) params.dataset_id = datasetId;
    const response = await api.get('/consumer/bundles', { params });
    return response.data;
  },

  getOffers: async ({ datasetId, limit = 15 } = {}) => {
    const params = { limit };
    if (datasetId) params.dataset_id = datasetId;
    const response = await api.get('/consumer/offers', { params });
    return response.data;
  },

  recordPurchase: async (products) => {
    const response = await api.post('/consumer/purchases', { products });
    return response.data;
  },
};

export default consumerService;
