/**
 * Secure Centralized Portal & Credential Management System
 * Production-Grade Vanilla JavaScript Controller
 */

'use strict';

// ==========================================================================
// CRITICAL CYBER SECURITY: Clean any exposed credentials from browser URL & history
// ==========================================================================
(function scrubUrlCredentials() {
  try {
    if (window.location.search) {
      const params = new URLSearchParams(window.location.search);
      if (params.has('password') || params.has('pass') || params.has('pwd') || params.has('username')) {
        // Strip out the sensitive parameters
        params.delete('password');
        params.delete('pass');
        params.delete('pwd');
        params.delete('username');
        
        const newSearch = params.toString() ? `?${params.toString()}` : '';
        const cleanUrl = window.location.pathname + newSearch + window.location.hash;
        window.history.replaceState(null, document.title, cleanUrl);
      }
    }
  } catch (e) {}
})();

// ==========================================================================
// 1. APPLICATION STATE
// ==========================================================================
const state = {
  currentUser: null,
  csrfToken: null,
  authorizedPortals: [],
  categoryFilter: 'ALL',
  searchQuery: '',
  allAdminPortals: [],
  allAdminUsers: [],
  adminOverviewData: null,
  reauthCallback: null, // Callback to resume after successful re-auth
  vaultSessionActiveUntil: 0,
  vaultLockTimeoutTimer: null,

  // User Personal Links State
  userPersonalLinks: [],
  userPersonalLinksCategories: [],
  plinksCategoryFilter: 'ALL',
  plinksSearchQuery: '',
  plinkPendingDeleteId: null,

  // Admin User Personal Links State
  adminPlinksUsers: [],
  adminPlinksSelectedUserId: null,
  adminPlinksPage: 1,
  adminPlinksTotalPages: 1,
  adminPlinksCategoryFilter: 'ALL',
  adminPlinksQuery: '',
  adminPlinksSort: 'newest'
};

// SVG Icon Helpers for Portal Cards
const ICONS = {
  globe: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
  code: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
  cloud: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>',
  shield: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  headphones: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>',
  "user-check": '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/></svg>',
  "check-square": '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  "book-open": '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
  briefcase: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>',
  layers: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
  grid: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>',
  activity: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
  bell: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
  "dollar-sign": '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
  "credit-card": '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>',
  send: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',
  "life-buoy": '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><line x1="4.93" y1="4.93" x2="9.17" y2="9.17"/><line x1="14.83" y1="14.83" x2="19.07" y2="19.07"/><line x1="14.83" y1="9.17" x2="19.07" y2="4.93"/><line x1="14.83" y1="9.17" x2="19.07" y2="4.93"/><line x1="4.93" y1="19.07" x2="9.17" y2="14.83"/></svg>',
  "bar-chart-2": '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
  "file-text": '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>',
  layout: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>',
  "message-square": '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  video: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>'
};

function getIconSvg(iconKey) {
  return ICONS[iconKey] || ICONS.globe;
}

// Base URL handler: if user double clicks index.html (file://), point to http://192.168.1.91:7050
const API_BASE = (window.location.protocol === 'file:' || !window.location.host)
  ? 'http://[IP_ADDRESS]'
  : '';

/**
 * Validate password complexity:
 * Minimum 9 characters, at least 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special character
 */
function validatePasswordComplexity(password) {
  if (typeof password !== 'string') {
    return { valid: false, error: 'Password is required' };
  }
  if (password.length < 9) {
    return { valid: false, error: 'Password must be at least 9 characters' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one uppercase letter (A-Z)' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one lowercase letter (a-z)' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one number (0-9)' };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one special character (!@#$%^&* etc.)' };
  }
  return { valid: true };
}

// ==========================================================================
// 2. HTTP CLIENT WITH CSRF & SECURITY GUARDS
// ==========================================================================
async function api(endpoint, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = { ...options.headers };

  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  // Attach CSRF Token for state-changing operations
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && state.csrfToken) {
    headers['X-CSRF-Token'] = state.csrfToken;
  }

  const fetchOptions = {
    method,
    headers,
    credentials: (window.location.protocol === 'file:') ? 'include' : 'same-origin'
  };

  if (options.body) {
    fetchOptions.body = (options.body instanceof FormData) ? options.body : JSON.stringify(options.body);
  }

  const fullUrl = endpoint.startsWith('http') ? endpoint : `${API_BASE}${endpoint}`;

  try {
    const response = await fetch(fullUrl, fetchOptions);

    // Check for session invalidation (401)
    if (response.status === 401 && endpoint !== '/api/auth/login' && endpoint !== '/api/auth/me') {
      if (state.currentUser !== null) {
        showToast('Your session has expired. Please sign in again.', 'error');
      }
      state.currentUser = null;
      state.authorizedPortals = [];
      state.csrfToken = null;
      localStorage.removeItem('rbpssk_security_deadline');
      localStorage.removeItem('rbpssk_security_portal');
      const banner = document.getElementById('portal-security-timer-banner');
      if (banner) banner.remove();
      showLoginView();
      return {};
    }

    const contentType = response.headers.get('content-type') || '';
    let result = null;
    if (contentType.includes('application/json')) {
      result = await response.json();
    } else {
      result = await response.text();
    }

    if (!response.ok) {
      const errorMsg = (result && result.error) ? result.error : `Request failed with status ${response.status}`;
      const err = new Error(errorMsg);
      err.status = response.status;
      err.data = result;
      throw err;
    }

    // Refresh CSRF token if returned in response
    if (result && result.csrfToken) {
      state.csrfToken = result.csrfToken;
    }

    return result;
  } catch (err) {
    throw err;
  }
}

// ==========================================================================
// 3. TOAST NOTIFICATIONS & SAFE DOM RENDERING
// ==========================================================================
function showToast(message, type = 'info', duration = 3500) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  const iconSpan = document.createElement('span');
  iconSpan.textContent = type === 'success' ? '✓' : type === 'error' ? '✕' : 'ℹ';

  const textSpan = document.createElement('span');
  textSpan.textContent = message;

  toast.appendChild(iconSpan);
  toast.appendChild(textSpan);
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 200);
  }, duration);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ==========================================================================
// 3. NAVIGATION, SAME-TAB ROUTING & PAGE STATE PRESERVATION
// ==========================================================================
const TABS = {
  'dashboard': 'My Portals',
  'personal-links': 'Personal Links',
  'admin': 'Admin Panel',
  'crushing': 'Sugarcane Crushing Analytics'
};

const PORTAL_STATE_KEY = 'rbpssk_saved_portal_state';
const RETURN_URL_KEY = 'rbpssk_auth_return_url';

function isSafeUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || trimmed.includes('\\')) {
    return false;
  }

  // Safe internal hash or relative paths
  if (trimmed.startsWith('#')) {
    return /^#[a-zA-Z0-9_\-\/?&=]+$/.test(trimmed);
  }
  if (trimmed.startsWith('/')) {
    try {
      const parsed = new URL(trimmed, window.location.origin);
      return parsed.origin === window.location.origin;
    } catch (e) {
      return false;
    }
  }

  try {
    const parsed = new URL(trimmed, window.location.origin);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (e) {
    return false;
  }
}

function isValidInternalReturnUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || trimmed.includes('\\')) {
    return false;
  }
  if (trimmed.startsWith('#')) {
    return /^#[a-zA-Z0-9_\-\/?&=]+$/.test(trimmed);
  }
  if (trimmed.startsWith('/')) {
    try {
      const parsed = new URL(trimmed, window.location.origin);
      return parsed.origin === window.location.origin;
    } catch (e) {
      return false;
    }
  }
  return false;
}

function captureCurrentPageState() {
  const searchInput = document.getElementById('portal-search-input');
  const query = searchInput ? searchInput.value : (state.searchQuery || '');
  return {
    tab: state.activeTab || 'dashboard',
    categoryFilter: state.categoryFilter || 'ALL',
    searchQuery: query,
    scrollX: window.scrollX || window.pageXOffset || 0,
    scrollY: window.scrollY || window.pageYOffset || 0,
    plinksCategoryFilter: state.plinksCategoryFilter || 'ALL',
    plinksSearchQuery: state.plinksSearchQuery || '',
    timestamp: Date.now()
  };
}

function saveCurrentPageState() {
  try {
    const pageState = captureCurrentPageState();
    sessionStorage.setItem(PORTAL_STATE_KEY, JSON.stringify(pageState));
    return pageState;
  } catch (e) {
    return null;
  }
}

function getSavedPageState() {
  try {
    const raw = sessionStorage.getItem(PORTAL_STATE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return null;
}

function restoreDashboardState(restoredState) {
  if (!restoredState) return;

  if (restoredState.categoryFilter) {
    state.categoryFilter = restoredState.categoryFilter;
  }
  if (typeof restoredState.searchQuery === 'string') {
    state.searchQuery = restoredState.searchQuery;
    const searchInput = document.getElementById('portal-search-input');
    const btnClearSearch = document.getElementById('btn-clear-search');
    const portalSearchKbd = document.getElementById('portal-search-kbd');
    if (searchInput) searchInput.value = state.searchQuery;
    if (btnClearSearch) btnClearSearch.classList.toggle('hidden', !state.searchQuery);
    if (portalSearchKbd) portalSearchKbd.classList.toggle('hidden', !!state.searchQuery);
  }

  // Update active category pill
  document.querySelectorAll('.category-pill').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.category === state.categoryFilter);
  });

  renderPortalCards();

  if (typeof restoredState.scrollY === 'number' && restoredState.scrollY > 0) {
    requestAnimationFrame(() => {
      window.scrollTo({
        top: restoredState.scrollY,
        left: restoredState.scrollX || 0,
        behavior: 'instant'
      });
      setTimeout(() => {
        window.scrollTo({
          top: restoredState.scrollY,
          left: restoredState.scrollX || 0,
          behavior: 'instant'
        });
      }, 50);
    });
  }
}

function applyNavTab(targetTab, titleText, restoreState = null) {
  state.activeTab = targetTab;
  const tabs = ['dashboard', 'personal-links', 'admin', 'crushing'];
  tabs.forEach(t => {
    const btn = document.getElementById(`tab-nav-${t}`);
    const sec = document.getElementById(`section-${t}`);
    if (btn) btn.classList.toggle('active', t === targetTab);
    if (sec) sec.classList.toggle('hidden', t !== targetTab);
  });

  const headerPageTitle = document.getElementById('header-page-title');
  if (headerPageTitle) headerPageTitle.textContent = titleText || TABS[targetTab] || 'My Portals';
  closeSidebarDrawer();

  if (targetTab === 'dashboard') {
    if (restoreState) {
      restoreDashboardState(restoreState);
    } else {
      renderPortalCards();
    }
  } else if (targetTab === 'crushing') {
    if (typeof loadCrushingData === 'function') loadCrushingData();
  } else if (targetTab === 'personal-links') {
    if (typeof loadPersonalLinks === 'function') loadPersonalLinks();
  } else if (targetTab === 'admin') {
    if (typeof loadAdminOverview === 'function') loadAdminOverview();
  }
}

function navigateToTab(targetTab, titleText, options = {}) {
  const { push = true, restoreState = null, skipUrl = false } = options;
  if (!TABS[targetTab]) targetTab = 'dashboard';
  if (!titleText) titleText = TABS[targetTab];

  // Prevent duplicate browser history entries if already on the requested tab
  if (state.activeTab === targetTab && !restoreState) {
    return;
  }

  // Save current tab state before departing
  saveCurrentPageState();

  if (push && !skipUrl) {
    const params = new URLSearchParams(window.location.search);
    if (targetTab === 'dashboard') {
      params.delete('tab');
      if (state.categoryFilter && state.categoryFilter !== 'ALL') {
        params.set('cat', state.categoryFilter);
      } else {
        params.delete('cat');
      }
      if (state.searchQuery) {
        params.set('q', state.searchQuery);
      } else {
        params.delete('q');
      }
    } else {
      params.set('tab', targetTab);
      params.delete('cat');
      params.delete('q');
    }
    const searchStr = params.toString() ? `?${params.toString()}` : '';
    const newUrl = `${window.location.pathname}${searchStr}${window.location.hash || ''}`;

    const historyState = {
      tab: targetTab,
      categoryFilter: targetTab === 'dashboard' ? state.categoryFilter : 'ALL',
      searchQuery: targetTab === 'dashboard' ? state.searchQuery : '',
      scrollY: targetTab === 'dashboard' ? (window.scrollY || 0) : 0,
      scrollX: targetTab === 'dashboard' ? (window.scrollX || 0) : 0
    };

    window.history.pushState(historyState, titleText, newUrl);
  }

  applyNavTab(targetTab, titleText, restoreState);
}

function navigateToExternalUrl(url) {
  if (!url || !isSafeUrl(url)) {
    console.warn('[Navigation] Blocked unsafe or invalid URL:', url);
    return false;
  }

  // 1. Capture and save current page state so browser back restores it
  saveCurrentPageState();

  // 2. Open destination website in the SAME active browser tab with native window.location.assign
  window.location.assign(url);
  return true;
}

function navigateToSafeUrl(url) {
  if (!url || !isSafeUrl(url)) {
    console.warn('[Navigation] Blocked unsafe or invalid URL:', url);
    return false;
  }

  const trimmed = url.trim();

  // Handle internal hash/tab switching
  if (trimmed.startsWith('#')) {
    const tabName = trimmed.substring(1);
    if (TABS[tabName]) {
      navigateToTab(tabName, TABS[tabName], { push: true });
      return true;
    }
  }

  return navigateToExternalUrl(trimmed);
}

// ==========================================================================
// 4. AUTHENTICATION & SESSION MANAGEMENT
// ==========================================================================
async function performSignOut(message = 'Signed out securely') {
  localStorage.removeItem('rbpssk_security_deadline');
  localStorage.removeItem('rbpssk_security_portal');
  sessionStorage.removeItem(PORTAL_STATE_KEY);
  sessionStorage.removeItem(RETURN_URL_KEY);
  const banner = document.getElementById('portal-security-timer-banner');
  if (banner) banner.remove();

  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch (err) {}

  state.currentUser = null;
  state.authorizedPortals = [];
  state.csrfToken = null;
  showToast(message, 'info');
  showLoginView();
}

async function checkAuthSession() {
  const urlParams = new URLSearchParams(window.location.search);
  const isFromLogout = urlParams.get('source') === 'external_logout' || urlParams.get('ref') === 'logout';

  try {
    const data = await api('/api/auth/me');
    if (data && data.user) {
      if (data.user.mfaEnabled && !data.mfaVerified) {
        if (data.csrfToken) state.csrfToken = data.csrfToken;
        showLoginView();
        promptMfaVerification(data.user);
        return;
      }
      state.currentUser = data.user;
      state.csrfToken = data.csrfToken;
      await onUserAuthenticated();

      if (isFromLogout) {
        showToast(`Centralized Portal session is Active (${data.user.displayName || data.user.username})`, 'info', 5000);
      }
    } else {
      const currentPath = window.location.pathname + window.location.search + window.location.hash;
      if (isValidInternalReturnUrl(currentPath) && currentPath !== '/' && currentPath !== '') {
        sessionStorage.setItem(RETURN_URL_KEY, currentPath);
      }
      showLoginView();
      if (isFromLogout) {
        showToast('You are signed out of the Centralized Portal.', 'info', 5000);
      }
    }
  } catch (err) {
    const currentPath = window.location.pathname + window.location.search + window.location.hash;
    if (isValidInternalReturnUrl(currentPath) && currentPath !== '/' && currentPath !== '') {
      sessionStorage.setItem(RETURN_URL_KEY, currentPath);
    }
    showLoginView();
    if (isFromLogout) {
      showToast('You are signed out of the Centralized Portal.', 'info', 5000);
    }
  }
}

function showLoginView() {
  const loginView = document.getElementById('login-view');
  const appView = document.getElementById('app-view');
  if (loginView) {
    loginView.classList.remove('hidden');
    loginView.removeAttribute('hidden');
  }
  if (appView) {
    appView.classList.add('hidden');
    appView.setAttribute('hidden', '');
  }

  // Load remembered username if present
  const savedUser = localStorage.getItem('rbpssk_remember_user');
  if (savedUser) {
    document.getElementById('login-username').value = savedUser;
    document.getElementById('login-remember-me').checked = true;
    document.getElementById('login-password').focus();
  }
}

// Alias for backwards compatibility with any session expiration handlers
function renderAppViews() {
  showLoginView();
}

async function onUserAuthenticated() {
  const loginView = document.getElementById('login-view');
  const appView = document.getElementById('app-view');
  if (loginView) {
    loginView.classList.add('hidden');
    loginView.setAttribute('hidden', '');
  }
  if (appView) {
    appView.classList.remove('hidden');
    appView.removeAttribute('hidden');
  }

  // Update Header User Profile UI
  const user = state.currentUser;
  const initials = (user.displayName || user.username || 'U')
    .split(' ')
    .map(n => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  document.getElementById('header-user-avatar').textContent = initials;
  document.getElementById('header-user-name').textContent = user.displayName || user.username;
  document.getElementById('header-user-role').textContent = user.role === 'admin' ? 'Administrator' : 'Employee';
  document.getElementById('welcome-user-name').textContent = user.displayName || user.username;

  document.getElementById('menu-user-display').textContent = user.displayName;
  document.getElementById('menu-user-dept').textContent = user.department || 'Organization';
  document.getElementById('menu-user-id').textContent = `ID: ${user.employeeId || 'N/A'}`;

  // MFA Status Pill
  const mfaPill = document.getElementById('menu-mfa-status-pill');
  if (user.mfaEnabled) {
    mfaPill.textContent = 'Active';
    mfaPill.className = 'pill-mfa pill-on';
  } else {
    mfaPill.textContent = 'Off';
    mfaPill.className = 'pill-mfa pill-off';
  }

  // Crushing Tab Visibility
  const crushingTab = document.getElementById('tab-nav-crushing');
  const crushingStatPill = document.getElementById('dash-crushing-stat-pill');
  const hasCrushingAccess = user.canAccessCrushing === true || user.username === '2668';

  if (hasCrushingAccess) {
    if (crushingTab) crushingTab.classList.remove('hidden');
    if (crushingStatPill) crushingStatPill.classList.remove('hidden');
  } else {
    if (crushingTab) crushingTab.classList.add('hidden');
    if (crushingStatPill) crushingStatPill.classList.add('hidden');
  }

  // Admin Tab Visibility
  const adminTab = document.getElementById('tab-nav-admin');
  const crushingRoleBadge = document.getElementById('badge-crushing-role');

  if (user.role === 'admin') {
    if (adminTab) adminTab.classList.remove('hidden');
    if (crushingRoleBadge) {
      crushingRoleBadge.textContent = 'Admin';
      crushingRoleBadge.style.background = '#fef3c7';
      crushingRoleBadge.style.color = '#b45309';
    }
    document.querySelectorAll('.admin-only-btn, .admin-only-tab').forEach(el => el.classList.remove('hidden'));
  } else {
    if (adminTab) adminTab.classList.add('hidden');
    if (crushingRoleBadge) {
      crushingRoleBadge.textContent = 'View Only';
      crushingRoleBadge.style.background = '#e0f2fe';
      crushingRoleBadge.style.color = '#0369a1';
    }
    document.querySelectorAll('.admin-only-btn, .admin-only-tab').forEach(el => el.classList.add('hidden'));
  }

  // Read saved state or URL parameters for tab and state restoration
  const savedState = getSavedPageState();
  const urlParams = new URLSearchParams(window.location.search);
  const initialTab = (history.state && history.state.tab) || urlParams.get('tab') || (savedState && savedState.tab) || 'dashboard';
  const initialTitle = TABS[initialTab] || 'My Portals';

  // Restore dashboard filters
  state.categoryFilter = (history.state && history.state.categoryFilter) || urlParams.get('cat') || (savedState && savedState.categoryFilter) || 'ALL';
  state.searchQuery = (history.state && history.state.searchQuery) || urlParams.get('q') || (savedState && savedState.searchQuery) || '';

  const searchInput = document.getElementById('portal-search-input');
  const btnClearSearch = document.getElementById('btn-clear-search');
  const portalSearchKbd = document.getElementById('portal-search-kbd');
  if (searchInput && state.searchQuery) {
    searchInput.value = state.searchQuery;
    if (btnClearSearch) btnClearSearch.classList.remove('hidden');
    if (portalSearchKbd) portalSearchKbd.classList.add('hidden');
  }

  // Activate target tab UI
  applyNavTab(initialTab, initialTitle, initialTab === 'dashboard' ? (savedState || { categoryFilter: state.categoryFilter, searchQuery: state.searchQuery }) : null);

  // Load Authorized Portals & Personal Links in parallel
  await Promise.all([loadUserPortals(), loadPersonalLinks()]);

  // Restore scroll position after initial rendering if returning to dashboard
  if (initialTab === 'dashboard' && savedState && typeof savedState.scrollY === 'number' && savedState.scrollY > 0) {
    restoreDashboardState(savedState);
  }
}

// Login Form Submit
document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  const rememberMe = document.getElementById('login-remember-me').checked;

  const alertBox = document.getElementById('login-alert');
  const alertText = document.getElementById('login-alert-text');
  const spinner = document.getElementById('login-spinner');
  const btnSubmit = document.getElementById('btn-login-submit');

  if (!username || !password) {
    alertText.textContent = 'Please enter both username and password';
    alertBox.classList.remove('hidden');
    return;
  }

  alertBox.classList.add('hidden');
  spinner.classList.remove('hidden');
  btnSubmit.disabled = true;

  try {
    const res = await api('/api/auth/login', {
      method: 'POST',
      body: { username, password, rememberMe }
    });

    if (rememberMe) {
      localStorage.setItem('rbpssk_remember_user', username);
    } else {
      localStorage.removeItem('rbpssk_remember_user');
    }

    if (res.mfaRequired) {
      if (res.csrfToken) {
        state.csrfToken = res.csrfToken;
      }
      // Prompt for MFA Code
      promptMfaVerification(res.user);
      return;
    }

    state.currentUser = res.user;
    state.csrfToken = res.csrfToken;
    showToast('Signed in successfully', 'success');

    // Check for preserved return URL
    let returnUrl = sessionStorage.getItem(RETURN_URL_KEY);
    sessionStorage.removeItem(RETURN_URL_KEY);
    if (!returnUrl) {
      const urlParams = new URLSearchParams(window.location.search);
      const paramReturn = urlParams.get('returnUrl') || urlParams.get('redirect');
      if (paramReturn && isValidInternalReturnUrl(paramReturn)) {
        returnUrl = paramReturn;
      }
    }

    if (returnUrl && isValidInternalReturnUrl(returnUrl)) {
      try {
        const parsed = new URL(returnUrl, window.location.origin);
        const tabParam = parsed.searchParams.get('tab');
        const hashTab = parsed.hash ? parsed.hash.replace('#', '') : null;
        const targetTab = tabParam || hashTab || 'dashboard';
        await onUserAuthenticated();
        if (targetTab !== 'dashboard') {
          navigateToTab(targetTab, TABS[targetTab] || 'My Portals', { push: true });
        }
      } catch (e) {
        await onUserAuthenticated();
      }
    } else {
      await onUserAuthenticated();
    }
  } catch (err) {
    alertText.textContent = err.message || 'Invalid credentials or account locked';
    alertBox.classList.remove('hidden');
  } finally {
    spinner.classList.add('hidden');
    btnSubmit.disabled = false;
  }
});

