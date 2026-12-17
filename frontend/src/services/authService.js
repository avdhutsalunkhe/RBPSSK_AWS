import { api } from './api';

export const authService = {
  /**
   * Fetch a fresh CSRF token from server
   */
  async getCsrfToken() {
    return api.get('/api/auth/csrf-token');
  },

  /**
   * Primary user sign-in
   */
  async login(username, password, rememberMe = false) {
    return api.post('/api/auth/login', { username, password, rememberMe });
  },

  /**
   * Complete MFA challenge with 6-digit TOTP or recovery code
   */
  async verifyMfa(tempToken, code) {
    return api.post('/api/auth/mfa/verify', { tempToken, code });
  },

  /**
   * Retrieve active session user profile
   */
  async getCurrentUser() {
    return api.get('/api/auth/me');
  },

  /**
   * Terminate active session and clear cookies
   */
  async logout() {
    return api.post('/api/auth/logout', {});
  },

  /**
   * Unlock credential vault reveal window for 5 minutes
   */
  async reauthenticate(password) {
    return api.post('/api/auth/reauthenticate', { password });
  },

  /**
   * Change current account password
   */
  async changePassword(oldPassword, newPassword) {
    return api.post('/api/auth/change-password', { oldPassword, newPassword });
  },

  /**
   * Generate new TOTP setup secret & QR code
   */
  async enrollMfa() {
    return api.post('/api/auth/mfa/enroll', {});
  },

  /**
   * Confirm initial TOTP code to activate MFA
   */
  async confirmMfa(token, secret) {
    return api.post('/api/auth/mfa/confirm', { token, secret });
  },

  /**
   * Start portal redirect external countdown
   */
  async startExternalTimer() {
    return api.post('/api/auth/start-external-timer', {});
  },

  /**
   * List active sessions for user account
   */
  async getSessions() {
    return api.get('/api/security/sessions');
  },

  /**
   * Terminate specific user session
   */
  async terminateSession(sessionId) {
    return api.delete(`/api/security/sessions/${encodeURIComponent(sessionId)}`);
  }
};
