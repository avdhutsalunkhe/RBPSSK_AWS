/**
 * Unified API Client with CSRF token management, safe session credentials, and 401 interception
 */

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

let cachedCsrfToken = null;

export function setCsrfToken(token) {
  cachedCsrfToken = token;
}

export function getCsrfToken() {
  return cachedCsrfToken;
}

export async function apiRequest(endpoint, options = {}) {
  const {
    method = 'GET',
    headers = {},
    body = null,
    isFormData = false
  } = options;

  const reqHeaders = { ...headers };

  // Set CSRF token on mutating requests
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) {
    if (cachedCsrfToken) {
      reqHeaders['X-CSRF-Token'] = cachedCsrfToken;
    }
  } else {
    // Prevent stale cached GET responses in browser & proxies
    reqHeaders['Cache-Control'] = 'no-cache';
    reqHeaders['Pragma'] = 'no-cache';
  }

  // Set Content-Type unless FormData
  if (!isFormData && body && typeof body === 'object' && !(body instanceof FormData)) {
    reqHeaders['Content-Type'] = 'application/json';
  }

  const fetchOptions = {
    method,
    headers: reqHeaders,
    credentials: 'include', // Ensure session cookie is sent and received
  };

  if (body) {
    if (isFormData || body instanceof FormData) {
      fetchOptions.body = body;
    } else if (typeof body === 'object') {
      fetchOptions.body = JSON.stringify(body);
    } else {
      fetchOptions.body = body;
    }
  }

  const targetUrl = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;
  const response = await fetch(targetUrl, fetchOptions);

  // Check for 401 Session Invalidation
  if (response.status === 401 && endpoint !== '/api/auth/login' && endpoint !== '/api/auth/me') {
    cachedCsrfToken = null;
    window.dispatchEvent(new CustomEvent('auth:session-expired'));
    const err = new Error('Session expired. Please sign in again.');
    err.status = 401;
    throw err;
  }

  const contentType = response.headers.get('content-type') || '';
  let data = null;
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  // Auto-refresh CSRF token if backend sent it in JSON body
  if (data && typeof data === 'object' && data.csrfToken) {
    cachedCsrfToken = data.csrfToken;
  }

  if (!response.ok) {
    const errorMsg = (data && data.error) ? data.error : `Request failed with status ${response.status}`;
    const err = new Error(errorMsg);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  get: (url, options = {}) => apiRequest(url, { ...options, method: 'GET' }),
  post: (url, body, options = {}) => apiRequest(url, { ...options, method: 'POST', body }),
  put: (url, body, options = {}) => apiRequest(url, { ...options, method: 'PUT', body }),
  patch: (url, body, options = {}) => apiRequest(url, { ...options, method: 'PATCH', body }),
  delete: (url, options = {}) => apiRequest(url, { ...options, method: 'DELETE' }),
  upload: (url, formData, options = {}) => apiRequest(url, { ...options, method: 'POST', body: formData, isFormData: true })
};

/**
 * Validates external or internal URLs to prevent open redirect vulnerabilities
 */
export function isSafeUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || trimmed.includes('\\')) {
    return false;
  }

  if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (e) {
    return false;
  }
}