// ==========================================
// MFA LOGIN VERIFICATION
// ==========================================
function promptMfaVerification(user) {
  state.pendingMfaUser = user;
  const mfaInput = document.getElementById('mfa-verify-code');
  const alertBox = document.getElementById('mfa-verify-alert');
  const userPrompt = document.getElementById('mfa-verify-user-prompt');

  if (mfaInput) mfaInput.value = '';
  if (alertBox) alertBox.classList.add('hidden');
  if (userPrompt && user) {
    userPrompt.textContent = `Verification for ${user.displayName || user.username}`;
  }

  openModal('modal-mfa-verify');
  setTimeout(() => {
    if (mfaInput) mfaInput.focus();
  }, 100);
}

document.getElementById('form-mfa-verify')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const codeInput = document.getElementById('mfa-verify-code');
  const alertBox = document.getElementById('mfa-verify-alert');
  const alertText = document.getElementById('mfa-verify-alert-text');
  const spinner = document.getElementById('mfa-verify-spinner');
  const btnSubmit = document.getElementById('btn-submit-mfa-verify');

  const code = (codeInput?.value || '').trim();
  if (!code) {
    if (alertText) alertText.textContent = 'Please enter your 6-digit authenticator code or recovery code';
    if (alertBox) alertBox.classList.remove('hidden');
    codeInput?.focus();
    return;
  }

  if (alertBox) alertBox.classList.add('hidden');
  if (spinner) spinner.classList.remove('hidden');
  if (btnSubmit) btnSubmit.disabled = true;

  try {
    const res = await api('/api/auth/mfa/verify', {
      method: 'POST',
      body: { code }
    });

    closeModal('modal-mfa-verify');
    state.currentUser = res.user;
    if (res.csrfToken) {
      state.csrfToken = res.csrfToken;
    }
    state.pendingMfaUser = null;

    if (res.recoveryCodeUsed) {
      showToast(`Signed in with recovery code! (${res.remainingRecoveryCodes} code(s) remaining)`, 'warning', 6000);
    } else {
      showToast('Signed in successfully', 'success');
    }

    await onUserAuthenticated();
  } catch (err) {
    if (alertText) alertText.textContent = err.message || 'Invalid verification code. Please check your authenticator app.';
    if (alertBox) alertBox.classList.remove('hidden');
    codeInput?.select();
  } finally {
    if (spinner) spinner.classList.add('hidden');
    if (btnSubmit) btnSubmit.disabled = false;
  }
});

const handleMfaCancel = async () => {
  closeModal('modal-mfa-verify');
  state.pendingMfaUser = null;
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch (_) {}
  showLoginView();
};

document.getElementById('btn-cancel-mfa-verify')?.addEventListener('click', handleMfaCancel);
document.getElementById('btn-close-mfa-verify')?.addEventListener('click', handleMfaCancel);

// Toggle Password Visibility
document.getElementById('btn-toggle-login-pwd').addEventListener('click', () => {
  const pwdInput = document.getElementById('login-password');
  pwdInput.type = pwdInput.type === 'password' ? 'text' : 'password';
});

document.getElementById('btn-toggle-vault-pwd').addEventListener('click', () => {
  const pwdInput = document.getElementById('vault-password');
  pwdInput.type = pwdInput.type === 'password' ? 'text' : 'password';
});

// User Profile Menu Dropdown Toggle
const userMenuBtn = document.getElementById('btn-user-profile-menu');
const userDropdown = document.getElementById('user-dropdown-menu');

userMenuBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  userDropdown.classList.toggle('hidden');
  userMenuBtn.setAttribute('aria-expanded', !userDropdown.classList.contains('hidden'));
});

document.addEventListener('click', () => {
  if (!userDropdown.classList.contains('hidden')) {
    userDropdown.classList.add('hidden');
    userMenuBtn.setAttribute('aria-expanded', 'false');
  }
});

// Logout Handler
document.getElementById('menu-item-logout').addEventListener('click', async () => {
  await performSignOut('Signed out securely');
});

// ==========================================================================
// SIDEBAR DRAWER CONTROLLER
// ==========================================================================
const appViewEl = document.getElementById('app-view');
const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
const btnCloseSidebar = document.getElementById('btn-close-sidebar');
const sidebarBackdrop = document.getElementById('sidebar-backdrop');
const headerPageTitle = document.getElementById('header-page-title');

function toggleSidebarDrawer() {
  if (!appViewEl) return;
  if (window.innerWidth <= 991) {
    appViewEl.classList.toggle('drawer-open');
  } else {
    appViewEl.classList.toggle('sidebar-collapsed');
  }
}

function closeSidebarDrawer() {
  if (appViewEl) {
    appViewEl.classList.remove('drawer-open');
  }
}

if (btnToggleSidebar) {
  btnToggleSidebar.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleSidebarDrawer();
  });
}

if (btnCloseSidebar) {
  btnCloseSidebar.addEventListener('click', closeSidebarDrawer);
}

if (sidebarBackdrop) {
  sidebarBackdrop.addEventListener('click', closeSidebarDrawer);
}

window.addEventListener('resize', () => {
  if (window.innerWidth > 991) {
    closeSidebarDrawer();
  }
});

// Navigation Tabs Switcher Helper
function setActiveNavTab(targetTab, titleText, options = { push: true }) {
  navigateToTab(targetTab, titleText, options);
}

document.getElementById('tab-nav-dashboard').addEventListener('click', () => {
  navigateToTab('dashboard', 'My Portals');
});

document.getElementById('tab-nav-personal-links').addEventListener('click', () => {
  navigateToTab('personal-links', 'Personal Links');
});

document.getElementById('tab-nav-admin').addEventListener('click', () => {
  navigateToTab('admin', 'Admin Panel');
});

document.getElementById('tab-nav-crushing')?.addEventListener('click', () => {
  navigateToTab('crushing', 'Sugarcane Crushing Analytics');
});

document.getElementById('dash-crushing-stat-pill')?.addEventListener('click', () => {
  navigateToTab('crushing', 'Sugarcane Crushing Analytics');
});

// ==========================================================================
// 5. USER DASHBOARD & PORTAL CARDS
// ==========================================================================
const crushingModulePortal = {
  id: 'portal-sugarcane-crushing',
  name: 'Sugarcane Crushing Report',
  category: 'RBPSSK',
  department: 'Operations',
  description: 'Enterprise cane crushing analytics with unit-wise, day-wise, week-wise, month-wise, and seasonal reports.',
  isCrushingModule: true,
  image: 'https://images.unsplash.com/photo-1595878715977-2e8f8df18ea8?auto=format&fit=crop&w=600&q=80',
  requiresAuth: false
};

async function loadDashboardCrushingSummary() {
  try {
    const res = await api('/api/crushing/analytics');
    const daily = (res && res.kpis && (res.kpis.todayCrushing ?? res.kpis.dailyCrushing)) ?? 0;
    const formatted = Number(daily).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' MT';
    const statEl = document.getElementById('dash-total-crushing-val');
    if (statEl) {
      statEl.textContent = formatted;
    }
    const cardEl = document.getElementById('crush-card-total-val');
    if (cardEl) {
      const total = (res && res.kpis && (res.kpis.totalCrushing ?? res.kpis.currentSeasonCrushing)) || 0;
      cardEl.textContent = Number(total).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' MT';
    }
  } catch (err) {
    const statEl = document.getElementById('dash-total-crushing-val');
    if (statEl) statEl.textContent = '0.00 MT';
  }
}

async function loadUserPortals() {
  try {
    const res = await api('/api/portals');
    const rawPortals = res.portals || [];

    // Set genuine authorized user portals without inflating the count
    state.authorizedPortals = rawPortals;
    document.getElementById('dash-portal-count').textContent = state.authorizedPortals.length;

    buildCategoryPills();
    renderPortalCards();

    // Fetch and display real-time total sum of all units crushing
    loadDashboardCrushingSummary();
  } catch (err) {
    showToast('Failed to load authorized portals', 'error');
  }
}

function buildCategoryPills() {
  const container = document.getElementById('category-pills-container');
  container.innerHTML = '';

  // Extract unique categories from portals
  const categories = new Set(['ALL']);
  state.authorizedPortals.forEach(p => {
    if (p.category) categories.add(p.category.trim());
  });

  categories.forEach(cat => {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = `category-pill ${state.categoryFilter === cat ? 'active' : ''}`;
    pill.textContent = cat === 'ALL' ? 'All Portals' : cat;
    pill.dataset.category = cat;

    pill.addEventListener('click', () => {
      if (state.categoryFilter === cat) return;
      document.querySelectorAll('.category-pill').forEach(btn => btn.classList.remove('active'));
      pill.classList.add('active');
      state.categoryFilter = cat;
      renderPortalCards();
      saveCurrentPageState();

      // Push history state so category selection is recorded in browser navigation
      const params = new URLSearchParams(window.location.search);
      params.delete('tab');
      if (cat !== 'ALL') params.set('cat', cat);
      else params.delete('cat');
      if (state.searchQuery) params.set('q', state.searchQuery);
      else params.delete('q');
      const searchStr = params.toString() ? `?${params.toString()}` : '';
      const newUrl = `${window.location.pathname}${searchStr}${window.location.hash || ''}`;
      window.history.pushState({
        tab: 'dashboard',
        categoryFilter: cat,
        searchQuery: state.searchQuery,
        scrollY: window.scrollY || 0,
        scrollX: window.scrollX || 0
      }, 'My Portals', newUrl);
    });

    container.appendChild(pill);
  });
}

function renderPortalCards() {
  const grid = document.getElementById('portals-grid');
  const emptyState = document.getElementById('portals-empty-state');
  grid.innerHTML = '';

  const query = state.searchQuery.toLowerCase().trim();
  const filtered = state.authorizedPortals.filter(p => {
    const matchesCategory = state.categoryFilter === 'ALL' || p.category === state.categoryFilter;
    const matchesQuery = !query ||
      p.name.toLowerCase().includes(query) ||
      (p.description && p.description.toLowerCase().includes(query)) ||
      (p.category && p.category.toLowerCase().includes(query)) ||
      (p.department && p.department.toLowerCase().includes(query));

    return matchesCategory && matchesQuery;
  });

  // Display crushing card under ALL or RBPSSK category
  const matchesCrushingCategory = state.categoryFilter === 'ALL' || state.categoryFilter === 'RBPSSK';
  const matchesCrushingQuery = !query || 'sugarcane crushing report'.includes(query) || 'crushing'.includes(query);
  const hasCrushing = Boolean(state.user && (state.user.canAccessCrushing === true || state.user.username === '2668'));
  const showCrushingCard = hasCrushing && matchesCrushingCategory && matchesCrushingQuery;

  if (filtered.length === 0 && !showCrushingCard) {
    grid.classList.add('hidden');
    emptyState.classList.remove('hidden');
    if (state.authorizedPortals.length === 0) {
      document.getElementById('empty-state-title').textContent = 'No Portals Assigned';
      document.getElementById('empty-state-desc').textContent = 'You do not have any authorized portals assigned to your account yet. Please contact your organization administrator.';
    } else {
      document.getElementById('empty-state-title').textContent = 'No Matching Portals';
      document.getElementById('empty-state-desc').textContent = `No portals found matching "${state.searchQuery}". Try clearing your search query.`;
    }
    return;
  }

  grid.classList.remove('hidden');
  emptyState.classList.add('hidden');

  // Insert Crushing Report card
  if (showCrushingCard) {
    const crushingCard = createPortalCardElement(crushingModulePortal);
    grid.appendChild(crushingCard);
  }

  filtered.forEach(portal => {
    const card = createPortalCardElement(portal);
    grid.appendChild(card);
  });
}

