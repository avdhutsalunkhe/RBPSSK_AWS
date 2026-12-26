import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  Check,
  Save,
  User,
  Download,
  Upload,
  FileSpreadsheet,
  Search,
  ChevronDown,
  ChevronUp,
  Car,
  QrCode,
  Wrench,
  Briefcase,
  LayoutGrid,
  Info
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const WORKPLACE_SECTION_OPTIONS = [
  { key: 'tickets', label: 'IT Helpdesk' },
  { key: 'circulars', label: 'Circulars & Forms' },
  { key: 'directory', label: 'Employee Directory' },
  { key: 'holidays', label: 'Holidays & Shifts' },
  { key: 'meetings', label: 'Meeting Rooms' },
  { key: 'vehicles', label: 'Legacy Vehicle Tab' },
  { key: 'assets', label: 'IT Assets (IT/Admin)' },
  { key: 'access', label: 'Access Requests' },
  { key: 'suggestions', label: 'Suggestion Box' }
];

const GATEPASS_ROLE_OPTIONS = [
  {
    key: 'security',
    title: 'Module 1: Security Gate Desk',
    desc: 'Issue visitor passes with photo + QR and handle gate checkout & helmet return.'
  },
  {
    key: 'department',
    title: 'Module 2: Department Visitor Desk',
    desc: 'View visitors assigned to your department and mark VISITED / NOT_VISITED.'
  },
  {
    key: 'reports',
    title: 'Module 3: Gatepass Reports & Analytics',
    desc: 'View company-wide visitor logs, department breakdown, and export PDF reports.'
  }
];
const VEHICLE_ROLE_OPTIONS = [
  {
    key: 'user',
    title: 'Module 1: Book Vehicle (Employee)',
    desc: 'Can request vehicles and track allotted vehicle & driver.'
  },
  {
    key: 'gma',
    title: 'Module 2: GMA Approval Authority',
    desc: 'Can forward requests to VI, approve/reject trips, and export PDF reports.'
  },
  {
    key: 'vi',
    title: 'Module 3: VI Operations & Masters',
    desc: 'Can allot vehicles, start/end trips with meter proof, manage vehicles & drivers.'
  }
];

