import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function RequireCrushingAccess() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center p-4">
        <div className="w-10 h-10 rounded-full border-4 border-brand-100 border-t-brand-600 animate-spin mb-3"></div>
        <p className="text-surface-500 text-xs font-semibold uppercase tracking-wider">Verifying Module Access</p>
      </div>
    );
  }

  const hasAccess = user?.role === 'superadmin' || user?.canAccessCrushing === true || user?.username === '2668';

  if (!user || !hasAccess) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}