function createPortalCardElement(portal) {
  const card = document.createElement('div');
  card.className = 'portal-card';
  card.id = `card-${portal.id}`;
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.setAttribute('aria-label', `${portal.name} - ${portal.category || 'General'}`);

  card.addEventListener('focus', () => {
    document.querySelectorAll('.portal-card.keyboard-focused').forEach(c => {
      if (c !== card) c.classList.remove('keyboard-focused');
    });
    card.classList.add('keyboard-focused');
  });

  const bgImageUrl = portal.image || portal.banner || (portal.icon && (portal.icon.startsWith('/') || portal.icon.startsWith('http') || portal.icon.startsWith('data:')) ? portal.icon : null);

  if (bgImageUrl) {
    card.style.backgroundImage = `linear-gradient(180deg, rgba(15, 23, 42, 0.35) 0%, rgba(15, 23, 42, 0.60) 45%, rgba(15, 23, 42, 0.94) 100%), url("${bgImageUrl}")`;
    card.classList.add('has-bg-image');
  } else {
    card.classList.add('fallback-bg');
  }

  // Card Body
  const body = document.createElement('div');
  body.className = 'portal-card-body';

  // Card Header (Badges + Launch indicator)
  const header = document.createElement('div');
  header.className = 'portal-card-header';

  const badges = document.createElement('div');
  badges.className = 'portal-card-badges';

  const catBadge = document.createElement('span');
  catBadge.className = 'badge-category';
  catBadge.textContent = portal.category || 'General';

  const deptBadge = document.createElement('span');
  deptBadge.className = 'badge-department';
  deptBadge.textContent = portal.department || 'All Employees';

  badges.appendChild(catBadge);
  badges.appendChild(deptBadge);

  const launchIcon = document.createElement('div');
  launchIcon.className = 'portal-card-launch-icon';
  launchIcon.title = 'Click to open portal';
  launchIcon.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`;

  header.appendChild(badges);
  header.appendChild(launchIcon);

  // Content wrapper for Title & Description
  const contentWrap = document.createElement('div');
  contentWrap.className = 'portal-card-content';

  const title = document.createElement('h3');
  title.className = 'portal-card-title';
  title.textContent = portal.name;

  const desc = document.createElement('p');
  desc.className = 'portal-card-desc';
  desc.textContent = portal.description || 'Enterprise authenticated system portal.';

  contentWrap.appendChild(title);
  contentWrap.appendChild(desc);

  // Actions
  const actions = document.createElement('div');
  actions.className = 'portal-card-actions';

  if (portal.isCrushingModule) {
    const reportBtn = document.createElement('button');
    reportBtn.type = 'button';
    reportBtn.className = 'btn btn-primary';
    reportBtn.style.padding = '0.45rem 0.85rem';
    reportBtn.style.fontSize = '0.8125rem';
    reportBtn.style.fontWeight = '600';
    reportBtn.style.display = 'inline-flex';
    reportBtn.style.alignItems = 'center';
    reportBtn.style.gap = '0.35rem';
    reportBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10M12 20V4M6 20v-6"></path><circle cx="12" cy="4" r="2"></circle></svg> <span>Open Crushing Reports</span>`;
    reportBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      navigateToTab('crushing', 'Sugarcane Crushing Analytics');
    });
    actions.appendChild(reportBtn);
  } else {
    const vaultBtn = document.createElement('button');
    vaultBtn.type = 'button';
    vaultBtn.className = 'btn btn-open-vault';
    vaultBtn.title = 'Access Encrypted Vault Credentials';
    vaultBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> <span>Vault Credentials</span>`;

    vaultBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openSecureVaultManager(portal.id);
    });
    actions.appendChild(vaultBtn);
  }

  body.appendChild(header);
  body.appendChild(contentWrap);
  body.appendChild(actions);

  card.setAttribute('data-url', portal.url || '');
  card.setAttribute('data-id', portal.id || '');

  // Clicking anywhere on card opens destination in the SAME tab and preserves back state
  card.addEventListener('click', (e) => {
    // Ignore click if clicking internal buttons (e.g. Vault button)
    if (e.target.closest('button') && !e.target.closest('.portal-card-launch-icon')) {
      return;
    }

    if (portal.isCrushingModule) {
      navigateToTab('crushing', 'Sugarcane Crushing Analytics');
      return;
    }

    if (portal.url) {
      if (!isSafeUrl(portal.url)) {
        console.warn('[Portal Navigation] Blocked unsafe URL:', portal.url);
        return;
      }

      try {
        const parsed = new URL(portal.url, window.location.origin);
        // 1. Post message to window so extension content script can bridge to background worker
        window.postMessage({
          type: 'RBPSSK_PORTAL_LAUNCH',
          host: parsed.host,
          portalId: portal.id,
          url: portal.url
        }, '*');
      } catch (e) {}

      // 2. Append client-side single-use launch token safely to search params without breaking SPA hash routes
      let launchUrl = portal.url;
      try {
        const urlObj = new URL(portal.url, window.location.origin);
        urlObj.searchParams.set('rbpssk_auth', '1');
        launchUrl = urlObj.toString();
      } catch (e) {
        launchUrl = portal.url.includes('?') ? `${portal.url}&rbpssk_auth=1` : `${portal.url}?rbpssk_auth=1`;
      }
      // Navigate in currently active tab (same tab) with state preservation
      navigateToExternalUrl(launchUrl);
    }
  });

  card.appendChild(body);
  return card;
}

// Search and Filter Handling
const searchInput = document.getElementById('portal-search-input');
const btnClearSearch = document.getElementById('btn-clear-search');
const portalSearchKbd = document.getElementById('portal-search-kbd');

searchInput.addEventListener('input', (e) => {
  state.searchQuery = e.target.value;
  if (state.searchQuery) {
    btnClearSearch.classList.remove('hidden');
    if (portalSearchKbd) portalSearchKbd.classList.add('hidden');
  } else {
    btnClearSearch.classList.add('hidden');
    if (portalSearchKbd) portalSearchKbd.classList.remove('hidden');
  }
  renderPortalCards();
  saveCurrentPageState();
});

btnClearSearch.addEventListener('click', () => {
  searchInput.value = '';
  state.searchQuery = '';
  btnClearSearch.classList.add('hidden');
  if (portalSearchKbd) portalSearchKbd.classList.remove('hidden');
  renderPortalCards();
  saveCurrentPageState();
});

portalSearchKbd?.addEventListener('click', () => {
  searchInput.focus();
});

// ==========================================================================
// 6. VAULT ACTIONS, RE-AUTH & CLIPBOARD SECURITY
// ==========================================================================
async function revealOrCopyPassword(portalId, isCopy = false) {
  const actionParam = isCopy ? 'copy=true' : 'reveal=true';
  try {
    const res = await api(`/api/credentials/${portalId}?${actionParam}`);
    handleRevealedPassword(portalId, res.password, isCopy);
  } catch (err) {
    if (err.status === 403 && err.data && err.data.requiresReauth) {
      // Re-authentication required
      state.reauthCallback = () => revealOrCopyPassword(portalId, isCopy);
      openModal('modal-reauth');
    } else {
      showToast(err.message || 'Error accessing credential', 'error');
    }
  }
}

function handleRevealedPassword(portalId, plaintextPassword, isCopy) {
  if (isCopy) {
    copyToClipboard(plaintextPassword, 'Password copied securely! Clipboard will be cleared in 30 seconds.');
    // Schedule clipboard clearance after 30 seconds
    setTimeout(async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText('');
          showToast('Clipboard cleared for security', 'info', 2000);
        }
      } catch (e) {}
    }, 30000);
  } else {
    const pwdEl = document.getElementById(`val-pwd-${portalId}`);
    if (pwdEl) {
      pwdEl.textContent = plaintextPassword;
      // Auto-mask after 15 seconds
      setTimeout(() => {
        if (pwdEl) pwdEl.textContent = '••••••••••••';
      }, 15000);
    }
    showToast('Password revealed (auto-masks in 15s)', 'info');
  }
}

async function copyToClipboard(text, successMessage) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      showToast(successMessage, 'success');
    } else {
      // Fallback
      const input = document.createElement('input');
      input.value = text;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      showToast(successMessage, 'success');
    }
  } catch (err) {
    showToast('Failed to copy to clipboard', 'error');
  }
}

// Re-authentication Form Submit
document.getElementById('form-reauth').addEventListener('submit', async (e) => {
  e.preventDefault();
  const password = document.getElementById('reauth-password').value;
  const mfaCode = document.getElementById('reauth-mfa-code').value.trim();

  if (!password) {
    showToast('Please enter your account password', 'error');
    return;
  }

  try {
    await api('/api/auth/reauthenticate', {
      method: 'POST',
      body: { password, mfaCode }
    });

    closeModal('modal-reauth');
    document.getElementById('reauth-password').value = '';
    document.getElementById('reauth-mfa-code').value = '';
    showToast('Identity verified. Vault unlocked.', 'success');

    if (typeof state.reauthCallback === 'function') {
      const cb = state.reauthCallback;
      state.reauthCallback = null;
      cb();
    }
  } catch (err) {
    if (err.data && err.data.mfaRequired) {
      document.getElementById('reauth-mfa-group').classList.remove('hidden');
      document.getElementById('reauth-mfa-code').focus();
    }
    showToast(err.message || 'Verification failed', 'error');
  }
});

// State for the currently opened vault entry in modal
let currentVaultState = {
  portalId: null,
  cred: null,
  revealed: false,
  maskTimer: null
};

async function openSecureVaultManager(portalId) {
  const portal = state.authorizedPortals.find(p => p.id === portalId);
  currentVaultState.portalId = portalId;

  try {
    const cred = await api(`/api/credentials/${portalId}?reveal=true`);
    currentVaultState.cred = cred;
    showVaultViewMode(portal, cred);
  } catch (err) {
    if (err.status === 403 && err.data && err.data.requiresReauth) {
      // Re-authentication required to view decrypted credentials
      state.reauthCallback = () => openSecureVaultManager(portalId);
      openModal('modal-reauth');
    } else if (err.status === 404) {
      // No credentials saved yet: prompt user to save credentials
      showVaultFormMode(portalId);
    } else {
      showToast(err.message || 'Error accessing credential vault', 'error');
    }
  }
}

function showVaultViewMode(portal, cred) {
  const viewSection = document.getElementById('vault-view-section');
  const formSection = document.getElementById('form-vault');

  if (viewSection) viewSection.classList.remove('hidden');
  if (formSection) formSection.classList.add('hidden');

  document.getElementById('modal-vault-title').textContent = 'Encrypted Credential Vault';
  document.getElementById('vault-view-portal-name').textContent = portal ? portal.name : 'Authorized Portal';

  const linkEl = document.getElementById('vault-view-portal-url');
  if (portal && portal.url && isSafeUrl(portal.url)) {
    linkEl.href = portal.url;
    linkEl.textContent = portal.url;
    linkEl.removeAttribute('target');
    linkEl.classList.remove('hidden');
  } else {
    linkEl.classList.add('hidden');
  }

  document.getElementById('vault-view-username').textContent = cred.username || '—';

  // Password masked by default
  const pwdEl = document.getElementById('vault-view-password');
  pwdEl.textContent = '••••••••••••';
  pwdEl.classList.add('password-masked');
  currentVaultState.revealed = false;
  if (currentVaultState.maskTimer) clearTimeout(currentVaultState.maskTimer);

  // Notes
  const notesWrap = document.getElementById('vault-view-notes-wrap');
  const notesText = document.getElementById('vault-view-notes');
  if (cred.notes && cred.notes.trim()) {
    notesText.textContent = cred.notes;
    notesWrap.classList.remove('hidden');
  } else {
    notesWrap.classList.add('hidden');
  }

  openModal('modal-vault');
}

function showVaultFormMode(portalId, cred = null) {
  const portal = state.authorizedPortals.find(p => p.id === portalId);
  const viewSection = document.getElementById('vault-view-section');
  const formSection = document.getElementById('form-vault');

  if (viewSection) viewSection.classList.add('hidden');
  if (formSection) formSection.classList.remove('hidden');

  document.getElementById('modal-vault-title').textContent = cred ? 'Edit Saved Credentials' : 'Save Portal Credentials';
  document.getElementById('vault-portal-id').value = portalId;
  document.getElementById('vault-portal-name').textContent = portal ? portal.name : 'Portal';

  const uInput = document.getElementById('vault-username');
  const pInput = document.getElementById('vault-password');
  const nInput = document.getElementById('vault-notes');

  if (cred) {
    uInput.value = cred.username || '';
    pInput.value = cred.password || '';
    pInput.placeholder = 'Enter new password to overwrite';
    nInput.value = cred.notes || '';
  } else {
    uInput.value = '';
    pInput.value = '';
    pInput.placeholder = 'Enter portal password';
    nInput.value = '';
  }

  openModal('modal-vault');
}

// Vault View Actions
const btnVaultReveal = document.getElementById('btn-vault-reveal-pwd');
if (btnVaultReveal) {
  btnVaultReveal.addEventListener('click', () => {
    const pwdEl = document.getElementById('vault-view-password');
    if (!currentVaultState.cred) return;

    if (!currentVaultState.revealed) {
      pwdEl.textContent = currentVaultState.cred.password || '••••••••••••';
      pwdEl.classList.remove('password-masked');
      currentVaultState.revealed = true;
      showToast('Password revealed (auto-masks in 15 seconds)', 'info');

      if (currentVaultState.maskTimer) clearTimeout(currentVaultState.maskTimer);
      currentVaultState.maskTimer = setTimeout(() => {
        pwdEl.textContent = '••••••••••••';
        pwdEl.classList.add('password-masked');
        currentVaultState.revealed = false;
      }, 15000);
    } else {
      pwdEl.textContent = '••••••••••••';
      pwdEl.classList.add('password-masked');
      currentVaultState.revealed = false;
      if (currentVaultState.maskTimer) clearTimeout(currentVaultState.maskTimer);
    }
  });
}

const btnVaultCopyUser = document.getElementById('btn-vault-copy-user');
if (btnVaultCopyUser) {
  btnVaultCopyUser.addEventListener('click', () => {
    if (currentVaultState.cred && currentVaultState.cred.username) {
      copyToClipboard(currentVaultState.cred.username, 'Username copied to clipboard!');
    }
  });
}

const btnVaultCopyPwd = document.getElementById('btn-vault-copy-pwd');
if (btnVaultCopyPwd) {
  btnVaultCopyPwd.addEventListener('click', () => {
    if (currentVaultState.cred && currentVaultState.cred.password) {
      copyToClipboard(currentVaultState.cred.password, 'Password copied securely! Clipboard will clear in 30 seconds.');
      setTimeout(async () => {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText('');
            showToast('Clipboard cleared for security', 'info', 2000);
          }
        } catch (e) {}
      }, 30000);
    }
  });
}

const btnVaultEdit = document.getElementById('btn-vault-edit');
if (btnVaultEdit) {
  btnVaultEdit.addEventListener('click', () => {
    if (currentVaultState.portalId) {
      showVaultFormMode(currentVaultState.portalId, currentVaultState.cred);
    }
  });
}

const btnVaultCancelEdit = document.getElementById('btn-vault-cancel-edit');
if (btnVaultCancelEdit) {
  btnVaultCancelEdit.addEventListener('click', () => {
    if (currentVaultState.cred) {
      const portal = state.authorizedPortals.find(p => p.id === currentVaultState.portalId);
      showVaultViewMode(portal, currentVaultState.cred);
    } else {
      closeModal('modal-vault');
    }
  });
}

const btnVaultDelete = document.getElementById('btn-vault-delete');
if (btnVaultDelete) {
  btnVaultDelete.addEventListener('click', async () => {
    if (!currentVaultState.portalId) return;
    if (!confirm('Are you sure you want to permanently delete your saved credentials for this portal?')) return;

    try {
      await api(`/api/credentials/${currentVaultState.portalId}`, { method: 'DELETE' });
      currentVaultState.cred = null;
      closeModal('modal-vault');
      showToast('Credentials removed from vault', 'info');
    } catch (err) {
      showToast(err.message || 'Failed to delete credentials', 'error');
    }
  });
}

// Vault Form Submit (Save / Update Credentials)
document.getElementById('form-vault').addEventListener('submit', async (e) => {
  e.preventDefault();
  const portalId = document.getElementById('vault-portal-id').value;
  const username = document.getElementById('vault-username').value.trim();
  const password = document.getElementById('vault-password').value;
  const notes = document.getElementById('vault-notes').value.trim();

  if (!username || !password) {
    showToast('Username and password are required', 'error');
    return;
  }

  try {
    await api(`/api/credentials/${portalId}`, {
      method: 'PUT',
      body: { username, password, notes }
    });

    document.getElementById('vault-password').value = '';
    showToast('Portal credentials encrypted and saved!', 'success');

    // Reload and open in view mode
    const portal = state.authorizedPortals.find(p => p.id === portalId);
    currentVaultState.portalId = portalId;
    currentVaultState.cred = { username, password, notes };
    showVaultViewMode(portal, currentVaultState.cred);
  } catch (err) {
    showToast(err.message || 'Failed to save credentials', 'error');
  }
});

// ==========================================================================
// 6. USER PERSONAL LINKS CONTROLLER
// ==========================================================================

async function loadPersonalLinks() {
  try {
    const res = await api('/api/personal-links');
    state.userPersonalLinks = res.links || [];
    state.userPersonalLinksCategories = res.categories || [];

    const count = state.userPersonalLinks.length;
    const navCountEl = document.getElementById('nav-plinks-count');
    const dashCountEl = document.getElementById('dash-plinks-count');
    if (navCountEl) navCountEl.textContent = count;
    if (dashCountEl) dashCountEl.textContent = count;

    renderPlinksCategoryPills();
    renderPersonalLinksGrid();
  } catch (err) {
    showToast(err.message || 'Failed to load personal links', 'error');
  }
}

function renderPlinksCategoryPills() {
  const container = document.getElementById('plinks-category-pills');
  if (!container) return;

  const currentCategory = state.plinksCategoryFilter || 'ALL';
  container.innerHTML = `
    <button type="button" class="category-pill ${currentCategory === 'ALL' ? 'active' : ''}" data-category="ALL">All Categories</button>
  `;

  state.userPersonalLinksCategories.forEach(cat => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `category-pill ${currentCategory === cat ? 'active' : ''}`;
    btn.dataset.category = cat;
    btn.textContent = cat;
    container.appendChild(btn);
  });

  // Attach click listener
  container.querySelectorAll('.category-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      container.querySelectorAll('.category-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.plinksCategoryFilter = btn.dataset.category;
      renderPersonalLinksGrid();
    });
  });
}

function renderPersonalLinksGrid() {
  const grid = document.getElementById('plinks-grid');
  const emptyState = document.getElementById('plinks-empty-state');
  if (!grid || !emptyState) return;

  const query = (state.plinksSearchQuery || '').toLowerCase().trim();
  const category = state.plinksCategoryFilter || 'ALL';

  let filtered = state.userPersonalLinks;

  if (category !== 'ALL') {
    const catLower = category.toLowerCase().trim();
    filtered = filtered.filter(l => (l.category || '').toLowerCase().trim() === catLower);
  }

  if (query) {
    filtered = filtered.filter(l =>
      (l.title && l.title.toLowerCase().includes(query)) ||
      (l.url && l.url.toLowerCase().includes(query)) ||
      (l.description && l.description.toLowerCase().includes(query)) ||
      (l.category && l.category.toLowerCase().includes(query))
    );
  }

  grid.innerHTML = '';

  if (filtered.length === 0) {
    grid.classList.add('hidden');
    emptyState.classList.remove('hidden');

    const emptyTitle = document.getElementById('plinks-empty-title');
    const emptyDesc = document.getElementById('plinks-empty-desc');
    const addFirstBtn = document.getElementById('btn-empty-add-plink');

    if (state.userPersonalLinks.length > 0) {
      if (emptyTitle) emptyTitle.textContent = 'No Matching Links';
      if (emptyDesc) emptyDesc.textContent = 'No personal links match your current search or category filter.';
      if (addFirstBtn) addFirstBtn.classList.add('hidden');
    } else {
      if (emptyTitle) emptyTitle.textContent = 'No Personal Links Saved';
      if (emptyDesc) emptyDesc.textContent = 'You haven\'t saved any personal links yet. Add your frequently visited tools, documents, or websites for fast one-click access.';
      if (addFirstBtn) addFirstBtn.classList.remove('hidden');
    }
    return;
  }

  grid.classList.remove('hidden');
  emptyState.classList.add('hidden');

  filtered.forEach(link => {
    let domain = '';
    try {
      domain = new URL(link.url).hostname;
    } catch (e) {
      domain = link.url;
    }

    const faviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`;
    const card = document.createElement('div');
    card.className = 'plink-card';
    card.dataset.id = link.id;
    card.tabIndex = 0;
    card.setAttribute('role', 'article');
    card.setAttribute('aria-label', link.title);

    card.addEventListener('focus', () => {
      document.querySelectorAll('.plink-card.keyboard-focused').forEach(c => {
        if (c !== card) c.classList.remove('keyboard-focused');
      });
      card.classList.add('keyboard-focused');
    });

    const dateStr = new Date(link.createdAt).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });

    card.innerHTML = `
      <div>
        <div class="plink-card-header">
          <div class="plink-icon-title-group">
            <div class="plink-favicon-wrap">
              <img src="${faviconUrl}" alt="" class="plink-favicon" onerror="this.style.display='none'; if (this.nextElementSibling) this.nextElementSibling.style.display='block';">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="display:none;">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="2" y1="12" x2="22" y2="12"></line>
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1 4-10z"></path>
              </svg>
            </div>
            <div class="plink-title-area">
              <h3 class="plink-title" title="${escapeHtml(link.title)}">${escapeHtml(link.title)}</h3>
              <a href="${escapeHtml(isSafeUrl(link.url) ? link.url : '#')}" class="plink-url-link" title="${escapeHtml(link.url)}">
                <span>${escapeHtml(domain || link.url)}</span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                  <polyline points="15 3 21 3 21 9"></polyline>
                  <line x1="10" y1="14" x2="21" y2="3"></line>
                </svg>
              </a>
            </div>
          </div>
          <span class="plink-category-badge">${escapeHtml(link.category || 'General')}</span>
        </div>

        ${link.description ? `<p class="plink-desc" title="${escapeHtml(link.description)}" style="margin-top:0.75rem;">${escapeHtml(link.description)}</p>` : ''}
      </div>

      <div class="plink-card-footer">
        <span class="plink-date-meta">Added ${escapeHtml(dateStr)}</span>
        <div class="plink-action-buttons">
          <a href="${escapeHtml(isSafeUrl(link.url) ? link.url : '#')}" class="btn btn-secondary btn-sm" style="display:inline-flex; align-items:center; gap:0.35rem; padding:0.25rem 0.6rem; font-size:0.75rem;" title="Open link">
            <span>Open</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
              <polyline points="15 3 21 3 21 9"></polyline>
              <line x1="10" y1="14" x2="21" y2="3"></line>
            </svg>
          </a>
          <button type="button" class="btn-icon-sm btn-edit-plink" data-id="${link.id}" title="Edit link" aria-label="Edit link">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
            </svg>
          </button>
          <button type="button" class="btn-icon-sm btn-icon-danger btn-delete-plink" data-id="${link.id}" title="Delete link" aria-label="Delete link">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          </button>
        </div>
      </div>
    `;

    // Clicking anywhere on the card navigates in the active tab (unless clicking action buttons/anchors)
    card.style.cursor = 'pointer';
    card.addEventListener('click', (e) => {
      if (e.target.closest('button') || e.target.closest('a')) {
        return;
      }
      if (link.url) {
        navigateToSafeUrl(link.url);
      }
    });

    card.querySelector('.btn-edit-plink').addEventListener('click', () => openEditPersonalLinkModal(link));
    card.querySelector('.btn-delete-plink').addEventListener('click', () => confirmDeletePersonalLink(link));

    grid.appendChild(card);
  });
}

function openCreatePersonalLinkModal() {
  document.getElementById('modal-plink-title').textContent = 'Add Personal Link';
  document.getElementById('plink-form-id').value = '';
  document.getElementById('plink-form-title').value = '';
  document.getElementById('plink-form-url').value = '';
  document.getElementById('plink-form-category').value = '';
  document.getElementById('plink-form-desc').value = '';
  openModal('modal-personal-link');
  document.getElementById('plink-form-title').focus();
}

function openEditPersonalLinkModal(link) {
  document.getElementById('modal-plink-title').textContent = 'Edit Personal Link';
  document.getElementById('plink-form-id').value = link.id;
  document.getElementById('plink-form-title').value = link.title;
  document.getElementById('plink-form-url').value = link.url;
  document.getElementById('plink-form-category').value = link.category || '';
  document.getElementById('plink-form-desc').value = link.description || '';
  openModal('modal-personal-link');
  document.getElementById('plink-form-title').focus();
}

function confirmDeletePersonalLink(link) {
  state.plinkPendingDeleteId = link.id;
  const titleText = document.getElementById('delete-plink-title-text');
  if (titleText) titleText.textContent = `"${link.title}"`;
  openModal('modal-delete-plink');
}

// User Personal Links Listeners
document.getElementById('btn-open-create-plink')?.addEventListener('click', openCreatePersonalLinkModal);
document.getElementById('btn-empty-add-plink')?.addEventListener('click', openCreatePersonalLinkModal);

document.getElementById('plinks-search-input')?.addEventListener('input', (e) => {
  state.plinksSearchQuery = e.target.value;
  const clearBtn = document.getElementById('btn-clear-plinks-search');
  const kbd = document.getElementById('plinks-search-kbd');
  if (clearBtn) clearBtn.classList.toggle('hidden', !e.target.value);
  if (kbd) kbd.classList.toggle('hidden', !!e.target.value);
  renderPersonalLinksGrid();
});

document.getElementById('btn-clear-plinks-search')?.addEventListener('click', () => {
  const input = document.getElementById('plinks-search-input');
  if (input) input.value = '';
  state.plinksSearchQuery = '';
  document.getElementById('btn-clear-plinks-search')?.classList.add('hidden');
  document.getElementById('plinks-search-kbd')?.classList.remove('hidden');
  renderPersonalLinksGrid();
});

document.getElementById('plinks-search-kbd')?.addEventListener('click', () => {
  document.getElementById('plinks-search-input')?.focus();
});

document.getElementById('form-personal-link')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('plink-form-id').value;
  const title = document.getElementById('plink-form-title').value.trim();
  const url = document.getElementById('plink-form-url').value.trim();
  const category = document.getElementById('plink-form-category').value.trim();
  const description = document.getElementById('plink-form-desc').value.trim();

  if (!title) {
    showToast('Please enter a link title', 'error');
    return;
  }

  if (!url) {
    showToast('Please enter a destination URL', 'error');
    return;
  }

  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      showToast('URL must begin with https:// or http://', 'error');
      return;
    }
  } catch (err) {
    showToast('Invalid URL format. Please include https://', 'error');
    return;
  }

  const btnSave = document.getElementById('btn-save-plink');
  btnSave.disabled = true;

  try {
    if (id) {
      await api(`/api/personal-links/${id}`, {
        method: 'PUT',
        body: { title, url, category, description }
      });
      showToast('Personal link updated successfully', 'success');
    } else {
      await api('/api/personal-links', {
        method: 'POST',
        body: { title, url, category, description }
      });
      showToast('Personal link saved!', 'success');
    }
    closeModal('modal-personal-link');
    await loadPersonalLinks();
  } catch (err) {
    showToast(err.message || 'Failed to save personal link', 'error');
  } finally {
    btnSave.disabled = false;
  }
});

document.getElementById('btn-confirm-delete-plink')?.addEventListener('click', async () => {
  const id = state.plinkPendingDeleteId;
  if (!id) return;

  try {
    await api(`/api/personal-links/${id}`, { method: 'DELETE' });
    closeModal('modal-delete-plink');
    showToast('Personal link deleted', 'info');
    await loadPersonalLinks();
  } catch (err) {
    showToast(err.message || 'Failed to delete personal link', 'error');
  }
});

// ==========================================================================
// 7. ADMINISTRATOR PANEL CONTROLLER
// ==========================================================================

// Sub-Tab Switching
document.querySelectorAll('.admin-tab').forEach(tabBtn => {
  tabBtn.addEventListener('click', () => {
    document.querySelectorAll('.admin-tab').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.admin-tab-panel').forEach(p => p.classList.remove('active'));

    tabBtn.classList.add('active');
    const target = tabBtn.dataset.target;
    document.getElementById(target).classList.add('active');

    if (target === 'admin-tab-overview') loadAdminOverview();
    if (target === 'admin-tab-portals') loadAdminPortals();
    if (target === 'admin-tab-users') loadAdminUsers();
    if (target === 'admin-tab-permissions') loadAdminPermissions();
    if (target === 'admin-tab-personal-links') loadAdminUserPersonalLinks();
    if (target === 'admin-tab-audit') loadAdminAuditLogs();
  });
});

// Tab 1: Overview
async function loadAdminOverview() {
  try {
    const res = await api('/api/admin/overview');
    state.adminOverviewData = res;

    document.getElementById('stat-active-users').textContent = res.totalActiveUsers || 0;
    document.getElementById('stat-admins-count').textContent = res.totalAdmins || 0;
    document.getElementById('stat-active-portals').textContent = res.totalActivePortals || 0;
    document.getElementById('stat-total-assignments').textContent = res.totalAssignments || 0;

    // Recent Portals Table
    const portalsTbody = document.getElementById('overview-recent-portals-body');
    portalsTbody.innerHTML = '';
    (res.recentPortals || []).forEach(p => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${escapeHtml(p.name)}</strong></td>
        <td>${escapeHtml(p.category)}</td>
        <td>${escapeHtml(p.department)}</td>
        <td><span class="status-pill ${p.isActive ? 'status-active' : 'status-inactive'}">${p.isActive ? 'Active' : 'Inactive'}</span></td>
      `;
      portalsTbody.appendChild(tr);
    });

    // Recent Users Table
    const usersTbody = document.getElementById('overview-recent-users-body');
    usersTbody.innerHTML = '';
    (res.recentUsers || []).forEach(u => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${escapeHtml(u.displayName)}</strong></td>
        <td>${escapeHtml(u.username)}</td>
        <td>${escapeHtml(u.department || 'N/A')}</td>
        <td><span class="badge-role ${u.role === 'admin' ? 'badge-role-admin' : 'badge-role-user'}">${u.role}</span></td>
      `;
      usersTbody.appendChild(tr);
    });
  } catch (err) {
    showToast('Failed to load admin overview metrics', 'error');
  }
}

// Tab 2: Portals Management
async function loadAdminPortals() {
  try {
    const res = await api('/api/admin/portals');
    state.allAdminPortals = (res.portals || []).map(p => ({
      ...p,
      url: p.url || p.targetUrl || '',
      targetUrl: p.url || p.targetUrl || ''
    }));
    renderAdminPortalsTable();
  } catch (err) {
    showToast('Failed to load portals for management', 'error');
  }
}

