import api from './api';

const authService = {
  async register(payload) { const { data } = await api.post('/auth/register', payload); return data; },
  async login(credentials) { const { data } = await api.post('/auth/login', credentials); return data; },
  async getMe() { const { data } = await api.get('/auth/me'); return data; },
  async updateProfile(payload) { const { data } = await api.put('/users/profile', payload); return data; },
  async changePassword(payload) { const { data } = await api.put('/users/password', payload); return data; },
};

export default authService;