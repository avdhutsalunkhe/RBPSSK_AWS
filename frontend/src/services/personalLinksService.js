import { api } from './api';

export const personalLinksService = {
  /**
   * Fetch all personal bookmarks for current authenticated user
   */
  async getLinks() {
    return api.get('/api/personal-links');
  },

  /**
   * Create a new personal bookmark
   * @param {{ title: string, url: string, category?: string, notes?: string }} data
   */
  async createLink(data) {
    return api.post('/api/personal-links', data);
  },

  /**
   * Update an existing personal bookmark
   * @param {string} id
   * @param {{ title: string, url: string, category?: string, notes?: string }} data
   */
  async updateLink(id, data) {
    return api.put(`/api/personal-links/${encodeURIComponent(id)}`, data);
  },

  /**
   * Delete a personal bookmark
   * @param {string} id
   */
  async deleteLink(id) {
    return api.delete(`/api/personal-links/${encodeURIComponent(id)}`);
  }
};