function renderAdminPortalsTable() {
  const tbody = document.getElementById('admin-portals-tbody');
  tbody.innerHTML = '';

  const filter = (document.getElementById('admin-portal-filter').value || '').toLowerCase().trim();
  const portals = state.allAdminPortals.filter(p =>
    !filter ||
    p.name.toLowerCase().includes(filter) ||
    p.category.toLowerCase().includes(filter) ||
    p.department.toLowerCase().includes(filter)
  );

  portals.forEach(portal => {
    const tr = document.createElement('tr');

    const tdOrder = document.createElement('td');
    tdOrder.textContent = portal.displayOrder || 1;

    const tdIcon = document.createElement('td');
    if (portal.icon && (portal.icon.startsWith('/') || portal.icon.startsWith('http'))) {
      tdIcon.innerHTML = `<img src="${portal.icon}" width="28" height="28" style="border-radius:4px;object-fit:cover;">`;
    } else {
      tdIcon.innerHTML = getIconSvg(portal.icon);
    }

    const tdName = document.createElement('td');
    tdName.innerHTML = `<strong>${escapeHtml(portal.name)}</strong>`;

    const tdUrl = document.createElement('td');
    const portalUrl = portal.url || portal.targetUrl || '';
    const safePortalUrl = isSafeUrl(portalUrl) ? portalUrl : '#';
    tdUrl.innerHTML = `<a href="${escapeHtml(safePortalUrl)}" class="link">${escapeHtml(portalUrl)}</a>`;

    const tdCat = document.createElement('td');
    tdCat.textContent = portal.category;

    const tdDept = document.createElement('td');
    tdDept.textContent = portal.department;

    const tdAssigned = document.createElement('td');
    tdAssigned.textContent = `${portal.assignedUsersCount || 0} user(s)`;

    const tdStatus = document.createElement('td');
    tdStatus.innerHTML = `<span class="status-pill ${portal.isActive ? 'status-active' : 'status-inactive'}">${portal.isActive ? 'Active' : 'Inactive'}</span>`;

    const tdActions = document.createElement('td');
    tdActions.className = 'table-actions';

    const btnEdit = document.createElement('button');
    btnEdit.className = 'btn btn-secondary btn-sm';
    btnEdit.textContent = 'Edit';
    btnEdit.addEventListener('click', () => openPortalEditModal(portal));

    const btnDelete = document.createElement('button');
    btnDelete.className = 'btn btn-outline-danger btn-sm';
    btnDelete.textContent = 'Delete';
    btnDelete.addEventListener('click', () => confirmDeletePortal(portal));

    tdActions.appendChild(btnEdit);
    tdActions.appendChild(btnDelete);

    tr.appendChild(tdOrder);
    tr.appendChild(tdIcon);
    tr.appendChild(tdName);
    tr.appendChild(tdUrl);
    tr.appendChild(tdCat);
    tr.appendChild(tdDept);
    tr.appendChild(tdAssigned);
    tr.appendChild(tdStatus);
    tr.appendChild(tdActions);

    tbody.appendChild(tr);
  });
}

document.getElementById('admin-portal-filter').addEventListener('input', renderAdminPortalsTable);

document.getElementById('btn-open-create-portal').addEventListener('click', () => {
  document.getElementById('modal-portal-title').textContent = 'Create New Portal';
  document.getElementById('portal-form-id').value = '';
  document.getElementById('portal-form-name').value = '';
  document.getElementById('portal-form-url').value = '';
  document.getElementById('portal-form-desc').value = '';
  document.getElementById('portal-form-category').value = '';
  document.getElementById('portal-form-dept').value = '';
  document.getElementById('portal-form-order').value = state.allAdminPortals.length + 1;
  document.getElementById('portal-form-active').checked = true;
  document.getElementById('portal-icon-preview').innerHTML = getIconSvg('globe');
  document.getElementById('portal-form-icon-val').value = 'globe';
  openModal('modal-portal');
});

function openPortalEditModal(portal) {
  document.getElementById('modal-portal-title').textContent = 'Edit Portal';
  document.getElementById('portal-form-id').value = portal.id;
  document.getElementById('portal-form-name').value = portal.name;
  document.getElementById('portal-form-url').value = portal.url || portal.targetUrl || '';
  document.getElementById('portal-form-desc').value = portal.description || '';
  document.getElementById('portal-form-category').value = portal.category || '';
  document.getElementById('portal-form-dept').value = portal.department || '';
  document.getElementById('portal-form-order').value = portal.displayOrder || 1;
  document.getElementById('portal-form-active').checked = !!portal.isActive;

  if (portal.icon && (portal.icon.startsWith('/') || portal.icon.startsWith('http'))) {
    document.getElementById('portal-icon-preview').innerHTML = `<img src="${portal.icon}" width="100%" height="100%" style="object-fit:cover;">`;
    document.getElementById('portal-form-icon-val').value = portal.icon;
  } else {
    document.getElementById('portal-icon-preview').innerHTML = getIconSvg(portal.icon);
    document.getElementById('portal-form-icon-val').value = portal.icon || 'globe';
  }

  openModal('modal-portal');
}

// Icon File Upload with Sharp Re-encoding Preview
document.getElementById('portal-icon-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  if (file.size > 2 * 1024 * 1024) {
    showToast('Image file too large. Max 2MB allowed.', 'error');
    return;
  }

  const formData = new FormData();
  formData.append('icon', file);

  try {
    showToast('Re-encoding and processing icon...', 'info');
    const res = await api('/api/admin/portals/upload-icon', {
      method: 'POST',
      body: formData
    });

    document.getElementById('portal-icon-preview').innerHTML = `<img src="${res.iconUrl}" width="100%" height="100%" style="object-fit:cover;">`;
    document.getElementById('portal-form-icon-val').value = res.iconUrl;
    showToast('Icon successfully uploaded and sanitized', 'success');
  } catch (err) {
    showToast(err.message || 'Icon upload failed', 'error');
  }
});

// Portal Save Form Submit
document.getElementById('form-portal').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('portal-form-id').value;
  const name = document.getElementById('portal-form-name').value.trim();
  const url = document.getElementById('portal-form-url').value.trim();
  const description = document.getElementById('portal-form-desc').value.trim();
  const category = document.getElementById('portal-form-category').value.trim();
  const department = document.getElementById('portal-form-dept').value.trim();
  const displayOrder = parseInt(document.getElementById('portal-form-order').value, 10) || 1;
  const isActive = document.getElementById('portal-form-active').checked;
  const icon = document.getElementById('portal-form-icon-val').value;

  if (!name || !url) {
    showToast('Name and destination URL are required', 'error');
    return;
  }

  try {
    if (id) {
      await api(`/api/admin/portals/${id}`, {
        method: 'PUT',
        body: { name, url, description, category, department, displayOrder, isActive, icon }
      });
      showToast('Portal updated successfully', 'success');
    } else {
      await api('/api/admin/portals', {
        method: 'POST',
        body: { name, url, description, category, department, displayOrder, isActive, icon }
      });
      showToast('New portal created successfully', 'success');
    }

    closeModal('modal-portal');
    await loadAdminPortals();
    await loadUserPortals();
  } catch (err) {
    showToast(err.message || 'Failed to save portal', 'error');
  }
});

async function confirmDeletePortal(portal) {
  if (!confirm(`Are you sure you want to delete "${portal.name}"? This portal will be removed from all assigned employees.`)) return;

  try {
    await api(`/api/admin/portals/${portal.id}`, { method: 'DELETE' });
    showToast('Portal deleted successfully', 'success');
    await loadAdminPortals();
    await loadUserPortals();
  } catch (err) {
    showToast(err.message || 'Failed to delete portal', 'error');
  }
}

// Tab 3: User Accounts Management
async function loadAdminUsers() {
  try {
    const res = await api('/api/admin/users');
    state.allAdminUsers = res.users || [];
    renderAdminUsersTable();
  } catch (err) {
    showToast('Failed to load user accounts', 'error');
  }
}

function renderAdminUsersTable() {
  const tbody = document.getElementById('admin-users-tbody');
  tbody.innerHTML = '';

  const filter = (document.getElementById('admin-user-filter').value || '').toLowerCase().trim();
  const users = state.allAdminUsers.filter(u =>
    !filter ||
    u.displayName.toLowerCase().includes(filter) ||
    u.username.toLowerCase().includes(filter) ||
    (u.department && u.department.toLowerCase().includes(filter)) ||
    (u.employeeId && u.employeeId.toLowerCase().includes(filter))
  );

  users.forEach(user => {
    const tr = document.createElement('tr');

    const tdEmpId = document.createElement('td');
    tdEmpId.className = 'font-mono';
    tdEmpId.textContent = user.employeeId || 'N/A';

    const tdName = document.createElement('td');
    tdName.innerHTML = `<strong>${escapeHtml(user.displayName)}</strong>`;

    const tdUser = document.createElement('td');
    tdUser.textContent = user.username;

    const tdDept = document.createElement('td');
    tdDept.textContent = user.department || 'General';

    const tdRole = document.createElement('td');
    tdRole.innerHTML = `<span class="badge-role ${user.role === 'admin' ? 'badge-role-admin' : 'badge-role-user'}">${user.role}</span>`;

    const tdMfa = document.createElement('td');
    tdMfa.innerHTML = user.mfaEnabled ? '<span class="status-pill status-active">Enabled</span>' : '<span class="status-pill status-inactive">Off</span>';

    const tdStatus = document.createElement('td');
    tdStatus.innerHTML = `<span class="status-pill ${user.isActive ? 'status-active' : 'status-inactive'}">${user.isActive ? 'Active' : 'Disabled'}</span>`;

    const tdActions = document.createElement('td');
    tdActions.className = 'table-actions';

    const btnEdit = document.createElement('button');
    btnEdit.className = 'btn btn-secondary btn-sm';
    btnEdit.textContent = 'Edit';
    btnEdit.addEventListener('click', () => openUserEditModal(user));

    const btnReset = document.createElement('button');
    btnReset.className = 'btn btn-secondary btn-sm';
    btnReset.textContent = 'Reset Pwd';
    btnReset.addEventListener('click', () => openResetPasswordModal(user));

    const btnToggleStatus = document.createElement('button');
    btnToggleStatus.className = `btn btn-sm ${user.isActive ? 'btn-outline-danger' : 'btn-secondary'}`;
    btnToggleStatus.textContent = user.isActive ? 'Deactivate' : 'Activate';
    btnToggleStatus.addEventListener('click', () => toggleUserStatus(user));

    tdActions.appendChild(btnEdit);
    tdActions.appendChild(btnReset);
    if (user.mfaEnabled) {
      const btnResetMfa = document.createElement('button');
      btnResetMfa.className = 'btn btn-secondary btn-sm';
      btnResetMfa.textContent = 'Reset MFA';
      btnResetMfa.title = 'Reset 2FA if employee lost device';
      btnResetMfa.addEventListener('click', () => resetUserMfa(user));
      tdActions.appendChild(btnResetMfa);
    }
    tdActions.appendChild(btnToggleStatus);

    if (!state.currentUser || user.id !== state.currentUser.id) {
      const btnDeleteUser = document.createElement('button');
      btnDeleteUser.className = 'btn btn-outline-danger btn-sm';
      btnDeleteUser.textContent = 'Delete';
      btnDeleteUser.title = 'Permanently delete user';
      btnDeleteUser.addEventListener('click', () => confirmDeleteUser(user));
      tdActions.appendChild(btnDeleteUser);
    }

    tr.appendChild(tdEmpId);
    tr.appendChild(tdName);
    tr.appendChild(tdUser);
    tr.appendChild(tdDept);
    tr.appendChild(tdRole);
    tr.appendChild(tdMfa);
    tr.appendChild(tdStatus);
    tr.appendChild(tdActions);

    tbody.appendChild(tr);
  });
}

document.getElementById('admin-user-filter').addEventListener('input', renderAdminUsersTable);

document.getElementById('btn-open-create-user').addEventListener('click', () => {
  document.getElementById('modal-user-title').textContent = 'Create User Account';
  document.getElementById('user-form-id').value = '';
  document.getElementById('user-form-username').value = '';
  document.getElementById('user-form-username').disabled = false;
  document.getElementById('user-form-empid').value = '';
  document.getElementById('user-form-display').value = '';
  document.getElementById('user-form-dept').value = '';
  document.getElementById('user-form-role').value = 'user';
  document.getElementById('user-form-pwd').value = '';
  document.getElementById('user-pwd-group').classList.remove('hidden');
  openModal('modal-user');
});

function openUserEditModal(user) {
  document.getElementById('modal-user-title').textContent = 'Edit User Account';
  document.getElementById('user-form-id').value = user.id;
  document.getElementById('user-form-username').value = user.username;
  document.getElementById('user-form-username').disabled = true; // username immutable
  document.getElementById('user-form-empid').value = user.employeeId || '';
  document.getElementById('user-form-display').value = user.displayName;
  document.getElementById('user-form-dept').value = user.department || '';
  document.getElementById('user-form-role').value = user.role;
  document.getElementById('user-pwd-group').classList.add('hidden'); // password managed via reset
  openModal('modal-user');
}

// User Form Submit
document.getElementById('form-user').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('user-form-id').value;
  const username = document.getElementById('user-form-username').value.trim();
  const employeeId = document.getElementById('user-form-empid').value.trim();
  const displayName = document.getElementById('user-form-display').value.trim();
  const department = document.getElementById('user-form-dept').value.trim();
  const role = document.getElementById('user-form-role').value;
  const password = document.getElementById('user-form-pwd').value;

  if (!displayName || (!id && (!username || !password))) {
    showToast('Please fill in all required fields', 'error');
    return;
  }

  if (!id) {
    const pwdCheck = validatePasswordComplexity(password);
    if (!pwdCheck.valid) {
      showToast(pwdCheck.error, 'error');
      return;
    }
  } else if (password) {
    const pwdCheck = validatePasswordComplexity(password);
    if (!pwdCheck.valid) {
      showToast(pwdCheck.error, 'error');
      return;
    }
  }

  try {
    if (id) {
      await api(`/api/admin/users/${id}`, {
        method: 'PUT',
        body: { displayName, employeeId, department, role }
      });
      showToast('User account updated', 'success');
    } else {
      await api('/api/admin/users', {
        method: 'POST',
        body: { username, employeeId, displayName, department, role, password }
      });
      showToast('User account created', 'success');
    }

    closeModal('modal-user');
    await loadAdminUsers();
  } catch (err) {
    showToast(err.message || 'Error saving user', 'error');
  }
});

// Admin Password Reset Modal
function openResetPasswordModal(user) {
  document.getElementById('reset-user-id').value = user.id;
  document.getElementById('reset-user-name').textContent = user.displayName;
  document.getElementById('reset-new-pwd').value = '';
  document.getElementById('reset-generated-result').classList.add('hidden');
  openModal('modal-reset-pwd');
}

document.getElementById('form-reset-pwd').addEventListener('submit', async (e) => {
  e.preventDefault();
  const userId = document.getElementById('reset-user-id').value;
  const newPassword = document.getElementById('reset-new-pwd').value.trim();
  const temporary = document.getElementById('reset-require-change').checked;

  if (newPassword) {
    const pwdCheck = validatePasswordComplexity(newPassword);
    if (!pwdCheck.valid) {
      showToast(pwdCheck.error, 'error');
      return;
    }
  }

  try {
    const res = await api(`/api/admin/users/${userId}/reset-password`, {
      method: 'POST',
      body: { newPassword: newPassword || undefined, temporary }
    });

    if (res.temporaryPassword) {
      document.getElementById('reset-generated-pwd-text').textContent = res.temporaryPassword;
      document.getElementById('reset-generated-result').classList.remove('hidden');
      showToast('Temporary password generated. Note it before closing.', 'warning', 6000);
    } else {
      showToast('Password reset successfully. Active sessions revoked.', 'success');
      closeModal('modal-reset-pwd');
    }
  } catch (err) {
    showToast(err.message || 'Failed to reset password', 'error');
  }
});

async function toggleUserStatus(user) {
  const newStatus = !user.isActive;
  const actionLabel = newStatus ? 'activate' : 'deactivate';
  if (!confirm(`Are you sure you want to ${actionLabel} ${user.displayName}?`)) return;

  try {
    await api(`/api/admin/users/${user.id}/status`, {
      method: 'PATCH',
      body: { isActive: newStatus }
    });
    showToast(`Account successfully ${newStatus ? 'activated' : 'deactivated'}`, 'success');
    await loadAdminUsers();
  } catch (err) {
    showToast(err.message || 'Failed to change account status', 'error');
  }
}

async function resetUserMfa(user) {
  if (!confirm(`Are you sure you want to reset and disable Two-Factor Authentication for ${user.displayName || user.username}? They will be able to log in with just their password.`)) return;

  try {
    await api(`/api/admin/users/${user.id}/reset-mfa`, { method: 'POST' });
    showToast(`Two-Factor Authentication reset for ${user.displayName || user.username}`, 'success');
    await loadAdminUsers();
  } catch (err) {
    showToast(err.message || 'Failed to reset MFA', 'error');
  }
}

async function confirmDeleteUser(user) {
  const userName = user.displayName || user.username;
  if (!confirm(`Are you sure you want to permanently delete user "${userName}" (${user.username})? This action cannot be undone.`)) return;

  try {
    await api(`/api/admin/users/${user.id}`, { method: 'DELETE' });
    showToast(`User ${userName} deleted successfully`, 'success');
    await loadAdminUsers();
  } catch (err) {
    showToast(err.message || 'Failed to delete user', 'error');
  }
}

// Tab 4: Enterprise Portal Access Assignment Matrix & Multi-User Management
state.allPermissionsMap = {};
state.selectedPermUserId = null;
state.selectedPermUserIds = new Set();
state.permUserSearchQuery = '';
state.permDeptFilter = '';
state.permAccessFilter = 'all';
state.permPortalSearchQuery = '';

async function loadAdminPermissions() {
  try {
    const [, , permRes] = await Promise.all([
      loadAdminUsers(),
      loadAdminPortals(),
      api('/api/admin/permissions')
    ]);

    state.allPermissionsMap = (permRes && permRes.permissions) || {};

    // Keep legacy select in sync for backward compatibility
    const select = document.getElementById('matrix-user-select');
    if (select) {
      select.innerHTML = '<option value="">-- Choose an employee --</option>';
      state.allAdminUsers.forEach(u => {
        const opt = document.createElement('option');
        opt.value = u.id;
        opt.textContent = `${u.displayName} (${u.username}) — ${u.department || 'General'}`;
        select.appendChild(opt);
      });
    }

    // Populate Department Filter options
    const deptSelect = document.getElementById('perm-filter-dept');
    if (deptSelect) {
      const currentDept = state.permDeptFilter;
      const depts = Array.from(new Set(state.allAdminUsers.map(u => (u.department || '').trim()).filter(Boolean))).sort();
      deptSelect.innerHTML = '<option value="">All Departments</option>';
      depts.forEach(d => {
        const opt = document.createElement('option');
        opt.value = d;
        opt.textContent = d;
        if (d === currentDept) opt.selected = true;
        deptSelect.appendChild(opt);
      });
    }

    // Populate Clone Source Dropdown
    const cloneSelect = document.getElementById('clone-source-user-select');
    if (cloneSelect) {
      cloneSelect.innerHTML = '<option value="">-- Choose source employee --</option>';
      state.allAdminUsers.forEach(u => {
        const count = (state.allPermissionsMap[u.id] || []).length;
        const opt = document.createElement('option');
        opt.value = u.id;
        opt.textContent = `${u.displayName} (${u.department || 'General'}) — ${count} portals`;
        cloneSelect.appendChild(opt);
      });
    }

    updatePermSummaryStats();
    renderPermUserList();

    // If an employee was already selected, refresh editor; otherwise auto-select first user
    if (state.selectedPermUserId && state.allAdminUsers.some(u => u.id === state.selectedPermUserId)) {
      selectPermUser(state.selectedPermUserId);
    } else if (state.allAdminUsers.length > 0) {
      selectPermUser(state.allAdminUsers[0].id);
    } else {
      const emptyEl = document.getElementById('perm-editor-empty');
      const boxEl = document.getElementById('matrix-portal-list-box');
      if (emptyEl) emptyEl.classList.remove('hidden');
      if (boxEl) boxEl.classList.add('hidden');
    }
  } catch (err) {
    showToast('Failed to load permissions workspace', 'error');
  }
}

function updatePermSummaryStats() {
  const total = state.allAdminUsers.length;
  let assignedCount = 0;
  state.allAdminUsers.forEach(u => {
    const list = state.allPermissionsMap[u.id];
    if (Array.isArray(list) && list.length > 0) assignedCount++;
  });
  const unassignedCount = total - assignedCount;

  const totalEl = document.getElementById('perm-stat-total-users');
  const assignedEl = document.getElementById('perm-stat-assigned-users');
  const unassignedEl = document.getElementById('perm-stat-unassigned-users');

  if (totalEl) totalEl.textContent = total;
  if (assignedEl) assignedEl.textContent = assignedCount;
  if (unassignedEl) unassignedEl.textContent = unassignedCount;
}

function getFilteredPermUsers() {
  const query = (state.permUserSearchQuery || '').toLowerCase().trim();
  const dept = (state.permDeptFilter || '').toLowerCase().trim();
  const access = state.permAccessFilter || 'all';

  return state.allAdminUsers.filter(u => {
    const nameMatch = !query ||
      (u.displayName && u.displayName.toLowerCase().includes(query)) ||
      (u.username && u.username.toLowerCase().includes(query)) ||
      (u.employeeId && u.employeeId.toLowerCase().includes(query));

    const deptMatch = !dept || (u.department && u.department.toLowerCase().trim() === dept);

    const permCount = (state.allPermissionsMap[u.id] || []).length;
    let accessMatch = true;
    if (access === 'assigned') accessMatch = permCount > 0;
    else if (access === 'unassigned') accessMatch = permCount === 0;

    return nameMatch && deptMatch && accessMatch;
  });
}

