import { api } from './api';

export const attendanceService = {
  async getMyCalendar(month, employeeId = null) {
    const params = new URLSearchParams();
    if (month) params.append('month', month);
    if (employeeId) params.append('employeeId', employeeId);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    return api.get(`/api/attendance/my-calendar${queryString}`);
  },

  async getAllUsersReport(month, unit = '') {
    const params = new URLSearchParams();
    if (month) params.append('month', month);
    if (unit && unit !== 'ALL') params.append('unit', unit);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    return api.get(`/api/attendance/all-report${queryString}`);
  },

  async getEmployees() {
    return api.get('/api/attendance/employees');
  },

  async getMeta() {
    return api.get('/api/attendance/meta');
  },

  async syncFromMssql(month) {
    return api.post('/api/attendance/sync', { month });
  },

  async getStatus() {
    return api.get('/api/attendance/status');
  }
};
