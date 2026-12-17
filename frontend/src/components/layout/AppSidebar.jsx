import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutGrid,
  BookmarkCheck,
  CalendarCheck,
  TrendingUp,
  Factory,
  Wrench,
  ShieldCheck,
  Lock,
  Unlock,
  ExternalLink,
  X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useVault } from '../../context/VaultContext';

export function AppSidebar({ isOpen, onClose }) {
  const { user, isAdmin } = useAuth();
  const { isVaultUnlocked, remainingSeconds, lockVault } = useVault();
  const isSuperAdmin = user?.role === 'superadmin' || user?.username === '2668';
  const isHOD = user?.role === 'admin';
  const hasCrushingAccess = isSuperAdmin || user?.canAccessCrushing === true;
  const hasAttendanceAccess = isSuperAdmin || (user?.canAccessAttendance !== false && (isHOD || user?.canAccessAttendance === true));
  const hasToolsAccess = isSuperAdmin || user?.canAccessTools === true;
  const hasCentralPortalAccess = isSuperAdmin || (isHOD && user?.canAccessCentralPortal !== false) || user?.canAccessCentralPortal === true;

  const formatSeconds = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const navItemClass = ({ isActive }) =>
    `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group ${
      isActive
        ? 'bg-brand-50 text-brand-700 font-semibold shadow-soft-sm'
        : 'text-surface-600 hover:text-surface-900 hover:bg-surface-100'
    }`;

  return (
    <>
      {/* Mobile Drawer Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-surface-900/40 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Drawer */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-40 w-64 bg-white border-r border-surface-200/80 flex flex-col transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-5 border-b border-surface-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="RBPSSK Logo" className="w-8 h-8 object-contain" />
            <div>
              <h1 className="text-sm font-bold text-surface-900 tracking-tight leading-tight">RBPSSK PORTAL</h1>
              <span className="text-[10px] text-surface-400 font-medium">Enterprise Gateway</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-surface-400 hover:text-surface-700 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Items */}
        <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-6">
          <div>
            <div className="px-3 mb-2 text-[11px] font-bold text-surface-400 uppercase tracking-wider">
              Workspace
            </div>
            <nav className="space-y-1">
              <NavLink to="/dashboard" onClick={onClose} className={navItemClass}>
                <div className="flex items-center gap-3">
                  <LayoutGrid className="w-4 h-4 text-surface-500 group-hover:text-brand-600 transition-colors" />
                  <span>My Portals</span>
                </div>
              </NavLink>

              <NavLink to="/personal-links" onClick={onClose} className={navItemClass}>
                <div className="flex items-center gap-3">
                  <BookmarkCheck className="w-4 h-4 text-surface-500 group-hover:text-brand-600 transition-colors" />
                  <span>Personal Links</span>
                </div>
              </NavLink>

              {/* Attendance module commented out
              {hasAttendanceAccess && (
                <NavLink to="/attendance" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <CalendarCheck className="w-4 h-4 text-surface-500 group-hover:text-brand-600 transition-colors" />
                    <span>{isSuperAdmin ? 'Attendance Control' : (isHOD ? 'Attendance Monitor' : 'My Attendance')}</span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                    {isSuperAdmin ? 'All Users' : (isHOD ? 'Department' : 'Private')}
                  </span>
                </NavLink>
              )}
              */}

              {hasCrushingAccess && (
                <NavLink to="/crushing" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <TrendingUp className="w-4 h-4 text-surface-500 group-hover:text-brand-600 transition-colors" />
                    <span>Sugarcane Crushing</span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                    Analytics
                  </span>
                </NavLink>
              )}

              {hasCentralPortalAccess && (
                <NavLink to="/central-portal" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <Factory className="w-4 h-4 text-surface-500 group-hover:text-emerald-600 transition-colors" />
                    <span>Central Portal</span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Divisions
                  </span>
                </NavLink>
              )}

              {hasToolsAccess && (
                <NavLink to="/tools" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <Wrench className="w-4 h-4 text-surface-500 group-hover:text-amber-600 transition-colors" />
                    <span>Tools</span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                    Utility
                  </span>
                </NavLink>
              )}
            </nav>
          </div>

          {/* Admin Navigation: STRICTLY RENDERED ONLY FOR SUPERADMIN */}
          {isSuperAdmin && (
            <div>
              <div className="px-3 mb-2 flex items-center justify-between">
                <span className="text-[11px] font-bold text-surface-400 uppercase tracking-wider">Administration</span>
                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-rose-100 text-rose-800">SUPERADMIN</span>
              </div>
              <nav className="space-y-1">
                <NavLink to="/admin" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="w-4 h-4 text-brand-600" />
                    <span>Admin Control Center</span>
                  </div>
                </NavLink>
              </nav>
            </div>
          )}
        </div>

        {/* Security Vault Indicator in Sidebar Footer */}
        <div className="p-3.5 border-t border-surface-100 bg-surface-50/50">
          <div
            className={`p-3 rounded-xl border flex items-center justify-between transition-colors ${
              isVaultUnlocked
                ? 'bg-amber-50/80 border-amber-200 text-amber-900'
                : 'bg-white border-surface-200 text-surface-600'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {isVaultUnlocked ? (
                <Unlock className="w-4 h-4 text-amber-600 animate-pulse" />
              ) : (
                <Lock className="w-4 h-4 text-surface-400" />
              )}
              <div>
                <p className="text-xs font-bold leading-none">
                  {isVaultUnlocked ? 'Vault Active' : 'Vault Locked'}
                </p>
                <p className="text-[10px] text-surface-400 mt-0.5">
                  {isVaultUnlocked ? `Auto-lock in ${formatSeconds(remainingSeconds)}` : 'AES-256 Protected'}
                </p>
              </div>
            </div>
            {isVaultUnlocked && (
              <button
                type="button"
                onClick={lockVault}
                className="text-[10px] font-bold text-rose-700 bg-rose-100 hover:bg-rose-200 px-2 py-1 rounded-lg transition-colors"
                title="Lock vault immediately"
              >
                Lock
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