function renderPermUserList() {
  const container = document.getElementById('perm-user-list');
  if (!container) return;

  const filtered = getFilteredPermUsers();
  container.innerHTML = '';

  if (filtered.length === 0) {
    container.innerHTML = '<div class="text-muted text-center py-4" style="font-size:0.8125rem;">No employees match filters.</div>';
    updateBulkSelectionBar();
    return;
  }

  filtered.forEach(u => {
    const assigned = state.allPermissionsMap[u.id] || [];
    const count = assigned.length;
    const isSelected = state.selectedPermUserIds.has(u.id);
    const isActive = state.selectedPermUserId === u.id;

    const row = document.createElement('div');
    row.className = `perm-user-item ${isActive ? 'active' : ''}`;
    row.dataset.userId = u.id;

    const initials = (u.displayName || u.username || 'U')
      .split(' ')
      .map(part => part[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();

    row.innerHTML = `
      <input type="checkbox" class="perm-user-item-checkbox" data-user-id="${u.id}" ${isSelected ? 'checked' : ''} aria-label="Select ${escapeHtml(u.displayName)}">
      <div class="perm-user-item-avatar">${escapeHtml(initials)}</div>
      <div class="perm-user-item-info">
        <span class="perm-user-item-name">${escapeHtml(u.displayName)}</span>
        <span class="perm-user-item-meta">${escapeHtml(u.employeeId || u.username)} • ${escapeHtml(u.department || 'General')}</span>
      </div>
      <span class="perm-user-item-badge ${count > 0 ? 'has-access' : ''}">
        ${count} ${count === 1 ? 'Portal' : 'Portals'}
      </span>
    `;

    row.addEventListener('click', (e) => {
      if (e.target.closest('.perm-user-item-checkbox')) return;
      selectPermUser(u.id);
    });

    const cb = row.querySelector('.perm-user-item-checkbox');
    cb.addEventListener('change', (e) => {
      e.stopPropagation();
      if (cb.checked) {
        state.selectedPermUserIds.add(u.id);
      } else {
        state.selectedPermUserIds.delete(u.id);
      }
      updateBulkSelectionBar();
    });

    container.appendChild(row);
  });

  updateBulkSelectionBar();
}

function updateBulkSelectionBar() {
  const filtered = getFilteredPermUsers();
  const count = state.selectedPermUserIds.size;
  const countLabel = document.getElementById('perm-selection-count');
  const btnBulk = document.getElementById('btn-open-bulk-assign');
  const checkAll = document.getElementById('perm-check-all-users');

  if (countLabel) countLabel.textContent = `${count} selected`;
  if (btnBulk) btnBulk.disabled = count === 0;

  if (checkAll && filtered.length > 0) {
    const allFilteredChecked = filtered.every(u => state.selectedPermUserIds.has(u.id));
    const someFilteredChecked = filtered.some(u => state.selectedPermUserIds.has(u.id));
    checkAll.checked = allFilteredChecked;
    checkAll.indeterminate = !allFilteredChecked && someFilteredChecked;
  } else if (checkAll) {
    checkAll.checked = false;
    checkAll.indeterminate = false;
  }
}

function selectPermUser(userId) {
  state.selectedPermUserId = userId;

  document.querySelectorAll('.perm-user-item').forEach(el => {
    el.classList.toggle('active', el.dataset.userId === userId);
  });

  const legacySelect = document.getElementById('matrix-user-select');
  if (legacySelect) legacySelect.value = userId;

  const emptyEl = document.getElementById('perm-editor-empty');
  const editorBox = document.getElementById('matrix-portal-list-box');

  const user = state.allAdminUsers.find(u => u.id === userId);
  if (!user) {
    if (emptyEl) emptyEl.classList.remove('hidden');
    if (editorBox) editorBox.classList.add('hidden');
    return;
  }

  if (emptyEl) emptyEl.classList.add('hidden');
  if (editorBox) editorBox.classList.remove('hidden');

  document.getElementById('matrix-selected-user-name').textContent = user.displayName;
  const initials = (user.displayName || user.username || 'U')
    .split(' ')
    .map(p => p[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();
  const avatarEl = document.getElementById('perm-user-avatar');
  if (avatarEl) avatarEl.textContent = initials;

  const metaSub = document.getElementById('perm-user-meta-sub');
  if (metaSub) {
    metaSub.textContent = `${user.employeeId || user.username} • ${user.department || 'General'}`;
  }

  const roleBadge = document.getElementById('perm-user-role-badge');
  if (roleBadge) {
    roleBadge.textContent = user.role === 'admin' ? 'Administrator' : 'Standard User';
    roleBadge.className = `status-pill ${user.role === 'admin' ? 'status-inactive' : 'status-active'}`;
  }

  renderMatrixPortals();
}

function renderMatrixPortals() {
  const userId = state.selectedPermUserId;
  if (!userId) return;

  const allowedPortalIds = state.allPermissionsMap[userId] || [];
  const query = (state.permPortalSearchQuery || '').toLowerCase().trim();

  const grid = document.getElementById('matrix-checkbox-grid');
  grid.innerHTML = '';

  const filteredPortals = state.allAdminPortals.filter(p => {
    if (!query) return true;
    return (p.name && p.name.toLowerCase().includes(query)) ||
           (p.category && p.category.toLowerCase().includes(query)) ||
           (p.department && p.department.toLowerCase().includes(query));
  });

  if (filteredPortals.length === 0) {
    grid.innerHTML = '<div class="text-muted text-center py-4" style="grid-column:1/-1;">No portals match filter.</div>';
    updateEditorCountBadge();
    return;
  }

  filteredPortals.forEach(portal => {
    const isChecked = allowedPortalIds.includes(portal.id);
    const item = document.createElement('label');
    item.className = `matrix-item ${isChecked ? 'checked' : ''}`;
    item.innerHTML = `
      <input type="checkbox" name="matrix-portal" value="${portal.id}" ${isChecked ? 'checked' : ''}>
      <div class="matrix-item-info">
        <span class="matrix-item-title">${escapeHtml(portal.name)}</span>
        <span class="matrix-item-category">${escapeHtml(portal.category || 'General')} • ${portal.isActive ? 'Active' : 'Inactive'}</span>
      </div>
    `;

    const cb = item.querySelector('input[type="checkbox"]');
    cb.addEventListener('change', () => {
      item.classList.toggle('checked', cb.checked);
      updateEditorCountBadge();
    });

    grid.appendChild(item);
  });

  updateEditorCountBadge();
}

function updateEditorCountBadge() {
  const checkedCount = document.querySelectorAll('input[name="matrix-portal"]:checked').length;
  const badge = document.getElementById('perm-user-badge-count');
  if (badge) {
    badge.textContent = `${checkedCount} ${checkedCount === 1 ? 'Portal' : 'Portals'} Assigned`;
  }
}

// User Directory Search & Filters Listeners
document.getElementById('perm-user-search')?.addEventListener('input', (e) => {
  state.permUserSearchQuery = e.target.value;
  renderPermUserList();
});

document.getElementById('perm-filter-dept')?.addEventListener('change', (e) => {
  state.permDeptFilter = e.target.value;
  renderPermUserList();
});

document.getElementById('perm-filter-access')?.addEventListener('change', (e) => {
  state.permAccessFilter = e.target.value;
  renderPermUserList();
});

// Check All Filtered Users
document.getElementById('perm-check-all-users')?.addEventListener('change', (e) => {
  const filtered = getFilteredPermUsers();
  if (e.target.checked) {
    filtered.forEach(u => state.selectedPermUserIds.add(u.id));
  } else {
    filtered.forEach(u => state.selectedPermUserIds.delete(u.id));
  }
  renderPermUserList();
});

// Portal Filter inside editor
document.getElementById('perm-portal-filter')?.addEventListener('input', (e) => {
  state.permPortalSearchQuery = e.target.value;
  renderMatrixPortals();
});

// Select All / Deselect All portals
document.getElementById('btn-matrix-select-all')?.addEventListener('click', () => {
  document.querySelectorAll('input[name="matrix-portal"]').forEach(cb => {
    cb.checked = true;
    cb.closest('.matrix-item')?.classList.add('checked');
  });
  updateEditorCountBadge();
});

document.getElementById('btn-matrix-deselect-all')?.addEventListener('click', () => {
  document.querySelectorAll('input[name="matrix-portal"]').forEach(cb => {
    cb.checked = false;
    cb.closest('.matrix-item')?.classList.remove('checked');
  });
  updateEditorCountBadge();
});

// Save Individual User Permissions
document.getElementById('btn-save-permissions')?.addEventListener('click', async () => {
  const userId = state.selectedPermUserId;
  if (!userId) return;

  const selectedPortalIds = [];
  document.querySelectorAll('input[name="matrix-portal"]:checked').forEach(cb => {
    selectedPortalIds.push(cb.value);
  });

  try {
    await api(`/api/admin/users/${userId}/permissions`, {
      method: 'PUT',
      body: { portalIds: selectedPortalIds }
    });

    state.allPermissionsMap[userId] = selectedPortalIds;
    updatePermSummaryStats();
    renderPermUserList();

    const feedback = document.getElementById('matrix-save-feedback');
    if (feedback) {
      feedback.classList.remove('hidden');
      setTimeout(() => feedback.classList.add('hidden'), 3000);
    }

    showToast('Portal permissions updated and enforced immediately', 'success');
    if (userId === state.currentUser?.id) {
      await loadUserPortals();
    }
  } catch (err) {
    showToast(err.message || 'Failed to save permissions', 'error');
  }
});

// Bulk Permissions Assignment Flow
document.getElementById('btn-open-bulk-assign')?.addEventListener('click', () => {
  const count = state.selectedPermUserIds.size;
  if (count === 0) return;

  document.getElementById('bulk-target-count').textContent = `${count} employees`;

  const selectedUsers = state.allAdminUsers.filter(u => state.selectedPermUserIds.has(u.id));
  const sampleNames = selectedUsers.slice(0, 3).map(u => u.displayName).join(', ');
  const remainder = count > 3 ? ` and ${count - 3} others` : '';
  document.getElementById('bulk-target-summary').textContent = `${sampleNames}${remainder}`;

  // Populate Bulk Portal Grid
  const grid = document.getElementById('bulk-portal-grid');
  grid.innerHTML = '';
  state.allAdminPortals.forEach(portal => {
    const item = document.createElement('label');
    item.className = 'matrix-item';
    item.innerHTML = `
      <input type="checkbox" name="bulk-portal" value="${portal.id}">
      <div class="matrix-item-info">
        <span class="matrix-item-title">${escapeHtml(portal.name)}</span>
        <span class="matrix-item-category">${escapeHtml(portal.category || 'General')} • ${portal.isActive ? 'Active' : 'Inactive'}</span>
      </div>
    `;
    item.querySelector('input').addEventListener('change', (e) => {
      item.classList.toggle('checked', e.target.checked);
    });
    grid.appendChild(item);
  });

  openModal('modal-bulk-perms');
});

document.getElementById('btn-bulk-select-all')?.addEventListener('click', () => {
  document.querySelectorAll('input[name="bulk-portal"]').forEach(cb => {
    cb.checked = true;
    cb.closest('.matrix-item')?.classList.add('checked');
  });
});

document.getElementById('btn-bulk-deselect-all')?.addEventListener('click', () => {
  document.querySelectorAll('input[name="bulk-portal"]').forEach(cb => {
    cb.checked = false;
    cb.closest('.matrix-item')?.classList.remove('checked');
  });
});

document.getElementById('btn-submit-bulk-perms')?.addEventListener('click', async () => {
  const userIds = Array.from(state.selectedPermUserIds);
  if (userIds.length === 0) return;

  const portalIds = [];
  document.querySelectorAll('input[name="bulk-portal"]:checked').forEach(cb => {
    portalIds.push(cb.value);
  });

  const mode = document.querySelector('input[name="bulk-mode"]:checked')?.value || 'grant';

  try {
    await api('/api/admin/permissions/bulk', {
      method: 'POST',
      body: { userIds, portalIds, mode }
    });

    closeModal('modal-bulk-perms');
    showToast(`Successfully updated portal permissions for ${userIds.length} employees`, 'success');

    // Refresh permissions map
    const permRes = await api('/api/admin/permissions');
    state.allPermissionsMap = (permRes && permRes.permissions) || {};
    updatePermSummaryStats();
    renderPermUserList();

    if (state.selectedPermUserId) {
      selectPermUser(state.selectedPermUserId);
    }
    if (userIds.includes(state.currentUser?.id)) {
      await loadUserPortals();
    }
  } catch (err) {
    showToast(err.message || 'Failed to apply bulk permissions', 'error');
  }
});

// Clone Permissions Flow
document.getElementById('btn-copy-user-perms')?.addEventListener('click', () => {
  const user = state.allAdminUsers.find(u => u.id === state.selectedPermUserId);
  if (!user) return;

  document.getElementById('clone-target-user-name').textContent = user.displayName;
  const select = document.getElementById('clone-source-user-select');
  select.value = '';
  document.getElementById('clone-preview-box').classList.add('hidden');
  openModal('modal-clone-perms');
});

document.getElementById('clone-source-user-select')?.addEventListener('change', (e) => {
  const sourceId = e.target.value;
  const previewBox = document.getElementById('clone-preview-box');
  const tagsContainer = document.getElementById('clone-portal-tags');

  if (!sourceId) {
    previewBox.classList.add('hidden');
    return;
  }

  const portalIds = state.allPermissionsMap[sourceId] || [];
  document.getElementById('clone-preview-count').textContent = portalIds.length;
  tagsContainer.innerHTML = '';

  portalIds.forEach(pid => {
    const portal = state.allAdminPortals.find(p => p.id === pid);
    const tag = document.createElement('span');
    tag.className = 'clone-portal-tag';
    tag.textContent = portal ? portal.name : pid;
    tagsContainer.appendChild(tag);
  });

  previewBox.classList.remove('hidden');
});

document.getElementById('btn-confirm-clone-perms')?.addEventListener('click', async () => {
  const targetId = state.selectedPermUserId;
  const sourceId = document.getElementById('clone-source-user-select').value;

  if (!targetId || !sourceId) {
    showToast('Please select a source employee', 'error');
    return;
  }

  const portalIds = state.allPermissionsMap[sourceId] || [];

  try {
    await api(`/api/admin/users/${targetId}/permissions`, {
      method: 'PUT',
      body: { portalIds }
    });

    state.allPermissionsMap[targetId] = [...portalIds];
    closeModal('modal-clone-perms');
    showToast('Permissions cloned successfully', 'success');

    updatePermSummaryStats();
    renderPermUserList();
    selectPermUser(targetId);

    if (targetId === state.currentUser?.id) {
      await loadUserPortals();
    }
  } catch (err) {
    showToast(err.message || 'Failed to clone permissions', 'error');
  }
});

// Tab 5: Security Audit Logs
async function loadAdminAuditLogs() {
  const severity = document.getElementById('audit-filter-severity').value;
  const eventType = document.getElementById('audit-filter-event').value;
  const tbody = document.getElementById('admin-audit-tbody');
  tbody.innerHTML = '<tr><td colspan="7" class="text-center">Loading audit events...</td></tr>';

  let url = '/api/admin/security-events?limit=50';
  if (severity) url += `&severity=${encodeURIComponent(severity)}`;
  if (eventType) url += `&eventType=${encodeURIComponent(eventType)}`;

  try {
    const res = await api(url);
    tbody.innerHTML = '';

    if (!res.events || res.events.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">No security events found matching criteria.</td></tr>';
      return;
    }

    res.events.forEach(evt => {
      const tr = document.createElement('tr');
      const timeStr = new Date(evt.timestamp).toLocaleString();
      const sevClass = evt.severity === 'CRITICAL' ? 'status-inactive' : evt.severity === 'WARN' ? 'age-old' : 'status-active';

      tr.innerHTML = `
        <td class="font-mono text-muted" style="font-size:0.75rem">${escapeHtml(timeStr)}</td>
        <td><span class="status-pill ${sevClass}">${escapeHtml(evt.severity)}</span></td>
        <td><code>${escapeHtml(evt.eventType)}</code></td>
        <td>${escapeHtml(evt.userId || 'System/Unauth')}</td>
        <td class="font-mono">${escapeHtml(evt.ip)}</td>
        <td><strong>${escapeHtml(evt.result)}</strong></td>
        <td><small class="text-muted">${escapeHtml(JSON.stringify(evt.details || {}))}</small></td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    showToast('Failed to load audit logs', 'error');
  }
}

document.getElementById('audit-filter-severity').addEventListener('change', loadAdminAuditLogs);
document.getElementById('audit-filter-event').addEventListener('change', loadAdminAuditLogs);
document.getElementById('btn-refresh-audit').addEventListener('click', loadAdminAuditLogs);

// ==========================================================================
// 8. ADMIN USER PERSONAL LINKS CONTROLLER
// ==========================================================================

async function loadAdminUserPersonalLinks() {
  const search = (document.getElementById('admin-plinks-user-search')?.value || '').trim();
  const department = document.getElementById('admin-plinks-filter-dept')?.value || '';
  const hasLinks = document.getElementById('admin-plinks-filter-haslinks')?.value || 'all';

  let url = '/api/admin/user-personal-links';
  const params = [];
  if (search) params.push(`search=${encodeURIComponent(search)}`);
  if (department) params.push(`department=${encodeURIComponent(department)}`);
  if (hasLinks !== 'all') params.push(`hasLinks=${encodeURIComponent(hasLinks)}`);
  if (params.length) url += `?${params.join('&')}`;

  try {
    const res = await api(url);
    state.adminPlinksUsers = res.users || [];

    // Summary stats
    const userStatEl = document.getElementById('admin-plinks-stat-users');
    const linkStatEl = document.getElementById('admin-plinks-stat-links');
    if (userStatEl) userStatEl.textContent = res.totalUsers || 0;
    if (linkStatEl) linkStatEl.textContent = res.totalLinks || 0;

    // Populate department filter
    const deptSelect = document.getElementById('admin-plinks-filter-dept');
    if (deptSelect && deptSelect.options.length <= 1) {
      const depts = Array.from(new Set(state.adminPlinksUsers.map(u => (u.department || '').trim()).filter(Boolean))).sort();
      depts.forEach(d => {
        const opt = document.createElement('option');
        opt.value = d;
        opt.textContent = d;
        deptSelect.appendChild(opt);
      });
    }

    renderAdminPlinksUserList();

    // Auto-select first user or keep selected
    if (state.adminPlinksSelectedUserId && state.adminPlinksUsers.some(u => u.id === state.adminPlinksSelectedUserId)) {
      selectAdminPlinksUser(state.adminPlinksSelectedUserId, state.adminPlinksPage || 1);
    } else if (state.adminPlinksUsers.length > 0) {
      selectAdminPlinksUser(state.adminPlinksUsers[0].id, 1);
    } else {
      document.getElementById('admin-plinks-empty-user')?.classList.remove('hidden');
      document.getElementById('admin-plinks-details-box')?.classList.add('hidden');
    }
  } catch (err) {
    showToast(err.message || 'Failed to load employee personal links directory', 'error');
  }
}

function renderAdminPlinksUserList() {
  const container = document.getElementById('admin-plinks-user-list');
  if (!container) return;

  container.innerHTML = '';

  if (state.adminPlinksUsers.length === 0) {
    container.innerHTML = '<div class="text-muted text-center py-4" style="font-size:0.8125rem;">No employees match filters.</div>';
    return;
  }

  state.adminPlinksUsers.forEach(u => {
    const isActive = state.adminPlinksSelectedUserId === u.id;
    const row = document.createElement('div');
    row.className = `perm-user-item ${isActive ? 'active' : ''}`;
    row.dataset.userId = u.id;

    const initials = (u.displayName || u.username || 'U')
      .split(' ')
      .map(part => part[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();

    row.innerHTML = `
      <div class="perm-user-item-avatar">${escapeHtml(initials)}</div>
      <div class="perm-user-item-info">
        <span class="perm-user-item-name">${escapeHtml(u.displayName)}</span>
        <span class="perm-user-item-meta">${escapeHtml(u.employeeId || u.username)} • ${escapeHtml(u.department || 'General')}</span>
      </div>
      <span class="perm-user-item-badge ${u.linkCount > 0 ? 'has-access' : ''}">
        ${u.linkCount} ${u.linkCount === 1 ? 'Link' : 'Links'}
      </span>
    `;

    row.addEventListener('click', () => {
      selectAdminPlinksUser(u.id, 1);
    });

    container.appendChild(row);
  });
}

async function selectAdminPlinksUser(userId, page = 1) {
  state.adminPlinksSelectedUserId = userId;
  state.adminPlinksPage = page;

  // Sync active class in sidebar
  document.querySelectorAll('#admin-plinks-user-list .perm-user-item').forEach(el => {
    el.classList.toggle('active', el.dataset.userId === userId);
  });

  const emptyEl = document.getElementById('admin-plinks-empty-user');
  const detailsBox = document.getElementById('admin-plinks-details-box');

  const user = state.adminPlinksUsers.find(u => u.id === userId);
  if (!user) {
    if (emptyEl) emptyEl.classList.remove('hidden');
    if (detailsBox) detailsBox.classList.add('hidden');
    return;
  }

  if (emptyEl) emptyEl.classList.add('hidden');
  if (detailsBox) detailsBox.classList.remove('hidden');

  // Fill Header Banner
  const nameEl = document.getElementById('admin-plinks-user-name');
  if (nameEl) nameEl.textContent = user.displayName;

  const initials = (user.displayName || user.username || 'U')
    .split(' ')
    .map(p => p[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();
  const avatarEl = document.getElementById('admin-plinks-user-avatar');
  if (avatarEl) avatarEl.textContent = initials;

  const metaEl = document.getElementById('admin-plinks-user-meta');
  if (metaEl) metaEl.textContent = `${user.employeeId || user.username} • ${user.department || 'General'}`;

  const roleBadge = document.getElementById('admin-plinks-user-role');
  if (roleBadge) {
    roleBadge.textContent = user.role === 'admin' ? 'Administrator' : 'Standard User';
    roleBadge.className = `status-pill ${user.role === 'admin' ? 'status-inactive' : 'status-active'}`;
  }

  // Fetch paginated user links
  const query = state.adminPlinksQuery || '';
  const category = state.adminPlinksCategoryFilter || 'ALL';
  const sort = state.adminPlinksSort || 'newest';

  let url = `/api/admin/users/${userId}/personal-links?page=${page}&limit=8&sort=${encodeURIComponent(sort)}`;
  if (query) url += `&search=${encodeURIComponent(query)}`;
  if (category && category !== 'ALL') url += `&category=${encodeURIComponent(category)}`;

  const tbody = document.getElementById('admin-plinks-tbody');
  tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">Loading personal links...</td></tr>';

  try {
    const res = await api(url);
    const links = res.links || [];
    const totalCount = res.totalCount || 0;
    const totalPages = res.totalPages || 1;
    state.adminPlinksTotalPages = totalPages;

    const countBadge = document.getElementById('admin-plinks-user-badge');
    if (countBadge) countBadge.textContent = `${totalCount} ${totalCount === 1 ? 'Link' : 'Links'} Saved`;

    // Populate category dropdown
    const catSelect = document.getElementById('admin-plinks-category-filter');
    if (catSelect) {
      const currentCat = state.adminPlinksCategoryFilter || 'ALL';
      catSelect.innerHTML = '<option value="ALL">All Categories</option>';
      (res.categories || []).forEach(cat => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        if (cat === currentCat) opt.selected = true;
        catSelect.appendChild(opt);
      });
    }

    tbody.innerHTML = '';

    if (links.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center text-muted py-4">
            ${totalCount === 0 ? 'This employee has not added any personal links yet.' : 'No personal links match current filters.'}
          </td>
        </tr>
      `;
    } else {
      links.forEach(l => {
        const tr = document.createElement('tr');
        const createdStr = new Date(l.createdAt).toLocaleString(undefined, {
          month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
        });
        const updatedStr = new Date(l.updatedAt || l.createdAt).toLocaleString(undefined, {
          month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
        });

        tr.innerHTML = `
          <td><strong>${escapeHtml(l.title)}</strong></td>
          <td>
            <a href="${escapeHtml(isSafeUrl(l.url) ? l.url : '#')}" class="link plink-url-link" title="${escapeHtml(l.url)}">
              <span>${escapeHtml(l.url)}</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                <polyline points="15 3 21 3 21 9"></polyline>
                <line x1="10" y1="14" x2="21" y2="3"></line>
              </svg>
            </a>
          </td>
          <td><span class="plink-category-badge">${escapeHtml(l.category || 'General')}</span></td>
          <td class="text-muted" style="max-width:240px; font-size:0.8125rem;">${escapeHtml(l.description || '—')}</td>
          <td class="font-mono text-muted" style="font-size:0.75rem;">${escapeHtml(createdStr)}</td>
          <td class="font-mono text-muted" style="font-size:0.75rem;">${escapeHtml(updatedStr)}</td>
        `;
        tbody.appendChild(tr);
      });
    }

    // Update Pagination Bar
    const startIdx = totalCount === 0 ? 0 : (page - 1) * 8 + 1;
    const endIdx = Math.min(page * 8, totalCount);
    const pageInfoEl = document.getElementById('admin-plinks-page-info');
    if (pageInfoEl) pageInfoEl.textContent = `Showing ${startIdx} to ${endIdx} of ${totalCount} links`;

    const pageNumEl = document.getElementById('admin-plinks-page-num');
    if (pageNumEl) pageNumEl.textContent = `Page ${page} of ${totalPages}`;

    const prevBtn = document.getElementById('btn-admin-plinks-prev');
    const nextBtn = document.getElementById('btn-admin-plinks-next');
    if (prevBtn) prevBtn.disabled = page <= 1;
    if (nextBtn) nextBtn.disabled = page >= totalPages;
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center alert-error py-4">${escapeHtml(err.message || 'Failed to load user links')}</td></tr>`;
  }
}

// Admin Filters & Pagination Listeners
document.getElementById('admin-plinks-user-search')?.addEventListener('input', () => {
  loadAdminUserPersonalLinks();
});
document.getElementById('admin-plinks-filter-dept')?.addEventListener('change', () => {
  loadAdminUserPersonalLinks();
});
document.getElementById('admin-plinks-filter-haslinks')?.addEventListener('change', () => {
  loadAdminUserPersonalLinks();
});

document.getElementById('admin-plinks-query')?.addEventListener('input', (e) => {
  state.adminPlinksQuery = e.target.value;
  if (state.adminPlinksSelectedUserId) {
    selectAdminPlinksUser(state.adminPlinksSelectedUserId, 1);
  }
});

document.getElementById('admin-plinks-category-filter')?.addEventListener('change', (e) => {
  state.adminPlinksCategoryFilter = e.target.value;
  if (state.adminPlinksSelectedUserId) {
    selectAdminPlinksUser(state.adminPlinksSelectedUserId, 1);
  }
});

document.getElementById('admin-plinks-sort')?.addEventListener('change', (e) => {
  state.adminPlinksSort = e.target.value;
  if (state.adminPlinksSelectedUserId) {
    selectAdminPlinksUser(state.adminPlinksSelectedUserId, 1);
  }
});

document.getElementById('btn-admin-plinks-prev')?.addEventListener('click', () => {
  if (state.adminPlinksPage > 1 && state.adminPlinksSelectedUserId) {
    selectAdminPlinksUser(state.adminPlinksSelectedUserId, state.adminPlinksPage - 1);
  }
});

document.getElementById('btn-admin-plinks-next')?.addEventListener('click', () => {
  if (state.adminPlinksPage < state.adminPlinksTotalPages && state.adminPlinksSelectedUserId) {
    selectAdminPlinksUser(state.adminPlinksSelectedUserId, state.adminPlinksPage + 1);
  }
});

// ==========================================================================
// 8. PROFILE, MFA & SESSIONS MODALS
// ==========================================================================

// Change Password
document.getElementById('menu-item-change-pwd').addEventListener('click', () => {
  document.getElementById('pwd-current').value = '';
  document.getElementById('pwd-new').value = '';
  document.getElementById('pwd-confirm').value = '';
  openModal('modal-change-pwd');
});

document.getElementById('form-change-pwd').addEventListener('submit', async (e) => {
  e.preventDefault();
  const currentPassword = document.getElementById('pwd-current').value;
  const newPassword = document.getElementById('pwd-new').value;
  const confirmPassword = document.getElementById('pwd-confirm').value;

  if (newPassword !== confirmPassword) {
    showToast('New passwords do not match', 'error');
    return;
  }

  const pwdCheck = validatePasswordComplexity(newPassword);
  if (!pwdCheck.valid) {
    showToast(pwdCheck.error, 'error');
    return;
  }

  try {
    await api('/api/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword }
    });
    closeModal('modal-change-pwd');
    showToast('Password updated successfully. Other sessions logged out.', 'success');
  } catch (err) {
    showToast(err.message || 'Failed to update password', 'error');
  }
});

// MFA Enrollment
document.getElementById('menu-item-mfa-setup').addEventListener('click', async () => {
  try {
    const res = await api('/api/auth/mfa/enroll', { method: 'POST' });
    document.getElementById('mfa-qr-image').src = res.qrCodeDataUrl;
    document.getElementById('mfa-secret-code').textContent = res.secret;
    document.getElementById('mfa-confirm-code').value = '';
    document.getElementById('mfa-step-setup').classList.remove('hidden');
    document.getElementById('mfa-step-recovery').classList.add('hidden');
    openModal('modal-mfa-enroll');
  } catch (err) {
    showToast(err.message || 'Could not start MFA setup', 'error');
  }
});

document.getElementById('form-mfa-confirm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = document.getElementById('mfa-confirm-code').value.trim();
  if (!code) return;

  try {
    await api('/api/auth/mfa/confirm', {
      method: 'POST',
      body: { code }
    });

    state.currentUser.mfaEnabled = true;
    const mfaPill = document.getElementById('menu-mfa-status-pill');
    mfaPill.textContent = 'Active';
    mfaPill.className = 'pill-mfa pill-on';

    // Show Recovery Codes
    const codesList = document.getElementById('mfa-recovery-codes-list');
    codesList.innerHTML = '';
    // Display recovery codes saved in session
    showToast('MFA Authenticator successfully connected!', 'success');
    closeModal('modal-mfa-enroll');
  } catch (err) {
    showToast(err.message || 'Invalid verification code', 'error');
  }
});

// Active Sessions Manager
document.getElementById('menu-item-active-sessions').addEventListener('click', async () => {
  openModal('modal-sessions');
  const container = document.getElementById('sessions-list-container');
  container.innerHTML = '<p class="text-muted">Loading active sessions...</p>';

  try {
    const res = await api('/api/security/sessions');
    container.innerHTML = '';

    if (!res.sessions || res.sessions.length === 0) {
      container.innerHTML = '<p class="text-muted">No active sessions.</p>';
      return;
    }

    res.sessions.forEach(sess => {
      const item = document.createElement('div');
      item.className = 'session-item';

      const left = document.createElement('div');
      left.innerHTML = `
        <div style="font-weight:600;font-size:0.875rem">
          <span>IP: ${escapeHtml(sess.ip)}</span>
          ${sess.isCurrent ? '<span class="session-current-badge">Current Device</span>' : ''}
        </div>
        <div style="font-size:0.75rem;color:var(--text-muted);margin-top:0.2rem">
          Last active: ${new Date(sess.lastActivityAt).toLocaleString()}
        </div>
        <div style="font-size:0.6875rem;color:var(--text-muted);font-family:var(--font-mono)">
          ${escapeHtml(sess.userAgent)}
        </div>
      `;

      const right = document.createElement('div');
      if (!sess.isCurrent) {
        const btnRevoke = document.createElement('button');
        btnRevoke.className = 'btn btn-outline-danger btn-sm';
        btnRevoke.textContent = 'Revoke';
        btnRevoke.addEventListener('click', async () => {
          try {
            await api(`/api/security/sessions/${sess.id}`, { method: 'DELETE' });
            item.remove();
            showToast('Session revoked', 'info');
          } catch (e) {
            showToast('Failed to revoke session', 'error');
          }
        });
        right.appendChild(btnRevoke);
      }

      item.appendChild(left);
      item.appendChild(right);
      container.appendChild(item);
    });
  } catch (err) {
    container.innerHTML = '<p class="alert alert-error">Failed to load active sessions.</p>';
  }
});

// ==========================================================================
// 9. MODAL HELPERS & LIFECYCLE
// ==========================================================================
function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.remove('hidden');
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.add('hidden');
}

// Global modal close triggers
document.querySelectorAll('[data-close]').forEach(btn => {
  btn.addEventListener('click', () => {
    closeModal(btn.dataset.close);
  });
});

// ==========================================================================
// 11. KEYBOARD SHORTCUTS & ARROW GRID NAVIGATION
// ==========================================================================

function getActiveNavigationContext() {
  // If user is inside an open modal, disable card grid navigation
  const openModal = document.querySelector('.modal-overlay:not(.hidden)');
  if (openModal) return null;

  const dashSection = document.getElementById('section-dashboard');
  const plinksSection = document.getElementById('section-personal-links');

  if (dashSection && !dashSection.classList.contains('hidden')) {
    const grid = document.getElementById('portals-grid');
    const searchInput = document.getElementById('portal-search-input');
    const cards = grid && !grid.classList.contains('hidden')
      ? Array.from(grid.querySelectorAll('.portal-card'))
      : [];
    return { type: 'portal', grid, searchInput, cards };
  } else if (plinksSection && !plinksSection.classList.contains('hidden')) {
    const grid = document.getElementById('plinks-grid');
    const searchInput = document.getElementById('plinks-search-input');
    const cards = grid && !grid.classList.contains('hidden')
      ? Array.from(grid.querySelectorAll('.plink-card'))
      : [];
    return { type: 'plink', grid, searchInput, cards };
  }
  return null;
}

function getGridColumnCount(cards) {
  if (!cards || cards.length <= 1) return 1;
  const firstTop = cards[0].offsetTop;
  let cols = 0;
  for (let i = 0; i < cards.length; i++) {
    if (Math.abs(cards[i].offsetTop - firstTop) < 15) {
      cols++;
    } else {
      break;
    }
  }
  return Math.max(1, cols);
}

function focusCardElement(cards, index) {
  if (!cards || cards.length === 0) return;
  const clampedIndex = Math.max(0, Math.min(cards.length - 1, index));
  cards.forEach((card, idx) => {
    if (idx === clampedIndex) {
      card.classList.add('keyboard-focused');
      card.focus({ preventScroll: false });
      card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } else {
      card.classList.remove('keyboard-focused');
    }
  });
}

function clearAllCardFocus(cards) {
  if (!cards) return;
  cards.forEach(card => card.classList.remove('keyboard-focused'));
}

function activateCardElement(card, type) {
  if (!card) return;
  card.classList.add('keyboard-active-press');
  setTimeout(() => card.classList.remove('keyboard-active-press'), 160);

  if (type === 'portal') {
    card.click();
  } else if (type === 'plink') {
    const primaryLink = card.querySelector('.plink-action-buttons a') || card.querySelector('.plink-url-link');
    if (primaryLink) {
      const targetHref = primaryLink.getAttribute('href') || primaryLink.href;
      if (targetHref && targetHref !== '#') {
        navigateToSafeUrl(targetHref);
      } else {
        card.click();
      }
    } else {
      card.click();
    }
  }
}

// Global Keydown Handler (Escape, Enter, Up, Down, Left, Right, /, V)
window.addEventListener('keydown', (e) => {
  // 1. ESCAPE: Close any open modal first, or clear card focus / search input
  if (e.key === 'Escape') {
    const openModals = document.querySelectorAll('.modal-overlay:not(.hidden)');
    if (openModals.length > 0) {
      openModals.forEach(modal => modal.classList.add('hidden'));
      return;
    }
    const focusedCard = document.querySelector('.keyboard-focused');
    if (focusedCard) {
      focusedCard.classList.remove('keyboard-focused');
      focusedCard.blur();
      return;
    }
    const activeEl = document.activeElement;
    if (activeEl && (activeEl.id === 'portal-search-input' || activeEl.id === 'plinks-search-input')) {
      if (activeEl.value) {
        activeEl.value = '';
        activeEl.dispatchEvent(new Event('input'));
      }
      activeEl.blur();
      return;
    }
    return;
  }

  const activeEl = document.activeElement;
  const isInputOrTextarea = activeEl && (
    activeEl.tagName === 'INPUT' ||
    activeEl.tagName === 'TEXTAREA' ||
    activeEl.tagName === 'SELECT' ||
    activeEl.isContentEditable
  );

  // 2. QUICK SEARCH KEYBINDING: '/' or 'Ctrl+K' / 'Cmd+K'
  if ((e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) && !isInputOrTextarea) {
    const ctx = getActiveNavigationContext();
    if (ctx && ctx.searchInput) {
      e.preventDefault();
      ctx.searchInput.focus();
      ctx.searchInput.select();
      return;
    }
  }

  const ctx = getActiveNavigationContext();
  if (!ctx || !ctx.cards || ctx.cards.length === 0) return;

  const { cards, searchInput, type } = ctx;
  const isSearchFocused = activeEl === searchInput;

  // If another input/textarea is active, let native behavior take precedence
  if (isInputOrTextarea && !isSearchFocused) {
    return;
  }

  let currentIndex = cards.findIndex(c => c === activeEl || c.classList.contains('keyboard-focused'));

  // 3. ENTER KEY: Launch / Open currently focused card (or first card if searching)
  if (e.key === 'Enter') {
    if (isSearchFocused) {
      e.preventDefault();
      const targetIndex = currentIndex >= 0 ? currentIndex : 0;
      activateCardElement(cards[targetIndex], type);
      return;
    } else if (currentIndex >= 0) {
      e.preventDefault();
      activateCardElement(cards[currentIndex], type);
      return;
    }
  }

  // 4. VAULT SHORTCUT ('v' or 'V' on portal cards)
  if ((e.key === 'v' || e.key === 'V') && !isInputOrTextarea && currentIndex >= 0 && type === 'portal') {
    const vaultBtn = cards[currentIndex].querySelector('.btn-open-vault');
    if (vaultBtn) {
      e.preventDefault();
      vaultBtn.click();
      return;
    }
  }

  // 5. ARROW KEYS (Up, Down, Left, Right)
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    // When inside search input, ArrowDown enters the card grid
    if (isSearchFocused) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        focusCardElement(cards, 0);
        return;
      }
      return; // ArrowLeft, ArrowRight, ArrowUp allow regular text cursor movement
    }

    e.preventDefault();
    const cols = getGridColumnCount(cards);

    if (e.key === 'ArrowRight') {
      const nextIndex = currentIndex < 0 ? 0 : Math.min(cards.length - 1, currentIndex + 1);
      focusCardElement(cards, nextIndex);
    } else if (e.key === 'ArrowLeft') {
      const nextIndex = currentIndex < 0 ? 0 : Math.max(0, currentIndex - 1);
      focusCardElement(cards, nextIndex);
    } else if (e.key === 'ArrowDown') {
      const nextIndex = currentIndex < 0 ? 0 : Math.min(cards.length - 1, currentIndex + cols);
      focusCardElement(cards, nextIndex);
    } else if (e.key === 'ArrowUp') {
      if (currentIndex < 0) {
        focusCardElement(cards, 0);
      } else if (currentIndex - cols < 0) {
        // Navigating above top row moves focus back into the search box
        clearAllCardFocus(cards);
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
      } else {
        focusCardElement(cards, currentIndex - cols);
      }
    }
  }
});

