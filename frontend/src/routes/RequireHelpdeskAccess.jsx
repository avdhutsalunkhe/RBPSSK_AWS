import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function RequireHelpdeskAccess({ role }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-brand-200 border-t-brand-600 rounded-full animate-spin" />
      </div>
    );
  }

  const isSuperAdmin = user?.role === 'superadmin' || user?.username === '2668';
  const roles = isSuperAdmin
    ? ['requester', 'technician', 'coordinator']
    : (Array.isArray(user?.helpdeskRoles) ? user.helpdeskRoles : (user?.role === 'admin' ? ['requester', 'technician', 'coordinator'] : ['requester']));

  const hasAccess = role ? roles.includes(role) : roles.length > 0;

  if (!hasAccess) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}
