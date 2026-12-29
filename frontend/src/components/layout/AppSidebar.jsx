import React, { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutGrid,
  BookmarkCheck,
  Briefcase,
  Wrench,
  Car,
  QrCode,
  Users,
  FileText,
  ShieldCheck,
  Lock,
  Unlock,
  ExternalLink,
  X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useVault } from '../../context/VaultContext';
import { t } from '../../utils/i18n';

export function AppSidebar({ isOpen, onClose }) {
  const { user, isAdmin } = useAuth();
  const { isVaultUnlocked, remainingSeconds, lockVault } = useVault();
  const [lang, setLang] = useState(() => localStorage.getItem('rbpssk_lang') || 'en');

  useEffect(() => {
    const onLang = (e) => setLang(e.detail || 'en');
    window.addEventListener('rbpssk:lang', onLang);
    return () => window.removeEventListener('rbpssk:lang', onLang);
  }, []);
  const isSuperAdmin = user?.role === 'superadmin' || user?.username === '2668';
  const hasToolsAccess = isSuperAdmin || user?.canAccessTools === true;
  const hasFeedbackAccess = isSuperAdmin || user?.feedbackModuleAccess === true;
  const hasWorkplaceAccess = isSuperAdmin || user?.canAccessWorkplace !== false;
  const vehicleRoles = isSuperAdmin
    ? ['user', 'gma', 'vi']
    : (Array.isArray(user?.vehicleRoles) ? user.vehicleRoles : (user?.role === 'admin' ? ['user', 'gma', 'vi'] : ['user']));
  const hasVehicleUser = vehicleRoles.includes('user');
  const hasVehicleGma = vehicleRoles.includes('gma');
  const hasVehicleVi = vehicleRoles.includes('vi');
  const gatepassRoles = isSuperAdmin
    ? ['security', 'department', 'reports']
    : (Array.isArray(user?.gatepassRoles) ? user.gatepassRoles : (user?.role === 'admin' ? ['security', 'department', 'reports'] : []));
  const hasGpSecurity = gatepassRoles.includes('security');
  const hasGpDepartment = gatepassRoles.includes('department');
  const hasGpReports = gatepassRoles.includes('reports');
  const helpdeskRoles = isSuperAdmin
    ? ['requester', 'technician', 'coordinator']
    : (Array.isArray(user?.helpdeskRoles) ? user.helpdeskRoles : (user?.role === 'admin' ? ['requester', 'technician', 'coordinator'] : ['requester']));
  const hasHelpdeskRequester = helpdeskRoles.includes('requester');
  const hasHelpdeskTechnician = helpdeskRoles.includes('technician');
  const hasHelpdeskCoordinator = helpdeskRoles.includes('coordinator');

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
            <div className="px-3 mb-2 text-[0.6875rem] font-bold text-surface-400 uppercase tracking-wider">
              {t(lang, 'workspace')}
            </div>
            <nav className="space-y-1">
              <NavLink to="/dashboard" onClick={onClose} className={navItemClass}>
                <div className="flex items-center gap-3">
                  <LayoutGrid className="w-4 h-4 text-surface-500 group-hover:text-brand-600 transition-colors" />
                  <span>{t(lang, 'myPortals')}</span>
                </div>
              </NavLink>

              <NavLink to="/personal-links" onClick={onClose} className={navItemClass}>
                <div className="flex items-center gap-3">
                  <BookmarkCheck className="w-4 h-4 text-surface-500 group-hover:text-brand-600 transition-colors" />
                  <span>{t(lang, 'personalLinks')}</span>
                </div>
              </NavLink>

              {hasWorkplaceAccess && (
                <NavLink to="/workplace" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <Briefcase className="w-4 h-4 text-surface-500 group-hover:text-brand-600 transition-colors" />
                    <span>{t(lang, 'workplaceHub')}</span>
                  </div>
                </NavLink>
              )}

              {hasVehicleUser && (
                <NavLink to="/vehicles/book" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <Car className="w-4 h-4 text-surface-500 group-hover:text-emerald-600 transition-colors" />
                    <span>{lang === 'mr' ? 'वाहन बुकिंग' : 'Book Vehicle'}</span>
                  </div>
                </NavLink>
              )}

              {hasVehicleGma && (
                <NavLink to="/vehicles/gma" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="w-4 h-4 text-surface-500 group-hover:text-indigo-600 transition-colors" />
                    <span>{lang === 'mr' ? 'GMA वाहन मंजुरी' : 'GMA Vehicle Approval'}</span>
                  </div>
                </NavLink>
              )}

              {hasVehicleVi && (
                <NavLink to="/vehicles/vi" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <Wrench className="w-4 h-4 text-surface-500 group-hover:text-emerald-600 transition-colors" />
                    <span>{lang === 'mr' ? 'VI वाहन व्यवस्थापन' : 'VI Vehicle Dispatch'}</span>
                  </div>
                </NavLink>
              )}

              {hasGpSecurity && (
                <NavLink to="/gatepass/security" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="w-4 h-4 text-surface-500 group-hover:text-sky-600 transition-colors" />
                    <span>{lang === 'mr' ? 'सुरक्षा गेटपास' : 'Security Gatepass'}</span>
                  </div>
                </NavLink>
              )}

              {hasGpDepartment && (
                <NavLink to="/gatepass/department" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <Users className="w-4 h-4 text-surface-500 group-hover:text-indigo-600 transition-colors" />
                    <span>{lang === 'mr' ? 'विभाग अभ्यागत' : 'Dept Visitors'}</span>
                  </div>
                </NavLink>
              )}

              {hasGpReports && (
                <NavLink to="/gatepass/reports" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <FileText className="w-4 h-4 text-surface-500 group-hover:text-rose-600 transition-colors" />
                    <span>{lang === 'mr' ? 'गेटपास अहवाल' : 'Gatepass Reports'}</span>
                  </div>
                </NavLink>
              )}

              {hasHelpdeskRequester && (
                <NavLink to="/helpdesk/my" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <FileText className="w-4 h-4 text-surface-500 group-hover:text-indigo-600 transition-colors" />
                    <span>{lang === 'mr' ? 'IT मदत केंद्र' : 'Raise IT Issue'}</span>
                  </div>
                </NavLink>
              )}

              {hasHelpdeskTechnician && (
                <NavLink to="/helpdesk/assigned" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <Wrench className="w-4 h-4 text-surface-500 group-hover:text-sky-600 transition-colors" />
                    <span>{lang === 'mr' ? 'नेमलेली IT कामे' : 'Assigned IT Tasks'}</span>
                  </div>
                </NavLink>
              )}

              {hasHelpdeskCoordinator && (
                <NavLink to="/helpdesk/admin" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="w-4 h-4 text-surface-500 group-hover:text-emerald-600 transition-colors" />
                    <span>{lang === 'mr' ? 'IT तिकीट समन्वय' : 'IT Helpdesk Admin'}</span>
                  </div>
                </NavLink>
              )}

              {hasToolsAccess && (
                <NavLink to="/tools" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <Wrench className="w-4 h-4 text-surface-500 group-hover:text-amber-600 transition-colors" />
                    <span>{t(lang, 'tools')}</span>
                  </div>
                </NavLink>
              )}

              {hasFeedbackAccess && (
                <NavLink to="/feedback" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <QrCode className="w-4 h-4 text-surface-500 group-hover:text-orange-600 transition-colors" />
                    <span>{lang === 'mr' ? 'QR अभिप्राय' : 'Feedback & QR'}</span>
                  </div>
                </NavLink>
              )}
            </nav>
          </div>

          {/* Admin Navigation: STRICTLY RENDERED ONLY FOR SUPERADMIN */}
          {isSuperAdmin && (
            <div>
              <div className="px-3 mb-2 flex items-center justify-between">
                <span className="text-[0.6875rem] font-bold text-surface-400 uppercase tracking-wider">Administration</span>
                <span className="text-[0.5625rem] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">SUPERADMIN</span>
              </div>
              <nav className="space-y-1">
                <NavLink to="/admin" onClick={onClose} className={navItemClass}>
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="w-4 h-4 text-brand-600" />
                    <span>{t(lang, 'adminCenter')}</span>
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