// ==========================================================================
// 10. INITIALIZATION
// ==========================================================================
document.addEventListener('DOMContentLoaded', () => {
  if (window.location.protocol === 'file:') {
    const banner = document.createElement('div');
    banner.style.cssText = 'background:#fef3c7;color:#92400e;padding:12px 18px;text-align:center;font-size:14px;font-weight:600;border-bottom:2px solid #fde68a;position:sticky;top:0;z-index:99999;box-shadow:0 2px 4px rgba(0,0,0,0.05);';
    banner.innerHTML = '⚠️ You opened index.html directly from your file system. Please visit <a href="http://192.168.1.91:7050" style="color:#b45309;text-decoration:underline;font-weight:700;">http://192.168.1.91:7050</a> in your browser for secure session cookie access.';
    document.body.prepend(banner);
  }
  checkAuthSession();
});

// Global safeguard: Ensure all website links navigate in current active tab and block unsafe protocols
document.addEventListener('click', (e) => {
  const link = e.target.closest('a');
  if (!link) return;

  // Enforce same-tab navigation across all links (strip target="_blank")
  if (link.getAttribute('target') === '_blank') {
    link.removeAttribute('target');
  }

  const href = link.getAttribute('href');
  if (!href || href === '#' || href.startsWith('javascript:')) {
    if (href && href.startsWith('javascript:')) {
      e.preventDefault();
      console.warn('[Navigation] Blocked unsafe javascript: link');
    }
    return;
  }

  // Allow native download links and relative API export/template downloads
  if (link.hasAttribute('download') || href.startsWith('/api/crushing/') || href.startsWith('/downloads/')) {
    return;
  }

  // Validate safe URL for regular website navigation
  if (!isSafeUrl(href)) {
    e.preventDefault();
    console.warn('[Navigation] Blocked unsafe link destination:', href);
    return;
  }

  // Internal tab hash routes (e.g. #crushing, #dashboard)
  if (href.startsWith('#')) {
    const tabName = href.substring(1);
    if (TABS[tabName]) {
      e.preventDefault();
      navigateToTab(tabName, TABS[tabName], { push: true });
      return;
    }
  }

  // External website navigation in the same tab with state preservation
  if (href.startsWith('http://') || href.startsWith('https://')) {
    e.preventDefault();
    navigateToExternalUrl(href);
    return;
  }
}, true);

// Browser Back & Forward Popstate Navigation Handler
window.addEventListener('popstate', (e) => {
  const urlParams = new URLSearchParams(window.location.search);
  const targetTab = (e.state && e.state.tab) || urlParams.get('tab') || 'dashboard';
  const targetTitle = TABS[targetTab] || 'My Portals';

  let restoreState = null;
  if (e.state) {
    restoreState = {
      tab: e.state.tab || targetTab,
      categoryFilter: e.state.categoryFilter || urlParams.get('cat') || 'ALL',
      searchQuery: e.state.searchQuery || urlParams.get('q') || '',
      scrollY: typeof e.state.scrollY === 'number' ? e.state.scrollY : 0,
      scrollX: typeof e.state.scrollX === 'number' ? e.state.scrollX : 0
    };
  } else {
    const saved = getSavedPageState();
    if (saved && saved.tab === targetTab) {
      restoreState = saved;
    } else {
      restoreState = {
        tab: targetTab,
        categoryFilter: urlParams.get('cat') || 'ALL',
        searchQuery: urlParams.get('q') || '',
        scrollY: 0,
        scrollX: 0
      };
    }
  }

  // Apply tab without pushing a new history entry
  applyNavTab(targetTab, targetTitle, restoreState);
});

// Restore State from bfcache (Back-Forward Cache)
window.addEventListener('pageshow', (event) => {
  const saved = getSavedPageState();
  if (saved && state.currentUser) {
    const urlParams = new URLSearchParams(window.location.search);
    const targetTab = (history.state && history.state.tab) || urlParams.get('tab') || saved.tab || 'dashboard';
    applyNavTab(targetTab, TABS[targetTab] || 'My Portals', saved);
  }
});

// Real-time Scroll Position & State Persistence
let scrollPersistTimer = null;
window.addEventListener('scroll', () => {
  if (scrollPersistTimer) return;
  scrollPersistTimer = setTimeout(() => {
    scrollPersistTimer = null;
    if (state.currentUser && (state.activeTab === 'dashboard' || !state.activeTab)) {
      saveCurrentPageState();
    }
  }, 150);
}, { passive: true });

window.addEventListener('pagehide', () => {
  if (state.currentUser) {
    saveCurrentPageState();
  }
});


// Clean up any stale security deadline
localStorage.removeItem('rbpssk_security_deadline');
localStorage.removeItem('rbpssk_security_portal');
const staleBanner = document.getElementById('portal-security-timer-banner');
if (staleBanner) staleBanner.remove();

// ==========================================================================
// 11. SUGARCANE CRUSHING ANALYTICS & POWER BI ENGINE
// ==========================================================================

const crushState = {
  filters: {
    seasonId: 'ALL',
    unitNumber: 'ALL',
    startDate: '',
    endDate: ''
  },
  activeSubtab: 'dashboard',
  meta: { seasons: [], units: [] },
  charts: {},
  unitSort: 'highest',
  analyticsData: null,
  drilldown: { level: 'root', label: 'All Levels' },
  previewData: null,
  countdownInterval: null
};

