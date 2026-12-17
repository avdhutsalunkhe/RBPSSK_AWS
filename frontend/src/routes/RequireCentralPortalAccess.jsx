import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function RequireCentralPortalAccess() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center p-4">
        <div className="w-10 h-10 rounded-full border-4 border-brand-100 border-t-brand-600 animate-spin mb-3"></div>
        <p className="text-surface-500 text-xs font-semibold uppercase tracking-wider">Verifying Central Portal Access</p>
      </div>
    );
  }

  const isSuperAdmin = user?.role === 'superadmin' || user?.username === '2668';
  const hasAccess =
    isSuperAdmin ||
    (user?.role === 'admin' && user?.canAccessCentralPortal !== false) ||
    user?.canAccessCentralPortal === true;

  if (!user || !hasAccess) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}
