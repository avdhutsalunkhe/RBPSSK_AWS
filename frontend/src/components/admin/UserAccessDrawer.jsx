import React, { useState, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { X, Check, ShieldCheck, Search } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../common/Button';

const CORE_ACCESS = [
  { key: 'canAccessCentralPortal', label: 'Central Portal' },
  { key: 'canUploadProduction', label: 'Production Upload' },
  { key: 'canAccessCrushing', label: 'Sugarcane Crushing' },
  { key: 'canAccessTools', label: 'Factory Tools & Utilities' },
  { key: 'feedbackModuleAccess', label: 'QR Feedback & Reporting' },
  { key: 'canAccessAttendance', label: 'Attendance' }
];

const VEHICLE_ROLES = [
  { key: 'user', label: 'Book Vehicle' },
  { key: 'gma', label: 'GMA Approval' },
  { key: 'vi', label: 'VI Operations' }
];

const HELPDESK_ROLES = [
  { key: 'requester', label: 'Raise IT Issue' },
  { key: 'technician', label: 'Assigned IT Tasks' },
  { key: 'coordinator', label: 'IT Helpdesk Admin' }
];

export function UserAccessDrawer({ user, onClose, onSaved }) {
  const { user: currentUser, checkAuth } = useAuth();
  const { showToast } = useToast();
  const drawerRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [portals, setPortals] = useState([]);
  const [portalSearch, setPortalSearch] = useState('');

  const [portalIds, setPortalIds] = useState([]);
  const [coreFlags, setCoreFlags] = useState({
    canAccessCentralPortal: false,
    canUploadProduction: false,
    canAccessCrushing: false,
    canAccessTools: false,
    feedbackModuleAccess: false,
    canAccessAttendance: false
  });
  const [vehicleRoles, setVehicleRoles] = useState([]);
  const [helpdeskRoles, setHelpdeskRoles] = useState([]);

  useEffect(() => {
    if (!drawerRef.current) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(drawerRef.current, { x: 40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.25, ease: 'power2.out' });
    }, drawerRef);
    return () => ctx.revert();
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    setLoading(true);
    Promise.all([
      api.get('/api/admin/portals'),
      api.get(`/api/admin/permissions/${user.id}`)
    ])
      .then(([pRes, perm]) => {
        if (!active) return;
        setPortals(pRes.portals || []);
        setPortalIds(Array.isArray(perm.portalIds) ? perm.portalIds : []);
        setCoreFlags({
          canAccessCentralPortal: Boolean(perm.canAccessCentralPortal),
          canUploadProduction: Boolean(perm.canUploadProduction),
          canAccessCrushing: Boolean(perm.canAccessCrushing),
          canAccessTools: Boolean(perm.canAccessTools),
          feedbackModuleAccess: Boolean(perm.feedbackModuleAccess),
          canAccessAttendance: Boolean(perm.canAccessAttendance)
        });
        setVehicleRoles(Array.isArray(perm.vehicleRoles) ? perm.vehicleRoles : ['user']);
        setHelpdeskRoles(Array.isArray(perm.helpdeskRoles) ? perm.helpdeskRoles : ['requester']);
      })
      .catch(() => {
        if (active) showToast('Failed to load user permissions', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [user?.id]);

  if (!user) return null;

  const isSuper = user.role === 'superadmin' || user.username === '2668';

  const toggleItem = (list, setList, val) => {
    setList(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const handleGrantAll = () => {
    setPortalIds(portals.map((p) => p.id));
    setCoreFlags({
      canAccessCentralPortal: true,
      canUploadProduction: true,
      canAccessCrushing: true,
      canAccessTools: true,
      feedbackModuleAccess: true,
      canAccessAttendance: true
    });
    setVehicleRoles(['user', 'gma', 'vi']);
    setHelpdeskRoles(['requester', 'technician', 'coordinator']);
  };

  const handleRevokeAll = () => {
    setPortalIds([]);
    setCoreFlags({
      canAccessCentralPortal: false,
      canUploadProduction: false,
      canAccessCrushing: false,
      canAccessTools: false,
      feedbackModuleAccess: false,
      canAccessAttendance: false
    });
    setVehicleRoles([]);
    setHelpdeskRoles([]);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.post(`/api/admin/permissions/${user.id}`, {
        portalIds,
        ...coreFlags,
        vehicleRoles,
        helpdeskRoles
      });
      showToast(`Permissions updated for ${user.displayName || user.username}`, 'success');
      if (user.id === currentUser?.id && checkAuth) await checkAuth();
      if (onSaved) onSaved();
      onClose();
    } catch (err) {
      showToast(err.message || 'Failed to save permissions', 'error');
    } finally {
      setSaving(false);
    }
  };

  const visiblePortals = portals.filter((p) => {
    if (!portalSearch.trim()) return true;
    const q = portalSearch.trim().toLowerCase();
    return String(p.name || '').toLowerCase().includes(q) || String(p.category || '').toLowerCase().includes(q);
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex justify-end">
      <div
        ref={drawerRef}
        className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-surface-200 flex flex-col"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-surface-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-surface-900 truncate">
                {user.displayName || user.username} (@{user.username})
              </h3>
              <p className="text-[11px] text-surface-500">
                {user.department || 'No Department'} · Role: <strong>{user.role}</strong>
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-surface-400 hover:text-surface-700 hover:bg-surface-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {loading ? (
            <div className="py-12 text-center text-surface-400">Loading permissions...</div>
          ) : (
            <>
              {isSuper && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                  <strong>Superadmin Account:</strong> Always has unrestricted access to all modules and portals.
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-surface-700 uppercase tracking-wider text-[11px]">Quick Actions</span>
                <div className="flex gap-2">
                  <button type="button" onClick={handleGrantAll} className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold hover:bg-emerald-100">
                    Grant All
                  </button>
                  <button type="button" onClick={handleRevokeAll} className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-semibold hover:bg-rose-100">
                    Revoke All
                  </button>
                </div>
              </div>

              {/* Core Modules */}
              <div className="space-y-2">
                <p className="font-bold text-surface-700 uppercase tracking-wider text-[11px]">Core Portal Access</p>
                <div className="grid grid-cols-2 gap-2">
                  {CORE_ACCESS.map((item) => {
                    const on = Boolean(coreFlags[item.key]);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setCoreFlags((p) => ({ ...p, [item.key]: !p[item.key] }))}
                        className={`px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                          on ? 'bg-brand-50/70 border-brand-300 text-surface-900 font-semibold' : 'bg-surface-50 border-surface-200 text-surface-600'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <span className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${on ? 'bg-brand-600 text-white' : 'border border-surface-300 bg-white'}`}>
                          {on && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Vehicle Modules */}
              <div className="space-y-2">
                <p className="font-bold text-surface-700 uppercase tracking-wider text-[11px]">Vehicle Dispatch</p>
                <div className="grid grid-cols-3 gap-2">
                  {VEHICLE_ROLES.map((item) => {
                    const on = vehicleRoles.includes(item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => toggleItem(vehicleRoles, setVehicleRoles, item.key)}
                        className={`px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-1.5 transition-colors ${
                          on ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold' : 'bg-surface-50 border-surface-200 text-surface-600'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <span className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${on ? 'bg-emerald-600 text-white' : 'border border-surface-300 bg-white'}`}>
                          {on && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* IT Helpdesk Modules */}
              <div className="space-y-2">
                <p className="font-bold text-surface-700 uppercase tracking-wider text-[11px]">IT Helpdesk</p>
                <div className="grid grid-cols-3 gap-2">
                  {HELPDESK_ROLES.map((item) => {
                    const on = helpdeskRoles.includes(item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => toggleItem(helpdeskRoles, setHelpdeskRoles, item.key)}
                        className={`px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-1.5 transition-colors ${
                          on ? 'bg-indigo-50 border-indigo-300 text-indigo-900 font-semibold' : 'bg-surface-50 border-surface-200 text-surface-600'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <span className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${on ? 'bg-indigo-600 text-white' : 'border border-surface-300 bg-white'}`}>
                          {on && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Enterprise Portals */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-surface-700 uppercase tracking-wider text-[11px]">
                    Enterprise Portals ({portalIds.length} / {portals.length})
                  </p>
                  <div className="relative w-44">
                    <Search className="w-3.5 h-3.5 text-surface-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={portalSearch}
                      onChange={(e) => setPortalSearch(e.target.value)}
                      placeholder="Filter portals..."
                      className="w-full pl-8 pr-2.5 py-1 rounded-lg border border-surface-200 text-[11px]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {visiblePortals.map((p) => {
                    const on = portalIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleItem(portalIds, setPortalIds, p.id)}
                        className={`px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                          on ? 'bg-rose-50/60 border-rose-300 text-surface-900 font-semibold' : 'bg-surface-50 border-surface-200 text-surface-600'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate">{p.name}</p>
                          <p className="text-[10px] text-surface-400 truncate">{p.category || 'General'}</p>
                        </div>
                        <span className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${on ? 'bg-brand-600 text-white' : 'border border-surface-300 bg-white'}`}>
                          {on && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-surface-200 bg-surface-50 flex items-center justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="button" size="sm" loading={saving} onClick={handleSave}>Save Access</Button>
        </div>
      </div>
    </div>
  );
}