function formatMT(num) {
  if (num === null || num === undefined || isNaN(num)) return '0.00';
  return Number(num).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// 11.1 Load Crushing Metadata & Dashboard Data
async function loadCrushingData() {
  try {
    // 1. Fetch metadata if not loaded
    if (!crushState.meta.seasons || crushState.meta.seasons.length === 0) {
      const metaRes = await api('/api/crushing/meta');
      crushState.meta = metaRes;
      populateSeasonDropdown(metaRes.seasons);
      populateUnitDropdown(metaRes.units);
    }

    // 2. Fetch analytics
    const queryParams = new URLSearchParams();
    if (crushState.filters.startDate) queryParams.set('startDate', crushState.filters.startDate);
    if (crushState.filters.endDate) queryParams.set('endDate', crushState.filters.endDate);
    if (crushState.filters.seasonId && crushState.filters.seasonId !== 'ALL') queryParams.set('seasonId', crushState.filters.seasonId);
    if (crushState.filters.unitNumber && crushState.filters.unitNumber !== 'ALL') queryParams.set('unitNumber', crushState.filters.unitNumber);

    const data = await api(`/api/crushing/analytics?${queryParams.toString()}`);
    crushState.analyticsData = data;

    // Update 8 KPI Cards
    updateCrushingKPIs(data.kpis);

    // Update Management Insights
    if (data.insights) {
      renderManagementInsights(data.insights);
    }

    // Render / Update Power BI Charts if in dashboard subview
    if (crushState.activeSubtab === 'dashboard') {
      renderPowerBICharts(data.charts);
    } else {
      loadCrushSubtabData(crushState.activeSubtab);
    }
  } catch (err) {
    console.error('[CRUSHING_CLIENT] Error loading crushing data:', err);
    showToast('Failed to load crushing data: ' + err.message, 'error');
  }
}

function populateSeasonDropdown(seasons) {
  const select = document.getElementById('crush-filter-season');
  if (!select) return;
  select.innerHTML = '<option value="ALL">All Seasons</option>';
  seasons.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = `${s.season_name}${s.status === 'active' ? ' (Active)' : ''}`;
    if (s.status === 'active' && crushState.filters.seasonId === 'ALL') {
      opt.selected = true;
      crushState.filters.seasonId = s.id;
    }
    select.appendChild(opt);
  });
}

function populateUnitDropdown(units) {
  if (!Array.isArray(units) || units.length === 0) return;
  const select = document.getElementById('crush-filter-unit');
  if (select) {
    const currentVal = select.value || 'ALL';
    select.innerHTML = '<option value="ALL">All Factory Units</option>';
    units.forEach(u => {
      const opt = document.createElement('option');
      opt.value = u.unit_number;
      opt.textContent = u.unit_name || `Unit ${u.unit_number}`;
      if (String(u.unit_number) === String(currentVal)) opt.selected = true;
      select.appendChild(opt);
    });
  }
}

function updateCrushingKPIs(kpis) {
  if (!kpis) return;

  // 1. Total Crushing
  const totalEl = document.getElementById('kpi-total-crushing');
  if (totalEl) totalEl.textContent = formatMT(kpis.totalCrushing);

  // 2. Today's Crushing
  const todayEl = document.getElementById('kpi-today-crushing');
  if (todayEl) todayEl.textContent = formatMT(kpis.todayCrushing);
  const todayBadge = document.getElementById('kpi-today-badge');
  if (todayBadge) {
    todayBadge.textContent = kpis.isTodayPartial ? 'In-Progress' : 'Confirmed';
    todayBadge.className = `kpi-badge ${kpis.isTodayPartial ? 'badge-live' : ''}`;
  }
  const todayDateEl = document.getElementById('kpi-today-date');
  if (todayDateEl) {
    todayDateEl.textContent = `Operating Date: ${kpis.todayDate || '-'}${kpis.isTodayPartial ? ' (Partial)' : ''}`;
  }

  // 3. Current Season Crushing
  const seasonEl = document.getElementById('kpi-season-crushing');
  if (seasonEl) seasonEl.textContent = formatMT(kpis.currentSeasonCrushing);
  const seasonNameEl = document.getElementById('kpi-active-season-name');
  if (seasonNameEl) seasonNameEl.textContent = kpis.activeSeasonName || 'Season';
  const seasonProgressSub = document.getElementById('kpi-season-progress-sub');
  if (seasonProgressSub) {
    if (kpis.seasonTargetTons) {
      seasonProgressSub.textContent = `Progress: ${kpis.seasonProgressPct}% of ${(kpis.seasonTargetTons / 100000).toFixed(1)}L MT target`;
    } else {
      seasonProgressSub.textContent = 'Season-to-date cumulative crushing';
    }
  }

  // 4. Average Daily Crushing
  const avgEl = document.getElementById('kpi-avg-daily');
  if (avgEl) avgEl.textContent = formatMT(kpis.avgDailyCrushing);
  const opDaysEl = document.getElementById('kpi-operating-days-text');
  if (opDaysEl) opDaysEl.textContent = `Calculated over ${kpis.totalOperatingDays} active operating days`;

  // 5. Peak Daily Crushing
  const highestEl = document.getElementById('kpi-highest-daily');
  if (highestEl) highestEl.textContent = formatMT(kpis.highestDaily ? kpis.highestDaily.amount : 0);
  const highestDateEl = document.getElementById('kpi-highest-date');
  if (highestDateEl) {
    highestDateEl.textContent = `Peak Date: ${kpis.highestDaily && kpis.highestDaily.date ? kpis.highestDaily.date : '-'}`;
  }

  // 6. Total Operating Days
  const opDaysCardEl = document.getElementById('kpi-op-days');
  if (opDaysCardEl) opDaysCardEl.textContent = kpis.totalOperatingDays;

  // 7. Active Factory Units (Dynamic capacity listing)
  const activeUnitsEl = document.getElementById('kpi-active-units');
  if (activeUnitsEl) activeUnitsEl.textContent = kpis.activeUnits;
  const activeUnitsSub = document.getElementById('kpi-active-units-sub');
  if (activeUnitsSub) {
    const units = (crushState.meta.units || []).filter(u => u.status === 'active');
    if (units.length > 0) {
      activeUnitsSub.textContent = units.map(u => `U${u.unit_number} (${u.capacity_tcd || 3500} TCD)`).join(' + ');
    } else {
      activeUnitsSub.textContent = 'Active milling capacity';
    }
  }

  // 8. Units Reporting Today / Coverage
  const cov = kpis.reportingCoverage || {};
  const coverageEl = document.getElementById('kpi-reporting-coverage');
  if (coverageEl) {
    coverageEl.textContent = `${cov.reportedUnitsCount || 0} / ${cov.expectedUnitsCount || 0}`;
  }
  const coverageBadge = document.getElementById('kpi-coverage-badge');
  if (coverageBadge) {
    coverageBadge.textContent = `${cov.coveragePercent || 0}%`;
    coverageBadge.className = `kpi-badge ${(cov.coveragePercent === 100) ? 'badge-live' : ''}`;
  }
  const coverageSub = document.getElementById('kpi-coverage-sub');
  if (coverageSub) {
    coverageSub.textContent = cov.statusLabel || 'Units reported today';
  }
}

// 11.2 Render Management Insights Banner
function renderManagementInsights(insights) {
  const container = document.getElementById('insights-grid-body');
  if (!container) return;

  const cardsHtml = [];

  // 1. Facts
  (insights.facts || []).forEach(f => {
    cardsHtml.push(`
      <div class="insight-item type-success">
        <span class="insight-item-title">${escapeHtml(f.title)}</span>
        <span class="insight-item-message">${escapeHtml(f.message)}</span>
      </div>
    `);
  });

  // 2. Missing Data Alerts
  (insights.missingDataAlerts || []).forEach(a => {
    cardsHtml.push(`
      <div class="insight-item type-danger">
        <span class="insight-item-title">${escapeHtml(a.title)}</span>
        <span class="insight-item-message">${escapeHtml(a.message)}</span>
      </div>
    `);
  });

  // 3. Operational Notices
  (insights.operationalNotices || []).forEach(n => {
    cardsHtml.push(`
      <div class="insight-item type-info">
        <span class="insight-item-title">${escapeHtml(n.title)}</span>
        <span class="insight-item-message">${escapeHtml(n.message)}</span>
      </div>
    `);
  });

  if (cardsHtml.length === 0) {
    container.innerHTML = `
      <div class="insight-item type-info" style="grid-column: 1 / -1;">
        <span class="insight-item-title">System Status Normal</span>
        <span class="insight-item-message">All operational parameters and unit report submissions are balanced.</span>
      </div>
    `;
  } else {
    container.innerHTML = cardsHtml.join('');
  }

  const updatedEl = document.getElementById('insights-last-updated');
  if (updatedEl) {
    const now = new Date();
    updatedEl.textContent = `Updated ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  }
}

// 11.3 Render Power BI Interactive Charts (Chart.js)
function renderPowerBICharts(charts) {
  if (!window.Chart || !charts) return;

  // Global defaults
  Chart.defaults.font.family = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  Chart.defaults.color = '#64748b';
  Chart.defaults.plugins.tooltip.backgroundColor = '#0f172a';
  Chart.defaults.plugins.tooltip.titleColor = '#ffffff';
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.cornerRadius = 6;

  // CHART 1: Daily Crushing Trend
  const peakDate = charts.dailyTrend.peakDate;
  const pointRadii = charts.dailyTrend.labels.map(d => (d === peakDate ? 6 : 3));
  const pointBackgrounds = charts.dailyTrend.labels.map(d => (d === peakDate ? '#e11d48' : '#0284c7'));

  renderChart('chart-daily-trend', {
    type: 'line',
    data: {
      labels: charts.dailyTrend.labels,
      datasets: [{
        label: 'Daily Crushing (MT)',
        data: charts.dailyTrend.values,
        borderColor: '#0284c7',
        backgroundColor: 'rgba(2, 132, 199, 0.12)',
        borderWidth: 2.5,
        fill: true,
        tension: 0.35,
        pointBackgroundColor: pointBackgrounds,
        pointBorderColor: pointBackgrounds,
        pointRadius: pointRadii,
        pointHoverRadius: 7
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => `Daily Total: ${formatMT(ctx.parsed.y)} MT${ctx.label === peakDate ? ' ★ (Peak Day)' : ''}`
          }
        }
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          beginAtZero: false,
          grid: { color: '#f1f5f9' },
          ticks: { callback: v => `${v.toLocaleString()} MT` }
        }
      },
      onClick: (e, elements) => {
        if (elements.length > 0) {
          const idx = elements[0].index;
          const date = charts.dailyTrend.labels[idx];
          drillDownTo('day', date, `Date: ${date}`);
        }
      }
    }
  });

  // CHART 2: Factory Unit Performance (Sortable)
  renderUnitPerformanceChart(charts.unitPerformance);

  // CHART 3: Weekly Crushing Analysis
  renderChart('chart-weekly-analysis', {
    type: 'bar',
    data: {
      labels: charts.weeklyAnalysis.labels,
      datasets: [{
        label: 'Weekly Total (MT)',
        data: charts.weeklyAnalysis.values,
        backgroundColor: '#0369a1',
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: (items) => items[0].label,
            label: (ctx) => `Weekly Total: ${formatMT(ctx.parsed.y)} MT (Avg: ${formatMT(charts.weeklyAnalysis.averages[ctx.dataIndex])} MT/day)`
          }
        }
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          beginAtZero: true,
          grid: { color: '#f1f5f9' },
          ticks: { callback: v => `${v.toLocaleString()} MT` }
        }
      },
      onClick: (e, elements) => {
        if (elements.length > 0) {
          const idx = elements[0].index;
          drillDownTo('week', charts.weeklyAnalysis.labels[idx], charts.weeklyAnalysis.labels[idx]);
        }
      }
    }
  });

  // CHART 4: Monthly Crushing Trend
  renderChart('chart-monthly-trend', {
    type: 'bar',
    data: {
      labels: charts.monthlyTrend.labels,
      datasets: [{
        label: 'Monthly Crushing (MT)',
        data: charts.monthlyTrend.values,
        backgroundColor: '#4f46e5',
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => `Total: ${formatMT(ctx.parsed.y)} MT (Operating Days: ${charts.monthlyTrend.days[ctx.dataIndex]})`
          }
        }
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          beginAtZero: true,
          grid: { color: '#f1f5f9' },
          ticks: { callback: v => `${v.toLocaleString()} MT` }
        }
      }
    }
  });

  // CHART 5: Cumulative Crushing Trajectory
  const cumulativeDatasets = [{
    label: 'Cumulative Production (MT)',
    data: charts.cumulativeCrushing.values,
    borderColor: '#059669',
    backgroundColor: 'rgba(5, 150, 105, 0.15)',
    borderWidth: 2.5,
    fill: true,
    tension: 0.2,
    pointRadius: 0,
    pointHoverRadius: 5
  }];

  renderChart('chart-cumulative-crushing', {
    type: 'line',
    data: {
      labels: charts.cumulativeCrushing.labels,
      datasets: cumulativeDatasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => `Cumulative Total: ${formatMT(ctx.parsed.y)} MT`
          }
        }
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          beginAtZero: true,
          grid: { color: '#f1f5f9' },
          ticks: { callback: v => `${v.toLocaleString()} MT` }
        }
      }
    }
  });

  // CHART 6: Multi-Season Comparison
  const seasonColors = charts.seasonComparison.seasons.map(s => (s.status === 'active' ? '#0284c7' : '#94a3b8'));
  renderChart('chart-season-comparison', {
    type: 'bar',
    data: {
      labels: charts.seasonComparison.labels,
      datasets: [{
        label: 'Season Total (MT)',
        data: charts.seasonComparison.values,
        backgroundColor: seasonColors,
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const item = charts.seasonComparison.seasons[ctx.dataIndex];
              return item.hasData
                ? `Total: ${formatMT(ctx.parsed.y)} MT (${item.operatingDays} operating days)`
                : 'Historical Data Not Available';
            }
          }
        }
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          beginAtZero: true,
          grid: { color: '#f1f5f9' },
          ticks: { callback: v => `${v.toLocaleString()} MT` }
        }
      }
    }
  });

  // CHART 7: Recent Period vs Previous Period Comparison (Completed Days)
  const recentData = charts.recentPeriodComparison || charts.dayWiseComparison;
  const growthBox = document.getElementById('recent-period-status-box');
  if (growthBox && recentData.summary) {
    const s = recentData.summary;
    const sign = s.isGrowth ? '+' : '';
    const chipClass = s.isGrowth ? 'positive' : 'negative';
    const arrow = s.isGrowth ? '▲' : '▼';
    growthBox.innerHTML = `
      <span class="growth-chip ${chipClass}">
        ${arrow} ${sign}${s.difference.toLocaleString()} MT (${sign}${s.percentageChange}%)
      </span>
    `;
  }

  renderChart('chart-daywise-comparison', {
    type: 'bar',
    data: {
      labels: recentData.labels,
      datasets: [
        {
          label: 'Current 7 Completed Days (MT)',
          data: recentData.current,
          backgroundColor: '#0284c7',
          borderRadius: 4
        },
        {
          label: 'Previous 7 Completed Days (MT)',
          data: recentData.previous,
          backgroundColor: '#cbd5e1',
          borderRadius: 4
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'top' },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${formatMT(ctx.parsed.y)} MT`
          }
        }
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          beginAtZero: true,
          grid: { color: '#f1f5f9' },
          ticks: { callback: v => `${v.toLocaleString()} MT` }
        }
      }
    }
  });
}

function renderUnitPerformanceChart(unitPerfData) {
  if (!unitPerfData) return;

  let unitsList = unitPerfData.sortedByHighest || unitPerfData.units || [];
  if (crushState.unitSort === 'lowest') {
    unitsList = unitPerfData.sortedByLowest || [...unitsList].reverse();
  } else if (crushState.unitSort === 'name') {
    unitsList = unitPerfData.sortedByName || [...unitsList].sort((a, b) => a.unitNumber - b.unitNumber);
  }

  const subEl = document.getElementById('chart-unit-perf-sub');
  if (subEl) {
    subEl.textContent = `Production breakdown across ${unitsList.length} factory milling units`;
  }

  renderChart('chart-unit-performance', {
    type: 'bar',
    data: {
      labels: unitsList.map(u => u.unitName || `Unit ${u.unitNumber}`),
      datasets: [{
        axis: 'y',
        label: 'Crushing (MT)',
        data: unitsList.map(u => u.totalCrushing),
        backgroundColor: unitsList.map(u => u.color || '#0284c7'),
        borderRadius: 6
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const u = unitsList[ctx.dataIndex];
              return `${formatMT(ctx.parsed.x)} MT (${u.contributionPercentage}% share, avg ${formatMT(u.dailyAverage)} MT/day)`;
            }
          }
        }
      },
      scales: {
        x: {
          beginAtZero: true,
          grid: { color: '#f1f5f9' },
          ticks: { callback: v => `${v.toLocaleString()} MT` }
        },
        y: { grid: { display: false } }
      }
    }
  });
}

// Chart 2 sorting buttons handler
document.querySelectorAll('#unit-sort-controls .sort-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#unit-sort-controls .sort-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    crushState.unitSort = btn.dataset.sort || 'highest';
    if (crushState.analyticsData && crushState.analyticsData.charts) {
      renderUnitPerformanceChart(crushState.analyticsData.charts.unitPerformance);
    }
  });
});

function renderChart(canvasId, config) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  if (crushState.charts[canvasId]) {
    crushState.charts[canvasId].destroy();
  }
  const ctx = canvas.getContext('2d');
  crushState.charts[canvasId] = new Chart(ctx, config);
}

// 11.4 Interactive Drilldown
function drillDownTo(level, key, label) {
  crushState.drilldown = { level, key, label };
  const nav = document.getElementById('drilldown-breadcrumbs');
  if (!nav) return;

  nav.innerHTML = `
    <span class="crumb" onclick="resetDrilldown()">All Levels</span>
    <span>›</span>
    <span class="crumb active">${escapeHtml(label)}</span>
  `;

  if (level === 'day') {
    switchCrushSubtab('daywise');
    const startInput = document.getElementById('crush-filter-start');
    const endInput = document.getElementById('crush-filter-end');
    if (startInput) startInput.value = key;
    if (endInput) endInput.value = key;
    crushState.filters.startDate = key;
    crushState.filters.endDate = key;
    loadCrushingData();
  } else if (level === 'week') {
    switchCrushSubtab('weekwise');
  }
}

window.resetDrilldown = function() {
  crushState.drilldown = { level: 'root', label: 'All Levels' };
  const nav = document.getElementById('drilldown-breadcrumbs');
  if (nav) nav.innerHTML = '<span class="crumb active">All Levels</span>';
  crushState.filters.startDate = '';
  crushState.filters.endDate = '';
  document.getElementById('crush-filter-start').value = '';
  document.getElementById('crush-filter-end').value = '';
  loadCrushingData();
};

// 11.5 Subnav Switcher & Detailed Reports Rendering
function switchCrushSubtab(subtab) {
  crushState.activeSubtab = subtab;
  document.querySelectorAll('.crush-subnav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.subtab === subtab);
  });
  document.querySelectorAll('.crush-subview').forEach(view => {
    view.classList.toggle('hidden', view.id !== `subview-${subtab}`);
  });

  if (subtab !== 'dashboard') {
    loadCrushSubtabData(subtab);
  }
}

document.querySelectorAll('.crush-subnav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    switchCrushSubtab(btn.dataset.subtab);
  });
});

async function loadCrushSubtabData(subtab) {
  const queryParams = new URLSearchParams();
  if (crushState.filters.startDate) queryParams.set('startDate', crushState.filters.startDate);
  if (crushState.filters.endDate) queryParams.set('endDate', crushState.filters.endDate);
  if (crushState.filters.seasonId && crushState.filters.seasonId !== 'ALL') queryParams.set('seasonId', crushState.filters.seasonId);
  if (crushState.filters.unitNumber && crushState.filters.unitNumber !== 'ALL') queryParams.set('unitNumber', crushState.filters.unitNumber);

  try {
    if (subtab === 'daywise') {
      const res = await api(`/api/crushing/reports/day-wise?${queryParams.toString()}`);
      renderDaywiseReport(res);
    } else if (subtab === 'weekwise') {
      const res = await api(`/api/crushing/reports/week-wise?${queryParams.toString()}`);
      renderWeekwiseReport(res);
    } else if (subtab === 'monthwise') {
      const res = await api(`/api/crushing/reports/month-wise?${queryParams.toString()}`);
      renderMonthwiseReport(res);
    } else if (subtab === 'seasonwise') {
      const res = await api(`/api/crushing/reports/season-wise`);
      renderSeasonwiseReport(res);
    } else if (subtab === 'unitwise') {
      const res = await api(`/api/crushing/reports/unit-wise?${queryParams.toString()}`);
      renderUnitwiseReport(res);
    } else if (subtab === 'batches') {
      const res = await api(`/api/crushing/import/batches`);
      renderBatchesReport(res);
    } else if (subtab === 'units') {
      loadCrushingUnitsTable();
    }
  } catch (err) {
    showToast('Failed to load ' + subtab + ' report: ' + err.message, 'error');
  }
}

// Render Day-wise Report Table (Dynamic N Units & Explicit Data States)
function renderDaywiseReport(data) {
  const thead = document.getElementById('daywise-thead');
  const tbody = document.getElementById('daywise-tbody');
  const chips = document.getElementById('daywise-summary-chips');
  if (!tbody) return;

  const units = (data.units && data.units.length > 0)
    ? data.units
    : (crushState.meta.units || []);

  if (thead) {
    thead.innerHTML = `
      <tr>
        <th>Date</th>
        ${units.map(u => `<th>${escapeHtml(u.unit_name || ('Unit ' + u.unit_number))} (MT)</th>`).join('')}
        <th>Total Daily Crushing (MT)</th>
      </tr>
    `;
  }

  if (chips && data.summary) {
    chips.innerHTML = `
      <span class="meta-pill-item"><span class="meta-label">Total Crushing:</span> <strong>${formatMT(data.summary.totalCrushing)} MT</strong></span>
      <span class="meta-pill-item"><span class="meta-label">Operating Days:</span> <strong>${data.summary.totalOperatingDays} Days</strong></span>
      <span class="meta-pill-item"><span class="meta-label">Daily Avg:</span> <strong>${formatMT(data.summary.averageCrushing)} MT</strong></span>
      <span class="meta-pill-item"><span class="meta-label">Peak:</span> <strong>${formatMT(data.summary.highestCrushing)} MT</strong></span>
    `;
  }

  if (!data.rows || data.rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${2 + units.length}" class="text-center text-muted" style="padding: 2rem;">No production records found for the selected filter range.</td></tr>`;
    return;
  }

  tbody.innerHTML = data.rows.map(r => {
    const unitCells = units.map(u => {
      const cellData = r.units ? r.units[u.unit_number] : null;
      if (cellData && cellData.status === 'reported') {
        return `<td><span class="badge-reported">${formatMT(cellData.value)} MT</span></td>`;
      } else if (cellData && cellData.status === 'zero_production') {
        return `<td><span class="badge-zero">0.00 MT</span></td>`;
      } else {
        return `<td><span class="badge-no-data">No Data</span></td>`;
      }
    }).join('');

    return `
      <tr>
        <td style="font-weight: 600;">${r.date}</td>
        ${unitCells}
        <td style="font-weight: 700; color: #0284c7;">${formatMT(r.totalCrushing)} MT</td>
      </tr>
    `;
  }).join('');
}

