import { api } from './api';

export const adminService = {
  /**
   * System health & overview metrics
   */
  async getOverview() {
    return api.get('/api/admin/overview');
  },

  // ----------------------------------------------------
  // Portals Management
  // ----------------------------------------------------
  async getPortals() {
    return api.get('/api/admin/portals');
  },

  async createPortal(data) {
    return api.post('/api/admin/portals', data);
  },

  async updatePortal(id, data) {
    return api.put(`/api/admin/portals/${encodeURIComponent(id)}`, data);
  },

  async deletePortal(id) {
    return api.delete(`/api/admin/portals/${encodeURIComponent(id)}`);
  },

  async uploadIcon(file) {
    const formData = new FormData();
    formData.append('icon', file);
    return api.upload('/api/admin/portals/upload-icon', formData);
  },

  // ----------------------------------------------------
  // User Management
  // ----------------------------------------------------
  async getUsers() {
    return api.get('/api/admin/users');
  },

  async createUser(data) {
    return api.post('/api/admin/users', data);
  },

  async updateUser(id, data) {
    return api.put(`/api/admin/users/${encodeURIComponent(id)}`, data);
  },

  async setUserStatus(id, isActive) {
    return api.patch(`/api/admin/users/${encodeURIComponent(id)}/status`, { isActive });
  },

  async deleteUser(id) {
    return api.delete(`/api/admin/users/${encodeURIComponent(id)}`);
  },

  async resetPassword(id, password) {
    return api.post(`/api/admin/users/${encodeURIComponent(id)}/reset-password`, { password });
  },

  async resetMfa(id) {
    return api.post(`/api/admin/users/${encodeURIComponent(id)}/reset-mfa`, {});
  },

  // ----------------------------------------------------
  // Permissions Matrix
  // ----------------------------------------------------
  async getPermissions() {
    return api.get('/api/admin/permissions');
  },

  async updateUserPermissions(userId, portalIds) {
    return api.put(`/api/admin/users/${encodeURIComponent(userId)}/permissions`, { portalIds });
  },

  async bulkUpdatePermissions(updates) {
    return api.post('/api/admin/permissions/bulk', { updates });
  },

  // ----------------------------------------------------
  // Personal Links Oversight
  // ----------------------------------------------------
  async getUserPersonalLinksOverview() {
    return api.get('/api/admin/user-personal-links');
  },

  async getUserPersonalLinks(userId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return api.get(`/api/admin/users/${encodeURIComponent(userId)}/personal-links${query ? `?${query}` : ''}`);
  },

  // ----------------------------------------------------
  // HMAC-Chained Security Events & Audit Logs
  // ----------------------------------------------------
  async getSecurityEvents(params = {}) {
    const query = new URLSearchParams(params).toString();
    return api.get(`/api/admin/security-events${query ? `?${query}` : ''}`);
  },

  // ----------------------------------------------------
  // System Backups & Restores
  // ----------------------------------------------------
  async getBackups() {
    return api.get('/api/backups');
  },

  async createBackup() {
    return api.post('/api/backups/create', {});
  },

  getBackupDownloadUrl(filename) {
    return `/api/backups/${encodeURIComponent(filename)}/download`;
  },

  async deleteBackup(filename) {
    return api.delete(`/api/backups/${encodeURIComponent(filename)}`);
  },

  async restoreBackup(filename) {
    return api.post(`/api/backups/${encodeURIComponent(filename)}/restore`, {});
  }
};
