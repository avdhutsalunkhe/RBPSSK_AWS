import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function RequireAttendanceAccess() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center p-4">
        <div className="w-10 h-10 rounded-full border-4 border-brand-100 border-t-brand-600 animate-spin mb-3"></div>
        <p className="text-surface-500 text-xs font-semibold uppercase tracking-wider">Verifying Attendance Module Access</p>
      </div>
    );
  }

  const isSuperAdmin = user?.role === 'superadmin';
  const hasAccess = isSuperAdmin || (user?.canAccessAttendance !== false && (user?.role === 'admin' || user?.canAccessAttendance === true));

  if (!user || !hasAccess) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}