// Render Week-wise Report Table (Dynamic N Units)
function renderWeekwiseReport(data) {
  const thead = document.getElementById('weekwise-thead');
  const tbody = document.getElementById('weekwise-tbody');
  if (!tbody) return;

  const units = (data.units && data.units.length > 0)
    ? data.units
    : (crushState.meta.units || []);

  if (thead) {
    thead.innerHTML = `
      <tr>
        <th>Calendar Week</th>
        <th>Date Range</th>
        <th>Operating Days</th>
        ${units.map(u => `<th>${escapeHtml(u.unit_name || ('Unit ' + u.unit_number))} (MT)</th>`).join('')}
        <th>Weekly Total (MT)</th>
        <th>Daily Avg (MT/Day)</th>
      </tr>
    `;
  }

  if (!data.rows || data.rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${5 + units.length}" class="text-center text-muted" style="padding: 2rem;">No weekly records found.</td></tr>`;
    return;
  }

  tbody.innerHTML = data.rows.map(r => {
    const unitCells = units.map(u => {
      const val = r.units ? r.units[u.unit_number] : null;
      return val !== null && val !== undefined
        ? `<td>${formatMT(val)} MT</td>`
        : `<td><span class="badge-no-data">No Data</span></td>`;
    }).join('');

    return `
      <tr>
        <td style="font-weight: 700;">${r.weekKey}</td>
        <td>${r.dateRange || `${r.startDate} to ${r.endDate}`}</td>
        <td>${r.operatingDays} days ${r.isIncomplete ? '<span class="text-xs text-muted">(Incomplete)</span>' : ''}</td>
        ${unitCells}
        <td style="font-weight: 700; color: #0284c7;">${formatMT(r.totalCrushing)} MT</td>
        <td style="font-weight: 600;">${formatMT(r.dailyAverage)} MT</td>
      </tr>
    `;
  }).join('');
}

// Render Month-wise Report Table (Dynamic N Units)
function renderMonthwiseReport(data) {
  const thead = document.getElementById('monthwise-thead');
  const tbody = document.getElementById('monthwise-tbody');
  if (!tbody) return;

  const units = (data.units && data.units.length > 0)
    ? data.units
    : (crushState.meta.units || []);

  if (thead) {
    thead.innerHTML = `
      <tr>
        <th>Month</th>
        <th>Operating Days</th>
        ${units.map(u => `<th>${escapeHtml(u.unit_name || ('Unit ' + u.unit_number))} (MT)</th>`).join('')}
        <th>Monthly Total (MT)</th>
        <th>Daily Avg (MT/Day)</th>
      </tr>
    `;
  }

  if (!data.rows || data.rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${4 + units.length}" class="text-center text-muted" style="padding: 2rem;">No monthly records found.</td></tr>`;
    return;
  }

  tbody.innerHTML = data.rows.map(r => {
    const unitCells = units.map(u => {
      const val = r.units ? r.units[u.unit_number] : null;
      return val !== null && val !== undefined
        ? `<td>${formatMT(val)} MT</td>`
        : `<td><span class="badge-no-data">No Data</span></td>`;
    }).join('');

    return `
      <tr>
        <td style="font-weight: 700;">${r.monthName}</td>
        <td>${r.operatingDays} days</td>
        ${unitCells}
        <td style="font-weight: 700; color: #0284c7;">${formatMT(r.totalCrushing)} MT</td>
        <td style="font-weight: 600;">${formatMT(r.dailyAverage)} MT</td>
      </tr>
    `;
  }).join('');
}

// Render Season-wise Report Table (Dynamic N Units & Historical Availability)
function renderSeasonwiseReport(data) {
  const thead = document.getElementById('seasonwise-thead');
  const tbody = document.getElementById('seasonwise-tbody');
  if (!tbody) return;

  const units = (data.units && data.units.length > 0)
    ? data.units
    : (crushState.meta.units || []);

  if (thead) {
    thead.innerHTML = `
      <tr>
        <th>Season Name</th>
        <th>Timeline</th>
        <th>Status</th>
        <th>Operating Days</th>
        ${units.map(u => `<th>${escapeHtml(u.unit_name || ('Unit ' + u.unit_number))} (MT)</th>`).join('')}
        <th>Total Crushing (MT)</th>
        <th>Daily Avg (MT)</th>
        <th>Peak Day (MT)</th>
      </tr>
    `;
  }

  if (!data.rows || data.rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${7 + units.length}" class="text-center text-muted" style="padding: 2rem;">No season records found.</td></tr>`;
    return;
  }

  tbody.innerHTML = data.rows.map(r => {
    if (!r.hasData) {
      return `
        <tr>
          <td style="font-weight: 700;">${escapeHtml(r.seasonName)}</td>
          <td>${r.startDate} to ${r.endDate}</td>
          <td><span class="badge ${r.status === 'active' ? 'badge-live' : 'badge-role-admin'}">${r.status.toUpperCase()}</span></td>
          <td colspan="${4 + units.length}" class="text-center text-muted" style="font-style: italic;">
            Historical Data Not Available
          </td>
        </tr>
      `;
    }

    const unitCells = units.map(u => {
      const val = r.units ? r.units[u.unit_number] : null;
      return val !== null && val !== undefined
        ? `<td>${formatMT(val)} MT</td>`
        : `<td><span class="badge-no-data">No Data</span></td>`;
    }).join('');

    return `
      <tr>
        <td style="font-weight: 700;">${escapeHtml(r.seasonName)}</td>
        <td>${r.startDate} to ${r.endDate}</td>
        <td><span class="badge ${r.status === 'active' ? 'badge-live' : 'badge-role-admin'}">${r.status.toUpperCase()}</span></td>
        <td>${r.operatingDays} days</td>
        ${unitCells}
        <td style="font-weight: 700; color: #0284c7;">${formatMT(r.totalCrushing)} MT</td>
        <td>${formatMT(r.dailyAverage)} MT</td>
        <td>${formatMT(r.highestDay)} MT</td>
      </tr>
    `;
  }).join('');
}

// Render Unit-wise Report Table
function renderUnitwiseReport(data) {
  const tbody = document.getElementById('unitwise-tbody');
  if (!tbody) return;
  if (!data.rows || data.rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted" style="padding: 2rem;">No factory unit records found.</td></tr>';
    return;
  }
  tbody.innerHTML = data.rows.map(r => `
    <tr>
      <td style="font-weight: 700;">Unit ${r.unitNumber}</td>
      <td>${escapeHtml(r.unitName)}</td>
      <td><strong>${(r.capacityTcd || 3500).toLocaleString()}</strong> TCD</td>
      <td><span class="badge ${r.status === 'active' ? 'badge-live' : ''}">${r.status.toUpperCase()}</span></td>
      <td>${r.operatingDays} days</td>
      <td style="font-weight: 700; color: #0284c7;">${formatMT(r.totalCrushing)} MT</td>
      <td>${formatMT(r.dailyAverage)} MT</td>
      <td style="font-weight: 700; color: #059669;">${r.contributionPercentage}%</td>
      <td>${formatMT(r.highestDay)} MT</td>
    </tr>
  `).join('');
}

// Render Batches Report Table
function renderBatchesReport(data) {
  const tbody = document.getElementById('batches-tbody');
  if (!tbody) return;
  if (!data.batches || data.batches.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted" style="padding: 2rem;">No import history found.</td></tr>';
    return;
  }
  tbody.innerHTML = data.batches.map(b => `
    <tr>
      <td><code>${b.id.slice(0, 8)}</code></td>
      <td style="font-weight: 600;">${escapeHtml(b.file_name)}</td>
      <td>${b.total_rows}</td>
      <td style="color: #059669; font-weight: 700;">${b.successful_rows}</td>
      <td style="color: #d97706;">${b.duplicate_rows}</td>
      <td style="color: #dc2626;">${b.failed_rows}</td>
      <td>${new Date(b.imported_at).toLocaleString()}</td>
      <td>${escapeHtml(b.imported_by || 'admin')}</td>
      <td>
        ${b.failed_rows > 0
          ? `<a href="/api/crushing/import/batches/${b.id}/errors/export" class="btn btn-secondary btn-sm" style="padding: 2px 8px; font-size: 11px;">Failed Records (.xlsx)</a>`
          : '<span class="text-muted text-xs">No Errors</span>'}
      </td>
    </tr>
  `).join('');
}

// 11.5 Filter & Slicer Event Handlers
document.querySelectorAll('.slicer-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.slicer-chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');

    const range = chip.dataset.range;
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const startInput = document.getElementById('crush-filter-start');
    const endInput = document.getElementById('crush-filter-end');

    if (range === '7d') {
      const past = new Date(now.getTime() - 7 * 86400000);
      startInput.value = past.toISOString().slice(0, 10);
      endInput.value = todayStr;
    } else if (range === '15d') {
      const past = new Date(now.getTime() - 15 * 86400000);
      startInput.value = past.toISOString().slice(0, 10);
      endInput.value = todayStr;
    } else if (range === '30d') {
      const past = new Date(now.getTime() - 30 * 86400000);
      startInput.value = past.toISOString().slice(0, 10);
      endInput.value = todayStr;
    } else if (range === 'season') {
      const activeSeason = (crushState.meta.seasons || []).find(s => s.status === 'active') || (crushState.meta.seasons || [])[0];
      startInput.value = activeSeason ? activeSeason.start_date : '2026-10-01';
      endInput.value = todayStr;
    } else if (range === 'all') {
      startInput.value = '';
      endInput.value = '';
    }

    crushState.filters.startDate = startInput.value;
    crushState.filters.endDate = endInput.value;
    loadCrushingData();
  });
});

document.getElementById('btn-apply-crush-filters')?.addEventListener('click', () => {
  crushState.filters.seasonId = document.getElementById('crush-filter-season').value;
  crushState.filters.unitNumber = document.getElementById('crush-filter-unit').value;
  crushState.filters.startDate = document.getElementById('crush-filter-start').value;
  crushState.filters.endDate = document.getElementById('crush-filter-end').value;
  loadCrushingData();
});

document.getElementById('btn-refresh-crush-data')?.addEventListener('click', () => {
  loadCrushingData();
  showToast('Crushing dashboard refreshed', 'info');
});

document.getElementById('btn-reset-crush-filters')?.addEventListener('click', () => {
  crushState.filters = {
    seasonId: 'ALL',
    unitNumber: 'ALL',
    startDate: '',
    endDate: ''
  };
  document.getElementById('crush-filter-season').value = 'ALL';
  document.getElementById('crush-filter-unit').value = 'ALL';
  document.getElementById('crush-filter-start').value = '';
  document.getElementById('crush-filter-end').value = '';
  document.querySelectorAll('.slicer-chip').forEach(c => c.classList.remove('active'));
  document.querySelector('.slicer-chip[data-range="all"]')?.classList.add('active');
  loadCrushingData();
});

// Export Excel & Print Handlers
document.getElementById('btn-export-crush-excel')?.addEventListener('click', () => {
  const queryParams = new URLSearchParams();
  if (crushState.filters.startDate) queryParams.set('startDate', crushState.filters.startDate);
  if (crushState.filters.endDate) queryParams.set('endDate', crushState.filters.endDate);
  if (crushState.filters.seasonId && crushState.filters.seasonId !== 'ALL') queryParams.set('seasonId', crushState.filters.seasonId);
  if (crushState.filters.unitNumber && crushState.filters.unitNumber !== 'ALL') queryParams.set('unitNumber', crushState.filters.unitNumber);
  window.location.href = `/api/crushing/export/excel?${queryParams.toString()}`;
});

document.getElementById('btn-print-crush-report')?.addEventListener('click', () => {
  window.print();
});

// 11.6 Excel File Import & Live Preview Engine (Admin Only)
const dropzone = document.getElementById('excel-dropzone');
const excelFileInput = document.getElementById('excel-file-input');

document.getElementById('btn-open-excel-import')?.addEventListener('click', () => {
  resetImportModal();
  openModal('modal-crush-import');
});

document.getElementById('btn-batches-new-upload')?.addEventListener('click', () => {
  resetImportModal();
  openModal('modal-crush-import');
});

document.getElementById('btn-choose-excel')?.addEventListener('click', () => {
  excelFileInput?.click();
});

if (dropzone) {
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
  });
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleExcelFileSelect(e.dataTransfer.files[0]);
    }
  });
}

excelFileInput?.addEventListener('change', (e) => {
  if (e.target.files && e.target.files[0]) {
    handleExcelFileSelect(e.target.files[0]);
  }
});

function resetImportModal() {
  document.getElementById('import-step-upload').classList.remove('hidden');
  document.getElementById('import-step-preview').classList.add('hidden');
  document.getElementById('import-step-success').classList.add('hidden');
  document.getElementById('import-upload-spinner').classList.add('hidden');
  document.getElementById('btn-cancel-preview').classList.add('hidden');
  document.getElementById('btn-commit-import').classList.add('hidden');
  if (excelFileInput) excelFileInput.value = '';
  crushState.previewData = null;
}

async function handleExcelFileSelect(file) {
  const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if (ext !== '.xlsx' && ext !== '.xls') {
    showToast('Invalid file format. Please upload an Excel (.xlsx, .xls) file.', 'error');
    return;
  }

  const spinner = document.getElementById('import-upload-spinner');
  spinner.classList.remove('hidden');

  const formData = new FormData();
  formData.append('file', file);

  try {
    const res = await fetch('/api/crushing/import/preview', {
      method: 'POST',
      headers: {
        'X-CSRF-Token': state.csrfToken
      },
      body: formData
    });

    const data = await res.json();
    spinner.classList.add('hidden');

    if (!res.ok) {
      throw new Error(data.error || 'Failed to parse Excel file');
    }

    crushState.previewData = data;
    renderImportPreview(data);
  } catch (err) {
    spinner.classList.add('hidden');
    showToast(err.message, 'error');
  }
}

function renderImportPreview(data) {
  document.getElementById('import-step-upload').classList.add('hidden');
  document.getElementById('import-step-preview').classList.remove('hidden');
  document.getElementById('btn-cancel-preview').classList.remove('hidden');
  document.getElementById('btn-commit-import').classList.remove('hidden');

  document.getElementById('preview-stat-total').textContent = data.totalRows;
  document.getElementById('preview-stat-valid').textContent = data.validCount;
  document.getElementById('preview-stat-dup').textContent = data.duplicateCount;
  document.getElementById('preview-stat-failed').textContent = data.failedCount;

  document.getElementById('btn-commit-import-text').textContent = `Import ${data.validCount} Valid Records`;

  const tbody = document.getElementById('preview-records-tbody');
  if (!tbody) return;

  tbody.innerHTML = data.preview.map(r => {
    let rowClass = 'row-valid';
    let statusBadge = '<span class="badge badge-live">Valid</span>';

    if (r.status === 'duplicate') {
      rowClass = 'row-duplicate';
      statusBadge = '<span class="badge" style="background:#fef3c7; color:#b45309;">Duplicate</span>';
    } else if (r.status === 'error') {
      rowClass = 'row-error';
      statusBadge = '<span class="badge" style="background:#fee2e2; color:#b91c1c;">Error</span>';
    }

    return `
      <tr class="${rowClass}">
        <td>${r.rowNumber}</td>
        <td>${r.date || '<span class="text-muted">-</span>'}</td>
        <td>${r.unitNumber !== null ? `Unit ${r.unitNumber}` : '-'}</td>
        <td style="font-weight:600;">${r.totalCrushing !== null ? formatMT(r.totalCrushing) : '-'}</td>
        <td>${statusBadge}</td>
        <td style="font-size: 11px;">${escapeHtml(r.errorMessage || 'Ready for import')}</td>
      </tr>
    `;
  }).join('');
}

document.getElementById('btn-cancel-preview')?.addEventListener('click', () => {
  resetImportModal();
});

// Commit Final Import
document.getElementById('btn-commit-import')?.addEventListener('click', async () => {
  if (!crushState.previewData) return;

  const strategy = document.querySelector('input[name="dup-strategy"]:checked')?.value || 'skip';
  const btn = document.getElementById('btn-commit-import');
  const spinner = document.getElementById('import-commit-spinner');

  btn.disabled = true;
  spinner.classList.remove('hidden');

  try {
    const res = await api('/api/crushing/import/commit', {
      method: 'POST',
      body: {
        allRows: crushState.previewData.allRows,
        filename: crushState.previewData.filename,
        duplicateStrategy: strategy
      }
    });

    spinner.classList.add('hidden');
    btn.disabled = false;

    // Show success view
    document.getElementById('import-step-preview').classList.add('hidden');
    document.getElementById('btn-cancel-preview').classList.add('hidden');
    btn.classList.add('hidden');
    document.getElementById('import-step-success').classList.remove('hidden');

    const summaryEl = document.getElementById('import-success-summary');
    summaryEl.textContent = `Batch processed: ${res.batch.successful_rows} records successfully written, ${res.batch.duplicate_rows} duplicates handled, ${res.batch.failed_rows} errors logged.`;

    if (res.batch.failed_rows > 0) {
      const errBox = document.getElementById('import-failed-actions');
      errBox.classList.remove('hidden');
      document.getElementById('btn-download-import-errors').onclick = () => {
        window.location.href = `/api/crushing/import/batches/${res.batch.id}/errors/export`;
      };
    }

    showToast('Excel crushing data imported successfully!', 'success');
    loadCrushingData();
  } catch (err) {
    spinner.classList.add('hidden');
    btn.disabled = false;
    showToast('Import commit failed: ' + err.message, 'error');
  }
});



// ==========================================================================
// 11.9 FACTORY UNITS MANAGEMENT (N UNITS)
// ==========================================================================
async function loadCrushingUnitsTable() {
  const tbody = document.getElementById('crush-units-tbody');
  if (!tbody) return;

  try {
    const res = await api('/api/crushing/units');
    const units = res.units || [];
    if (units.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted" style="padding: 2rem;">No factory units configured. Click "+ Add Factory Unit" to create one.</td></tr>';
      return;
    }

    tbody.innerHTML = units.map(u => `
      <tr>
        <td style="font-weight: 700; font-size: 1.1rem; color: #0284c7;">Unit ${u.unit_number}</td>
        <td style="font-weight: 600;">${escapeHtml(u.unit_name || ('Unit ' + u.unit_number))}</td>
        <td><span class="badge ${u.status === 'active' ? 'badge-live' : 'badge-role-admin'}">${(u.status || 'active').toUpperCase()}</span></td>
        <td>
          <div style="display:flex; gap: 8px;">
            <button type="button" class="btn btn-secondary btn-sm btn-edit-unit" data-unit='${escapeHtml(JSON.stringify(u))}'>Edit</button>
            <button type="button" class="btn btn-secondary btn-sm btn-delete-unit" data-id="${u.id}" data-num="${u.unit_number}" style="color:#dc2626;">Delete</button>
          </div>
        </td>
      </tr>
    `).join('');

    // Attach edit handlers
    tbody.querySelectorAll('.btn-edit-unit').forEach(btn => {
      btn.addEventListener('click', () => {
        const unit = JSON.parse(btn.dataset.unit);
        openUnitModal('edit', unit);
      });
    });

    // Attach delete handlers
    tbody.querySelectorAll('.btn-delete-unit').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const num = btn.dataset.num;
        if (!confirm(`Are you sure you want to delete Unit ${num}?`)) return;
        try {
          await api(`/api/crushing/units/${id}`, { method: 'DELETE' });
          showToast(`Unit ${num} deleted successfully.`, 'success');
          loadCrushingUnitsTable();
          loadCrushingData();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="4" class="text-center text-danger" style="padding: 2rem;">Failed to load units: ${err.message}</td></tr>`;
  }
}

function openUnitModal(mode = 'add', unit = null) {
  const modal = document.getElementById('modal-crush-unit');
  const title = document.getElementById('modal-crush-unit-title');
  const idInput = document.getElementById('unit-form-id');
  const numInput = document.getElementById('unit-form-number');
  const nameInput = document.getElementById('unit-form-name');
  const statusSelect = document.getElementById('unit-form-status');

  if (!modal) return;
  if (mode === 'edit' && unit) {
    title.textContent = `Edit Unit ${unit.unit_number}`;
    idInput.value = unit.id;
    numInput.value = unit.unit_number;
    numInput.disabled = true;
    nameInput.value = unit.unit_name || '';
    statusSelect.value = unit.status || 'active';
  } else {
    title.textContent = 'Add Factory Unit';
    idInput.value = '';
    numInput.value = '';
    numInput.disabled = false;
    nameInput.value = '';
    statusSelect.value = 'active';
  }
  openModal('modal-crush-unit');
}

// Button to open Add Unit Modal
document.getElementById('btn-crush-add-unit')?.addEventListener('click', () => {
  openUnitModal('add');
});

// Unit Form Submit Handler
document.getElementById('form-crush-unit')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('unit-form-id').value;
  const unit_number = parseInt(document.getElementById('unit-form-number').value, 10);
  const unit_name = document.getElementById('unit-form-name').value.trim();
  const status = document.getElementById('unit-form-status').value;

  if (!unit_number || unit_number <= 0) {
    showToast('Please enter a valid positive unit number.', 'error');
    return;
  }
  if (!unit_name) {
    showToast('Please enter a unit name.', 'error');
    return;
  }

  try {
    if (id) {
      await api(`/api/crushing/units/${id}`, {
        method: 'PUT',
        body: { unit_name, status, unit_number }
      });
      showToast(`Unit ${unit_number} updated successfully!`, 'success');
    } else {
      await api('/api/crushing/units', {
        method: 'POST',
        body: { unit_number, unit_name, status }
      });
      showToast(`Unit ${unit_number} created successfully!`, 'success');
    }
    closeModal('modal-crush-unit');
    loadCrushingUnitsTable();
    loadCrushingData();
  } catch (err) {
    showToast(err.message, 'error');
  }
});
