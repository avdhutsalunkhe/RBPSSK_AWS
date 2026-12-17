import { api } from './api';

export const centralPortalService = {
  async getMeta() {
    return api.get('/api/central-portal/meta');
  },

  async getSummary(params = {}) {
    const clean = {};
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') clean[k] = v;
    }
    const query = new URLSearchParams(clean).toString();
    return api.get(`/api/central-portal/summary${query ? `?${query}` : ''}`);
  },

  async getRecords(params = {}) {
    const clean = {};
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') clean[k] = v;
    }
    const query = new URLSearchParams(clean).toString();
    return api.get(`/api/central-portal/records${query ? `?${query}` : ''}`);
  },

  async saveManualRecord(data) {
    return api.post('/api/central-portal/records', data);
  },

  getTemplateUrl() {
    return '/api/central-portal/template';
  },

  async previewUpload(file) {
    const formData = new FormData();
    formData.append('file', file);
    return api.upload('/api/central-portal/upload/preview', formData);
  },

  async commitUpload({ previewToken, importValidOnly = false }) {
    return api.post('/api/central-portal/upload/commit', { previewToken, importValidOnly });
  },

  async getBatches() {
    return api.get('/api/central-portal/batches');
  },

  async rollbackBatch(batchId) {
    return api.post(`/api/central-portal/batches/${encodeURIComponent(batchId)}/rollback`, {});
  }
};
