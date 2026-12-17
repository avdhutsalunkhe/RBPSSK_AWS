import { api } from './api';

export const vaultService = {
  /**
   * Fetch stored credentials for a specific portal
   * @param {string} portalId
   * @param {boolean} reveal - If true, requests plaintext password (requires re-auth)
   */
  async getCredentials(portalId, reveal = false) {
    const query = reveal ? '?reveal=true' : '';
    return api.get(`/api/credentials/${encodeURIComponent(portalId)}${query}`);
  },

  /**
   * Save or update encrypted credentials for a portal
   * @param {string} portalId
   * @param {{ username: string, password?: string, notes?: string }} data
   */
  async saveCredentials(portalId, data) {
    return api.put(`/api/credentials/${encodeURIComponent(portalId)}`, data);
  },

  /**
   * Delete stored credentials for a portal
   * @param {string} portalId
   */
  async deleteCredentials(portalId) {
    return api.delete(`/api/credentials/${encodeURIComponent(portalId)}`);
  }
};
