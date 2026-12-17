import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function RequireAdmin() {
  const { user, isSuperAdmin, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center p-4">
        <div className="w-10 h-10 rounded-full border-4 border-brand-100 border-t-brand-600 animate-spin mb-3"></div>
        <p className="text-surface-500 text-xs font-semibold uppercase tracking-wider">Verifying SuperAdmin Privileges</p>
      </div>
    );
  }

  // Strict check: User must exist and have the 'superadmin' role to access Admin Control Center
  if (!user || !isSuperAdmin) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}
