import api from './api';

const adminService = {
  async getStats() {
    const { data } = await api.get('/admin/stats');
    return data;
  },
  async getUsers() {
    const { data } = await api.get('/admin/users');
    return data;
  },
  async toggleUserStatus(userId, isActive) {
    const { data } = await api.patch(`/admin/users/${userId}/status`, { is_active: isActive });
    return data;
  },
  async getAuditLogs() {
    const { data } = await api.get('/admin/audit-logs');
    return data;
  },
};

export default adminService;