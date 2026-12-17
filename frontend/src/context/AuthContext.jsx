import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, setCsrfToken } from '../services/api';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mfaPending, setMfaPending] = useState(false);
  const [mfaUser, setMfaUser] = useState(null);
  const { showToast } = useToast();

  const checkAuth = useCallback(async () => {
    try {
      const data = await api.get('/api/auth/me');
      if (data && data.user) {
        if (data.user.mfaEnabled && !data.mfaVerified) {
          setMfaPending(true);
          setMfaUser(data.user);
          setUser(null);
        } else {
          setUser(data.user);
          setMfaPending(false);
          setMfaUser(null);
        }
        if (data.csrfToken) {
          setCsrfToken(data.csrfToken);
        }
      } else {
        setUser(null);
        setMfaPending(false);
      }
    } catch (err) {
      setUser(null);
      setMfaPending(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();

    // Listen for automatic 401 session expiration from api.js
    const handleSessionExpired = () => {
      setUser(null);
      setMfaPending(false);
      showToast('Your session has expired. Please sign in again.', 'error');
    };

    window.addEventListener('auth:session-expired', handleSessionExpired);
    return () => {
      window.removeEventListener('auth:session-expired', handleSessionExpired);
    };
  }, [checkAuth, showToast]);

  const login = async (username, password, rememberMe = false) => {
    const data = await api.post('/api/auth/login', { username, password, rememberMe });
    if (data.mfaRequired) {
      setMfaPending(true);
      setMfaUser(data.user);
      return { mfaRequired: true, user: data.user };
    }

    setUser(data.user);
    setMfaPending(false);
    setMfaUser(null);
    if (data.csrfToken) {
      setCsrfToken(data.csrfToken);
    }
    showToast(`Welcome back, ${data.user.displayName || data.user.username}!`, 'success');
    return { success: true, user: data.user };
  };

  const verifyMfa = async (token, isRecoveryCode = false) => {
    const data = await api.post('/api/auth/mfa/verify', { token, isRecoveryCode });
    setUser(data.user);
    setMfaPending(false);
    setMfaUser(null);
    if (data.csrfToken) {
      setCsrfToken(data.csrfToken);
    }
    showToast('Two-factor authentication verified.', 'success');
    return data;
  };

  const logout = async (silent = false) => {
    try {
      await api.post('/api/auth/logout');
    } catch (e) {
      // Ignore logout errors
    } finally {
      setUser(null);
      setMfaPending(false);
      setMfaUser(null);
      setCsrfToken(null);
      sessionStorage.clear();
      if (!silent) {
        showToast('Signed out successfully.', 'info');
      }
    }
  };

  const cancelMfa = () => {
    setMfaPending(false);
    setMfaUser(null);
  };

  const updateUser = (updatedFields) => {
    setUser((prev) => (prev ? { ...prev, ...updatedFields } : null));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        mfaPending,
        mfaUser,
        isAuthenticated: !!user,
        isAdmin: user?.role === 'admin',
        isSuperAdmin: user?.role === 'superadmin',
        isHOD: user?.role === 'admin',
        isEmployee: user?.role === 'user',
        canMonitorAttendance: user?.role === 'superadmin' || user?.role === 'admin',
        login,
        verifyMfa,
        cancelMfa,
        logout,
        checkAuth,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
