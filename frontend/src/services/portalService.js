import { api } from './api';

export const portalService = {
  /**
   * Fetch all portals authorized for the current user
   */
  async getPortals() {
    return api.get('/api/portals');
  },

  /**
   * Fetch a single portal by ID (checks assignment)
   */
  async getPortalById(id) {
    return api.get(`/api/portals/${encodeURIComponent(id)}`);
  },

  /**
   * Helper to format portal icon URL
   */
  getIconUrl(filename) {
    if (!filename) return null;
    if (filename.startsWith('http://') || filename.startsWith('https://') || filename.startsWith('/')) {
      return filename;
    }
    return `/api/portals/icons/${encodeURIComponent(filename)}`;
  }
};