function ToggleSwitch({ checked, onChange, color = 'emerald' }) {
  const bg = checked
    ? color === 'orange'
      ? 'bg-orange-600'
      : color === 'indigo'
        ? 'bg-indigo-600'
        : color === 'amber'
          ? 'bg-amber-600'
          : 'bg-emerald-600'
    : 'bg-surface-300';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${bg}`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function AdminPermissionsPage() {
  const { user: currentUser, checkAuth } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState([]);
  const [portals, setPortals] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState('');

  const [userPermissions, setUserPermissions] = useState([]);
  const [canAccessTools, setCanAccessTools] = useState(false);
  const [feedbackModuleAccess, setFeedbackModuleAccess] = useState(false);
  const [canAccessWorkplace, setCanAccessWorkplace] = useState(true);
  const [workplaceSections, setWorkplaceSections] = useState([]);
  const [vehicleRoles, setVehicleRoles] = useState([]);
  const [gatepassRoles, setGatepassRoles] = useState([]);

  const [loadingMatrix, setLoadingMatrix] = useState(true);
  const [loadingUserPerms, setLoadingUserPerms] = useState(false);
  const [saving, setSaving] = useState(false);

  const [userSearch, setUserSearch] = useState('');
  const [portalSearch, setPortalSearch] = useState('');
  const [showBulkExcel, setShowBulkExcel] = useState(false);
  const [importMode, setImportMode] = useState('replace');
  const [importing, setImporting] = useState(false);
  const [downloadingSample, setDownloadingSample] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    setLoadingMatrix(true);
    Promise.all([api.get('/api/admin/users'), api.get('/api/admin/portals')])
      .then(([usersList, portalsList]) => {
        const uList = Array.isArray(usersList) ? usersList : usersList?.users || [];
        const pList = Array.isArray(portalsList) ? portalsList : portalsList?.portals || [];
        setUsers(uList);
        setPortals(pList);
        if (uList.length > 0) setSelectedUserId(uList[0].id);
      })
      .catch(() => showToast('Failed to load users and portals', 'error'))
      .finally(() => setLoadingMatrix(false));
  }, []);

  const fetchUserPermissions = async (userId) => {
    if (!userId) return;
    setLoadingUserPerms(true);
    try {
      const data = await api.get(`/api/admin/permissions/${userId}`);
      setUserPermissions(Array.isArray(data.portalIds) ? data.portalIds : []);
      setCanAccessTools(data.canAccessTools === true);
      setFeedbackModuleAccess(data.feedbackModuleAccess === true);
      setCanAccessWorkplace(data.canAccessWorkplace !== false);
      setWorkplaceSections(
        Array.isArray(data.workplaceSections)
          ? data.workplaceSections
          : ['tickets', 'circulars', 'directory', 'holidays', 'meetings', 'vehicles', 'access', 'suggestions']
      );
      setVehicleRoles(Array.isArray(data.vehicleRoles) ? data.vehicleRoles : ['user']);
      setGatepassRoles(Array.isArray(data.gatepassRoles) ? data.gatepassRoles : []);
    } catch {
      setUserPermissions([]);
      setCanAccessTools(false);
      setFeedbackModuleAccess(false);
      setCanAccessWorkplace(false);
      setWorkplaceSections([]);
      setVehicleRoles([]);
      setGatepassRoles([]);
    } finally {
      setLoadingUserPerms(false);
    }
  };

  useEffect(() => {
    if (selectedUserId) fetchUserPermissions(selectedUserId);
  }, [selectedUserId]);

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(u.username || '').toLowerCase().includes(q) ||
      String(u.displayName || '').toLowerCase().includes(q) ||
      String(u.role || '').toLowerCase().includes(q)
    );
  });

  // Auto-select first matching user when search filters out the currently selected user
  useEffect(() => {
    if (filteredUsers.length > 0 && !filteredUsers.some((u) => u.id === selectedUserId)) {
      setSelectedUserId(filteredUsers[0].id);
    }
  }, [userSearch, users]);

  const filteredPortals = portals.filter((p) => {
    const q = portalSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(p.name || '').toLowerCase().includes(q) ||
      String(p.category || '').toLowerCase().includes(q)
    );
  });

  const selectedUser = users.find((u) => u.id === selectedUserId);
  const isSelectedSuperAdmin = selectedUser?.role === 'superadmin' || selectedUser?.username === '2668';

  const handleTogglePortal = (portalId) => {
    setUserPermissions((prev) =>
      prev.includes(portalId) ? prev.filter((id) => id !== portalId) : [...prev, portalId]
    );
  };

  const handleToggleWorkplaceSection = (key) => {
    setWorkplaceSections((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleToggleVehicleRole = (roleKey) => {
    setVehicleRoles((prev) =>
      prev.includes(roleKey) ? prev.filter((r) => r !== roleKey) : [...prev, roleKey]
    );
  };

  const handleToggleGatepassRole = (roleKey) => {
    setGatepassRoles((prev) =>
      prev.includes(roleKey) ? prev.filter((r) => r !== roleKey) : [...prev, roleKey]
    );
  };

  const handleEnableAll = () => {
    setUserPermissions(portals.map((p) => p.id));
    setCanAccessTools(true);
    setFeedbackModuleAccess(true);
    setCanAccessWorkplace(true);
    setWorkplaceSections(WORKPLACE_SECTION_OPTIONS.map((o) => o.key));
    setVehicleRoles(['user', 'gma', 'vi']);
    setGatepassRoles(['security', 'department', 'reports']);
  };

  const handleDisableAll = () => {
    setUserPermissions([]);
    setCanAccessTools(false);
    setFeedbackModuleAccess(false);
    setCanAccessWorkplace(false);
    setWorkplaceSections([]);
    setVehicleRoles([]);
    setGatepassRoles([]);
  };

  const handleSave = async () => {
    if (!selectedUserId || loadingUserPerms) return;
    setSaving(true);
    try {
      await api.post(`/api/admin/permissions/${selectedUserId}`, {
        portalIds: userPermissions,
        canAccessTools,
        feedbackModuleAccess,
        vehicleRoles,
        gatepassRoles,
        canAccessWorkplace,
        workplaceSections
      });
      showToast(`Saved permissions for ${selectedUser?.displayName || selectedUser?.username}!`, 'success');
      if (selectedUserId === currentUser?.id && checkAuth) {
        await checkAuth();
      }
    } catch (err) {
      showToast(err.message || 'Failed to update permissions', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadSample = async () => {
    setDownloadingSample(true);
    try {
      const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
      const res = await fetch(`${apiBase}/api/admin/permissions/sample-xlsx`, {
        method: 'GET',
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Failed to download sample Excel file');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'permissions_sample.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showToast('Sample Excel downloaded!', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to download sample file', 'error');
    } finally {
      setDownloadingSample(false);
    }
  };

  const handleUploadXlsx = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportResult(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('mode', importMode);
      const result = await api.post('/api/admin/permissions/import-xlsx', formData);
      setImportResult(result);
      showToast(`Updated permissions for ${result.updatedCount} user(s)!`, 'success');
      fetchUserPermissions(selectedUserId);
    } catch (err) {
      showToast(err.message || 'Excel import failed', 'error');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* STEP 1: SELECT USER & SAVE BAR */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-surface-200/80 shadow-card space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[11px] font-bold text-surface-400 uppercase tracking-wider block">
                Step 1 · Select Employee Account
              </span>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-surface-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search user..."
                    className="pl-8 pr-3 py-1.5 rounded-xl border border-surface-200 text-xs text-surface-800 focus:outline-none focus:border-brand-500 w-44"
                  />
                </div>
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs font-bold text-surface-900 bg-surface-50 focus:outline-none focus:border-brand-500 max-w-full"
                >
                  {filteredUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.displayName || u.username} (@{u.username}) — {u.role}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={loadingUserPerms}
              onClick={handleEnableAll}
              className="px-3 py-2 rounded-xl border border-surface-200 text-xs font-semibold text-surface-700 hover:bg-surface-100 disabled:opacity-50"
            >
              Allow All
            </button>
            <button
              type="button"
              disabled={loadingUserPerms}
              onClick={handleDisableAll}
              className="px-3 py-2 rounded-xl border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
            >
              Revoke All
            </button>
            <Button onClick={handleSave} loading={saving} disabled={loadingUserPerms || loadingMatrix} icon={Save} size="sm">
              Save Permissions
            </Button>
          </div>
        </div>

        {isSelectedSuperAdmin && (
          <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-medium flex items-center gap-2">
            <Info className="w-4 h-4 shrink-0" />
            <span>
              <strong>Superadmin Account:</strong> Superadmin accounts always have unrestricted access to all modules and portals.
            </span>
            {/* Gatepass System 3-Module Roles */}
            <div className="p-4 rounded-2xl bg-sky-50/30 border border-sky-200/80 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-sky-700" />
                <p className="text-xs font-bold text-sky-950">Gatepass &amp; Visitor System — Separate Module Access</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {GATEPASS_ROLE_OPTIONS.map((gp) => {
                  const enabled = gatepassRoles.includes(gp.key);
                  return (
                    <div
                      key={gp.key}
                      onClick={() => handleToggleGatepassRole(gp.key)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-3 select-none ${
                        enabled ? 'bg-white border-sky-400 shadow-soft-sm' : 'bg-surface-50/80 border-surface-200 hover:bg-white'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold text-surface-900">{gp.title}</p>
                        <p className="text-[11px] text-surface-500 mt-0.5">{gp.desc}</p>
                      </div>
                      <div className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${enabled ? 'bg-sky-600 border-sky-600 text-white' : 'bg-white border-surface-300'}`}>
                        {enabled && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* STEP 2: MODULES & FEATURES */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-surface-200/80 shadow-card space-y-5">
        <div>
          <span className="text-[11px] font-bold text-surface-400 uppercase tracking-wider block">
            Step 2 · Modules &amp; Feature Access
          </span>
          <h3 className="text-base font-extrabold text-surface-900 mt-0.5">
            Turn ON only the modules this employee should see in their sidebar
          </h3>
        </div>

        {loadingMatrix || loadingUserPerms ? (
          <div className="py-8 text-center text-xs text-surface-400">Loading user permissions...</div>
        ) : (
          <div className="space-y-4">
            {/* Simple ON/OFF Module Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Tools */}
              <div className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 ${canAccessTools ? 'bg-amber-50/50 border-amber-300' : 'bg-surface-50 border-surface-200'}`}>
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <Wrench className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-surface-900">Enterprise Tools</p>
                    <p className="text-[11px] text-surface-500 mt-0.5">Factory utilities &amp; internal tool links.</p>
                  </div>
                </div>
                <ToggleSwitch checked={canAccessTools} onChange={() => setCanAccessTools((p) => !p)} color="amber" />
              </div>

              {/* QR Feedback */}
              <div className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 ${feedbackModuleAccess ? 'bg-orange-50/50 border-orange-300' : 'bg-surface-50 border-surface-200'}`}>
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                    <QrCode className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-surface-900">QR Feedback &amp; Reports</p>
                    <p className="text-[11px] text-surface-500 mt-0.5">Create QR forms, view ratings &amp; export reports.</p>
                  </div>
                </div>
                <ToggleSwitch checked={feedbackModuleAccess} onChange={() => setFeedbackModuleAccess((p) => !p)} color="orange" />
              </div>

              {/* Workplace Hub */}
              <div className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 ${canAccessWorkplace ? 'bg-indigo-50/50 border-indigo-300' : 'bg-surface-50 border-surface-200'}`}>
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                    <Briefcase className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-surface-900">Workplace Hub</p>
                    <p className="text-[11px] text-surface-500 mt-0.5">IT Helpdesk, Circulars, Directory, Holidays, Rooms.</p>
                  </div>
                </div>
                <ToggleSwitch checked={canAccessWorkplace} onChange={() => setCanAccessWorkplace((p) => !p)} color="indigo" />
              </div>
            </div>

            {/* Workplace Sub-Sections (Only shown if Workplace Hub is ON) */}
            {canAccessWorkplace && (
              <div className="p-4 rounded-2xl bg-indigo-50/30 border border-indigo-200/80 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-indigo-950">Workplace Hub — Allowed Tabs</p>
                  <div className="flex gap-3 text-[11px] font-bold">
                    <button type="button" onClick={() => setWorkplaceSections(WORKPLACE_SECTION_OPTIONS.map((o) => o.key))} className="text-indigo-700 hover:underline">
                      Select All
                    </button>
                    <button type="button" onClick={() => setWorkplaceSections([])} className="text-surface-500 hover:underline">
                      Clear All
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {WORKPLACE_SECTION_OPTIONS.map((sec) => {
                    const enabled = workplaceSections.includes(sec.key);
                    return (
                      <button
                        key={sec.key}
                        type="button"
                        onClick={() => handleToggleWorkplaceSection(sec.key)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                          enabled
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-soft-sm'
                            : 'bg-white text-surface-600 border-surface-200 hover:bg-surface-50'
                        }`}
                      >
                        {enabled && <Check className="w-3 h-3 stroke-[3]" />}
                        <span>{sec.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Vehicle Dispatch 3-Module Roles */}
            <div className="p-4 rounded-2xl bg-emerald-50/30 border border-emerald-200/80 space-y-3">
              <div className="flex items-center gap-2">
                <Car className="w-4 h-4 text-emerald-700" />
                <p className="text-xs font-bold text-emerald-950">Vehicle Dispatch System — Separate Module Access</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {VEHICLE_ROLE_OPTIONS.map((vr) => {
                  const enabled = vehicleRoles.includes(vr.key);
                  return (
                    <div
                      key={vr.key}
                      onClick={() => handleToggleVehicleRole(vr.key)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-3 select-none ${
                        enabled ? 'bg-white border-emerald-400 shadow-soft-sm' : 'bg-surface-50/80 border-surface-200 hover:bg-white'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold text-surface-900">{vr.title}</p>
                        <p className="text-[11px] text-surface-500 mt-0.5">{vr.desc}</p>
                      </div>
                      <div className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${enabled ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-surface-300'}`}>
                        {enabled && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            {/* Gatepass System 3-Module Roles */}
            <div className="p-4 rounded-2xl bg-sky-50/30 border border-sky-200/80 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-sky-700" />
                <p className="text-xs font-bold text-sky-950">Gatepass &amp; Visitor System — Separate Module Access</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {GATEPASS_ROLE_OPTIONS.map((gp) => {
                  const enabled = gatepassRoles.includes(gp.key);
                  return (
                    <div
                      key={gp.key}
                      onClick={() => handleToggleGatepassRole(gp.key)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-3 select-none ${
                        enabled ? 'bg-white border-sky-400 shadow-soft-sm' : 'bg-surface-50/80 border-surface-200 hover:bg-white'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold text-surface-900">{gp.title}</p>
                        <p className="text-[11px] text-surface-500 mt-0.5">{gp.desc}</p>
                      </div>
                      <div className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${enabled ? 'bg-sky-600 border-sky-600 text-white' : 'bg-white border-surface-300'}`}>
                        {enabled && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* STEP 3: ENTERPRISE PORTALS */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-surface-200/80 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-100 pb-3">
          <div className="flex items-center gap-2.5">
            <LayoutGrid className="w-4 h-4 text-brand-600" />
            <div>
              <span className="text-[11px] font-bold text-surface-400 uppercase tracking-wider block">
                Step 3 · Enterprise Portals ({userPermissions.length} / {portals.length} Allowed)
              </span>
              <h3 className="text-sm font-bold text-surface-900">
                Select which portals appear on {selectedUser?.displayName || selectedUser?.username}&apos;s dashboard
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-surface-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={portalSearch}
                onChange={(e) => setPortalSearch(e.target.value)}
                placeholder="Filter portals..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-surface-200 text-xs w-44"
              />
            </div>
            <button type="button" onClick={() => setUserPermissions(portals.map((p) => p.id))} className="px-2.5 py-1.5 rounded-xl bg-surface-100 text-xs font-semibold text-surface-700 hover:bg-surface-200">
              Select All
            </button>
            <button type="button" onClick={() => setUserPermissions([])} className="px-2.5 py-1.5 rounded-xl bg-surface-100 text-xs font-semibold text-surface-700 hover:bg-surface-200">
              Clear
            </button>
          </div>
        </div>

        {loadingMatrix || loadingUserPerms ? (
          <div className="py-10 text-center text-xs text-surface-400">Loading portals...</div>
        ) : (
          <div className="auto-grid-cards gap-3">
            {filteredPortals.map((portal) => {
              const checked = userPermissions.includes(portal.id);
              return (
                <div
                  key={portal.id}
                  onClick={() => handleTogglePortal(portal.id)}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-2 select-none ${
                    checked
                      ? 'bg-brand-50/60 border-brand-300 text-brand-950 shadow-soft-sm'
                      : 'bg-surface-50/60 border-surface-200 text-surface-600 hover:bg-surface-100'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 ${checked ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-surface-300'}`}>
                      {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{portal.name}</p>
                      <p className="text-[10px] text-surface-400 truncate">{portal.category || 'General'}</p>
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${checked ? 'bg-emerald-100 text-emerald-700' : 'bg-surface-200 text-surface-500'}`}>
                    {checked ? 'Allowed' : 'No Access'}
                  </span>
                </div>
              );
            })}
            {/* Gatepass System 3-Module Roles */}
            <div className="p-4 rounded-2xl bg-sky-50/30 border border-sky-200/80 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-sky-700" />
                <p className="text-xs font-bold text-sky-950">Gatepass &amp; Visitor System — Separate Module Access</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {GATEPASS_ROLE_OPTIONS.map((gp) => {
                  const enabled = gatepassRoles.includes(gp.key);
                  return (
                    <div
                      key={gp.key}
                      onClick={() => handleToggleGatepassRole(gp.key)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-3 select-none ${
                        enabled ? 'bg-white border-sky-400 shadow-soft-sm' : 'bg-surface-50/80 border-surface-200 hover:bg-white'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold text-surface-900">{gp.title}</p>
                        <p className="text-[11px] text-surface-500 mt-0.5">{gp.desc}</p>
                      </div>
                      <div className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${enabled ? 'bg-sky-600 border-sky-600 text-white' : 'bg-white border-surface-300'}`}>
                        {enabled && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* BULK EXCEL UPLOAD (COLLAPSIBLE) */}
      <div className="bg-white rounded-3xl border border-surface-200/80 shadow-card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowBulkExcel((p) => !p)}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-surface-50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-surface-900">Bulk Permission Import / Export (Excel .xlsx)</p>
              <p className="text-[11px] text-surface-500">Optional: update multiple users at once via spreadsheet.</p>
            </div>
          </div>
          {showBulkExcel ? <ChevronUp className="w-4 h-4 text-surface-400" /> : <ChevronDown className="w-4 h-4 text-surface-400" />}
        </button>

        {showBulkExcel && (
          <div className="px-6 pb-6 pt-2 border-t border-surface-100 space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={importMode}
                onChange={(e) => setImportMode(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs font-semibold text-surface-700 bg-surface-50"
              >
                <option value="replace">Mode: Replace Portals</option>
                <option value="merge">Mode: Merge (Add Only)</option>
              </select>

              <button
                type="button"
                onClick={handleDownloadSample}
                disabled={downloadingSample}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-surface-200 text-xs font-semibold text-surface-700 hover:bg-surface-100 disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                {downloadingSample ? 'Preparing...' : 'Download Sample .xlsx'}
              </button>

              <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleUploadXlsx} className="hidden" />
              <Button type="button" size="sm" icon={Upload} loading={importing} onClick={() => fileInputRef.current?.click()}>
                Upload .xlsx
              </Button>
            </div>

            {importResult && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold">
                Updated {importResult.updatedCount} user(s).
              </div>
            )}
            {/* Gatepass System 3-Module Roles */}
            <div className="p-4 rounded-2xl bg-sky-50/30 border border-sky-200/80 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-sky-700" />
                <p className="text-xs font-bold text-sky-950">Gatepass &amp; Visitor System — Separate Module Access</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {GATEPASS_ROLE_OPTIONS.map((gp) => {
                  const enabled = gatepassRoles.includes(gp.key);
                  return (
                    <div
                      key={gp.key}
                      onClick={() => handleToggleGatepassRole(gp.key)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-3 select-none ${
                        enabled ? 'bg-white border-sky-400 shadow-soft-sm' : 'bg-surface-50/80 border-surface-200 hover:bg-white'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold text-surface-900">{gp.title}</p>
                        <p className="text-[11px] text-surface-500 mt-0.5">{gp.desc}</p>
                      </div>
                      <div className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${enabled ? 'bg-sky-600 border-sky-600 text-white' : 'bg-white border-surface-300'}`}>
                        {enabled && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
