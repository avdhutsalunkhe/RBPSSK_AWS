import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3,
  LayoutGrid,
  Users,
  ShieldCheck,
  Bookmark,
  FileText,
  Mail,
  LayoutTemplate
} from 'lucide-react';

export function AdminLayout() {
  const tabs = [
    { to: '/admin/overview', label: 'Overview', icon: BarChart3 },
    { to: '/admin/portals', label: 'Portals Management', icon: LayoutGrid },
    { to: '/admin/users', label: 'User Accounts', icon: Users },
    { to: '/admin/permissions', label: 'Access Matrix', icon: ShieldCheck },
    { to: '/admin/personal-links', label: 'User Links', icon: Bookmark },
    { to: '/admin/notifications', label: 'Email Notifications', icon: Mail },
    { to: '/admin/email-builder', label: 'Email Builder', icon: LayoutTemplate },
    { to: '/admin/audit', label: 'Security Audit', icon: FileText },
  ];

  const tabClass = ({ isActive }) =>
    `flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all duration-200 whitespace-nowrap ${
      isActive
        ? 'bg-brand-600 text-white shadow-soft'
        : 'text-surface-600 hover:text-surface-900 hover:bg-surface-100'
    }`;

  return (
    <div className="space-y-6">
      {/* Admin Title Area */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-card">
        <div className="flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-bold uppercase tracking-wider w-fit mb-2">
          Administrative Privileges
        </div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-surface-900 tracking-tight">
          Administrator Control Center
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-surface-500 max-w-2xl">
          Manage organization portals, employee accounts, access permissions matrix, and monitor security events.
        </p>

        {/* Sub-tabs bar */}
        <div className="mt-6 pt-5 border-t border-surface-100 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink key={tab.to} to={tab.to} className={tabClass}>
                <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
        </div>
      </div>

      {/* Active Sub-tab Content */}
      <div className="animate-in fade-in duration-150">
        <Outlet />
      </div>
    </div>
  );
}
