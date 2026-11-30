import api from './api';

const recommendationService = {
  async getBundles(params = {}) { const { data } = await api.get('/recommendations/bundles', { params }); return data; },
  async getAssociationRules(params = {}) { const { data } = await api.get('/recommendations/rules', { params }); return data; },
};

export default recommendationService;