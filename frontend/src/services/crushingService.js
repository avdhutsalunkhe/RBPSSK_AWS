import { api } from './api';

export const crushingService = {
  /**
   * Fetch Power BI KPI analytics and filtered summary
   */
  async getAnalytics(params = {}) {
    const query = new URLSearchParams(params).toString();
    return api.get(`/api/crushing/analytics${query ? `?${query}` : ''}`);
  },

  /**
   * Fetch metadata: seasons, factory units, active season, date extents
   */
  async getMeta() {
    return api.get('/api/crushing/meta');
  },

  /**
   * Day-wise crushing report
   */
  async getDayWiseReport(params = {}) {
    const query = new URLSearchParams(params).toString();
    return api.get(`/api/crushing/reports/day-wise${query ? `?${query}` : ''}`);
  },

  /**
   * Week-wise crushing report
   */
  async getWeekWiseReport(params = {}) {
    const query = new URLSearchParams(params).toString();
    return api.get(`/api/crushing/reports/week-wise${query ? `?${query}` : ''}`);
  },

  /**
   * Month-wise crushing report
   */
  async getMonthWiseReport(params = {}) {
    const query = new URLSearchParams(params).toString();
    return api.get(`/api/crushing/reports/month-wise${query ? `?${query}` : ''}`);
  },

  /**
   * Season-wise comparative report
   */
  async getSeasonWiseReport() {
    return api.get('/api/crushing/reports/season-wise');
  },

  /**
   * Unit-wise comparative performance report
   */
  async getUnitWiseReport(params = {}) {
    const query = new URLSearchParams(params).toString();
    return api.get(`/api/crushing/reports/unit-wise${query ? `?${query}` : ''}`);
  },

  /**
   * URL for downloading blank Excel template
   */
  getExcelTemplateUrl() {
    return '/api/crushing/template/excel';
  },

  /**
   * URL for exporting filtered records to Excel
   */
  getExportExcelUrl(params = {}) {
    const query = new URLSearchParams(params).toString();
    return `/api/crushing/export/excel${query ? `?${query}` : ''}`;
  },

  /**
   * Upload Excel spreadsheet for dry-run validation preview
   * @param {File} file
   */
  async importExcel(file, duplicateStrategy = 'overwrite') {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('duplicateStrategy', duplicateStrategy);
    return api.upload('/api/crushing/import', formData);
  },

  /**
   * Preview Excel file rows and identify duplicates/errors
   * @param {File} file
   */
  async previewImport(file) {
    const formData = new FormData();
    formData.append('file', file);
    return api.upload('/api/crushing/import/preview', formData);
  },

  /**
   * Commit a verified preview batch into database
   * @param {string} batchId
   */
  async commitImport(batchId) {
    return api.post('/api/crushing/import/commit', { batchId });
  },

  /**
   * List historical import batches
   */
  async getImportBatches() {
    return api.get('/api/crushing/import/batches');
  },

  /**
   * Export failed rows for a batch
   */
  getFailedRecordsExportUrl(batchId) {
    return `/api/crushing/import/batches/${encodeURIComponent(batchId)}/errors/export`;
  },

  /**
   * Factory units management
   */
  async getUnits() {
    return api.get('/api/crushing/units');
  },

  async createUnit(data) {
    return api.post('/api/crushing/units', data);
  },

  async updateUnit(id, data) {
    return api.put(`/api/crushing/units/${encodeURIComponent(id)}`, data);
  },

  async deleteUnit(id) {
    return api.delete(`/api/crushing/units/${encodeURIComponent(id)}`);
  },

  /**
   * Daily Crushing Email Notification System APIs
   */
  async getEmailReportData(params = {}) {
    const query = new URLSearchParams(params).toString();
    return api.get(`/api/crushing/email/data${query ? `?${query}` : ''}`);
  },

  async getEmailDataStatus(params = {}) {
    const clean = {};
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') clean[k] = v;
    }
    const query = new URLSearchParams(clean).toString();
    return api.get(`/api/crushing/email/data-status${query ? `?${query}` : ''}`);
  },

  getEmailPreviewUrl(params = {}) {
    const clean = { _t: Date.now() };
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '' && v !== 'undefined' && v !== 'null') {
        clean[k] = v;
      }
    }
    const query = new URLSearchParams(clean).toString();
    return `/api/crushing/email/preview-html?${query}`;
  },

  async sendManualEmail(data = {}) {
    return api.post('/api/crushing/email/send-manual', data);
  },

  async testSmtp(data = {}) {
    return api.post('/api/crushing/email/test-smtp', data);
  },

  async getEmailSettings() {
    return api.get('/api/crushing/email/settings');
  },

  async updateEmailSettings(data) {
    return api.put('/api/crushing/email/settings', data);
  },

  async getEmailLogs(params = {}) {
    const cleanParams = {};
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '' && v !== 'undefined' && v !== 'null') {
        cleanParams[k] = v;
      }
    }
    const query = new URLSearchParams(cleanParams).toString();
    return api.get(`/api/crushing/email/logs${query ? `?${query}` : ''}`);
  }
};
