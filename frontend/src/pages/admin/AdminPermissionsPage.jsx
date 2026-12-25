import React, { useState, useEffect, useRef } from 'react';
import { ShieldCheck, Check, Save, User, Download, Upload, FileSpreadsheet, Search } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

export function AdminPermissionsPage() {
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);
  const [portals, setPortals] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [userPermissions, setUserPermissions] = useState([]);
  const WORKPLACE_SECTION_OPTIONS = [
    { key: 'tickets', label: 'IT Helpdesk' },
    { key: 'circulars', label: 'Circulars & Forms' },
    { key: 'directory', label: 'Directory' },
    { key: 'holidays', label: 'Holidays & Shifts' },
    { key: 'meetings', label: 'Meeting Rooms' },
    { key: 'vehicles', label: 'Vehicle Requests' },
    { key: 'assets', label: 'IT Assets (IT/Admin)' },
    { key: 'access', label: 'Access Requests' },
    { key: 'suggestions', label: 'Suggestion Box' },
  ];

  const VEHICLE_ROLE_OPTIONS = [
    { key: 'user', label: 'Module 1: User (Book)' },
    { key: 'gma', label: 'Module 2: GMA (Approve)' },
    { key: 'vi', label: 'Module 3: VI (Dispatch & Masters)' },
  ];

  const [canAccessTools, setCanAccessTools] = useState(false);
  const [feedbackModuleAccess, setFeedbackModuleAccess] = useState(false);
  const [vehicleRoles, setVehicleRoles] = useState(['user']);
  const [canAccessWorkplace, setCanAccessWorkplace] = useState(true);
  const [workplaceSections, setWorkplaceSections] = useState(['tickets', 'circulars', 'directory', 'holidays', 'meetings', 'vehicles', 'access', 'suggestions']);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [importMode, setImportMode] = useState('replace');
  const [importing, setImporting] = useState(false);
  const [downloadingSample, setDownloadingSample] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get('/api/admin/users'),
      api.get('/api/admin/portals'),
    ])
      .then(([usersList, portalsList]) => {
        const uList = Array.isArray(usersList) ? usersList : (usersList?.users || []);
        const pList = Array.isArray(portalsList) ? portalsList : (portalsList?.portals || []);
        setUsers(uList);
        setPortals(pList);
        if (uList.length > 0) {
          setSelectedUserId(uList[0].id);
        }
      })
      .catch(() => showToast('Failed to load matrix records', 'error'))
      .finally(() => setLoading(false));
  }, []);

  const fetchUserPermissions = (userId) => {
    if (!userId) return;
    api
      .get(`/api/admin/permissions/${userId}`)
      .then((data) => {
        setUserPermissions(Array.isArray(data.portalIds) ? data.portalIds : []);
        setCanAccessTools(data.canAccessTools === true);
        setFeedbackModuleAccess(data.feedbackModuleAccess === true);
        setVehicleRoles(Array.isArray(data.vehicleRoles) ? data.vehicleRoles : ['user']);
        setCanAccessWorkplace(data.canAccessWorkplace !== false);
        setWorkplaceSections(
          Array.isArray(data.workplaceSections)
            ? data.workplaceSections
            : ['tickets', 'circulars', 'directory', 'holidays', 'meetings', 'vehicles', 'access', 'suggestions']
        );
      })
      .catch(() => {
        setUserPermissions([]);
        setCanAccessTools(false);
        setFeedbackModuleAccess(false);
        setVehicleRoles(['user']);
        setCanAccessWorkplace(true);
        setWorkplaceSections(['tickets', 'circulars', 'directory', 'holidays', 'meetings', 'vehicles', 'access', 'suggestions']);
      });
  };

  // Fetch permissions for selected user
  useEffect(() => {
    fetchUserPermissions(selectedUserId);
  }, [selectedUserId]);

  const handleDownloadSample = async () => {
    setDownloadingSample(true);
    try {
      const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
      const res = await fetch(`${apiBase}/api/admin/permissions/sample-xlsx`, {
        method: 'GET',
        credentials: 'include',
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

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(u.username || '').toLowerCase().includes(q) ||
      String(u.displayName || '').toLowerCase().includes(q) ||
      String(u.role || '').toLowerCase().includes(q)
    );
  });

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

  const handleSelectAll = () => {
    setUserPermissions(portals.map((p) => p.id));
    setCanAccessTools(true);
    setFeedbackModuleAccess(true);
    setVehicleRoles(['user', 'gma', 'vi']);
    setCanAccessWorkplace(true);
    setWorkplaceSections(WORKPLACE_SECTION_OPTIONS.map((o) => o.key));
  };

  const handleClearAll = () => {
    setUserPermissions([]);
    setCanAccessTools(false);
    setFeedbackModuleAccess(false);
    setVehicleRoles([]);
    setCanAccessWorkplace(false);
    setWorkplaceSections([]);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.post(`/api/admin/permissions/${selectedUserId}`, {
        portalIds: userPermissions,
        canAccessTools,
        feedbackModuleAccess,
        vehicleRoles,
        canAccessWorkplace,
        workplaceSections,
      });
      showToast('Portal and module permissions updated successfully!', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to update permissions', 'error');
    } finally {
      setSaving(false);
    }
  };

  const selectedUser = users.find((u) => u.id === selectedUserId);

  return (
    <div className="space-y-6">
      {/* Bulk Excel Upload for Multi-User Portal Assignment */}
      <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-surface-900">
                Bulk Portal Assignment (Excel .xlsx)
              </h3>
              <p className="text-xs text-surface-500 mt-0.5">
                Download the pre-filled sample Excel sheet, enter <strong>T</strong> (allow) or <strong>F</strong> (deny) under each portal ID column &amp; module flag, and upload to update in bulk.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={importMode}
              onChange={(e) => setImportMode(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs font-semibold text-surface-700 bg-surface-50 focus:outline-none focus:border-brand-500"
              title="Choose how uploaded portals apply to existing user portals"
            >
              <option value="replace">Mode: Replace Portals</option>
              <option value="merge">Mode: Merge (Add Only)</option>
            </select>

            <button
              type="button"
              onClick={handleDownloadSample}
              disabled={downloadingSample}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-surface-200 text-xs font-semibold text-surface-700 hover:bg-surface-100 transition-colors disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {downloadingSample ? 'Preparing...' : 'Download Sample .xlsx'}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleUploadXlsx}
              className="hidden"
            />
            <Button
              type="button"
              size="sm"
              icon={Upload}
              loading={importing}
              onClick={() => fileInputRef.current?.click()}
            >
              Upload .xlsx
            </Button>
          </div>
        </div>

        {importResult && (
          <div className="rounded-2xl border border-surface-200 bg-surface-50 p-4 text-xs space-y-1.5">
            <div className="font-bold text-surface-900">
              Import Summary: {importResult.updatedCount} user(s) updated, {importResult.skippedCount} skipped.
            </div>
            {importResult.unmatchedPortals?.length > 0 && (
              <div className="text-amber-700">
                Unmatched portal names (check spelling against &ldquo;Available_Portals&rdquo; sheet):{' '}
                <span className="font-semibold">{importResult.unmatchedPortals.join(', ')}</span>
              </div>
            )}
            {importResult.errors?.length > 0 && (
              <ul className="list-disc pl-5 text-red-600 space-y-0.5">
                {importResult.errors.map((errMsg, idx) => (
                  <li key={idx}>{errMsg}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
            <User className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <label className="block text-xs font-bold text-surface-500 uppercase tracking-wider">
              Select User Account
            </label>
            <div className="mt-1 flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-surface-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Filter user..."
                  className="pl-8 pr-3 py-1 rounded-lg border border-surface-200 text-xs text-surface-800 focus:outline-none focus:border-brand-500 w-full sm:w-44"
                />
              </div>
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="text-sm font-bold text-surface-900 bg-transparent border-0 border-b-2 border-brand-500 focus:outline-none pr-6 cursor-pointer max-w-full"
              >
                {filteredUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.displayName || u.username} (@{u.username}) - {u.role}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSelectAll}
            className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs font-semibold text-surface-700 hover:bg-surface-100 transition-colors"
          >
            Assign All
          </button>
          <button
            type="button"
            onClick={handleClearAll}
            className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs font-semibold text-surface-700 hover:bg-surface-100 transition-colors"
          >
            Revoke All
          </button>
          <Button onClick={handleSave} loading={saving} icon={Save} size="sm">
            Save Permissions
          </Button>
        </div>
      </div>

      {/* Enterprise Modules & Analytics Access */}
      <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card">
        <div className="flex items-center justify-between mb-4 border-b border-surface-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-surface-900">
              Specialized Modules & Analytics Access
            </h3>
            <p className="text-xs text-surface-400">
              Control access to internal production analytics dashboards and Power BI reports for {selectedUser?.displayName || selectedUser?.username}.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-6 text-center text-xs text-surface-400">Loading module permissions...</div>
        ) : (
          <div className="auto-grid-cards gap-3">
            <div
              onClick={() => setCanAccessTools((prev) => !prev)}
              className={`p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer flex items-center justify-between select-none ${
                canAccessTools
                  ? 'bg-brand-50/60 border-brand-300 text-brand-950 shadow-soft-sm'
                  : 'bg-surface-50/60 border-surface-200 text-surface-600 hover:bg-surface-100'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-colors ${
                    canAccessTools
                      ? 'bg-amber-600 border-amber-600 text-white'
                      : 'bg-white border-surface-300'
                  }`}
                >
                  {canAccessTools && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </div>
                <div>
                  <p className="text-xs font-bold leading-tight flex items-center gap-1.5">
                    Enterprise Tools
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                      Utility
                    </span>
                  </p>
                  <p className="text-[10px] text-surface-400 font-medium">Gateway (http://192.168.1.91:8051/)</p>
                </div>
              </div>
              <Badge variant={canAccessTools ? 'warning' : 'neutral'} size="sm">
                {canAccessTools ? 'Allowed' : 'Locked'}
              </Badge>
            </div>

            <div
              onClick={() => setFeedbackModuleAccess((prev) => !prev)}
              className={`p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer flex items-center justify-between select-none ${
                feedbackModuleAccess
                  ? 'bg-orange-50/60 border-orange-300 text-orange-950 shadow-soft-sm'
                  : 'bg-surface-50/60 border-surface-200 text-surface-600 hover:bg-surface-100'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-colors ${
                    feedbackModuleAccess
                      ? 'bg-orange-600 border-orange-600 text-white'
                      : 'bg-white border-surface-300'
                  }`}
                >
                  {feedbackModuleAccess && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </div>
                <div>
                  <p className="text-xs font-bold leading-tight flex items-center gap-1.5">
                    Feedback &amp; QR Module
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-orange-50 text-orange-800 border border-orange-200">
                      QR &amp; Reports
                    </span>
                  </p>
                  <p className="text-[10px] text-surface-400 font-medium">Dynamic QR forms, telemetry &amp; exports</p>
                </div>
              </div>
              <Badge variant={feedbackModuleAccess ? 'warning' : 'neutral'} size="sm">
                {feedbackModuleAccess ? 'Allowed' : 'Locked'}
              </Badge>
            </div>

            <div
              onClick={() => setCanAccessWorkplace((prev) => !prev)}
              className={`p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer flex items-center justify-between select-none ${
                canAccessWorkplace
                  ? 'bg-indigo-50/60 border-indigo-300 text-indigo-950 shadow-soft-sm'
                  : 'bg-surface-50/60 border-surface-200 text-surface-600 hover:bg-surface-100'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-colors ${
                    canAccessWorkplace
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-white border-surface-300'
                  }`}
                >
                  {canAccessWorkplace && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </div>
                <div>
                  <p className="text-xs font-bold leading-tight flex items-center gap-1.5">
                    Workplace Hub
                    <span className="text-[0.5625rem] font-bold px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                      Operations
                    </span>
                  </p>
                  <p className="text-[0.625rem] text-surface-400 font-medium">Tickets, Circulars, Rooms &amp; Directory</p>
                </div>
              </div>
              <Badge variant={canAccessWorkplace ? 'purple' : 'neutral'} size="sm">
                {canAccessWorkplace ? 'Allowed' : 'Locked'}
              </Badge>
            </div>
          </div>
        )}

        {!loading && (
          <div className="mt-4 pt-4 border-t border-surface-100 space-y-2">
            <p className="text-xs font-bold text-surface-800">
              3-Module Vehicle Management &amp; Dispatch Roles
            </p>
            <p className="text-[0.6875rem] text-surface-400">
              Assign Module 1 (User Booking), Module 2 (GMA Approval), and/or Module 3 (VI Dispatch &amp; Masters).
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {VEHICLE_ROLE_OPTIONS.map((vr) => {
                const enabled = vehicleRoles.includes(vr.key);
                return (
                  <button
                    key={vr.key}
                    type="button"
                    onClick={() => handleToggleVehicleRole(vr.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                      enabled
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-soft-sm'
                        : 'bg-surface-50 text-surface-600 border-surface-200 hover:bg-surface-100'
                    }`}
                  >
                    {vr.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {!loading && canAccessWorkplace && (
          <div className="mt-4 pt-4 border-t border-surface-100 space-y-2">
            <p className="text-xs font-bold text-surface-800">
              Workplace Hub — Per-Section Access Control
            </p>
            <p className="text-[0.6875rem] text-surface-400">
              Choose which individual sections this user can see on /workplace.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {WORKPLACE_SECTION_OPTIONS.map((sec) => {
                const enabled = workplaceSections.includes(sec.key);
                return (
                  <button
                    key={sec.key}
                    type="button"
                    onClick={() => handleToggleWorkplaceSection(sec.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                      enabled
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-soft-sm'
                        : 'bg-surface-50 text-surface-600 border-surface-200 hover:bg-surface-100'
                    }`}
                  >
                    {sec.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Portals Checklist Grid */}
      <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card">
        <div className="flex items-center justify-between mb-4 border-b border-surface-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-surface-900">
              Assigned Enterprise Portals ({userPermissions.length} / {portals.length})
            </h3>
            <p className="text-xs text-surface-400">
              Only checked portals will be visible on {selectedUser?.displayName || selectedUser?.username}'s dashboard.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-surface-400">Loading permissions matrix...</div>
        ) : (
          <div className="auto-grid-cards gap-3">
            {portals.map((p) => {
              const isChecked = userPermissions.includes(p.id);
              return (
                <div
                  key={p.id}
                  onClick={() => handleTogglePortal(p.id)}
                  className={`p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer flex items-center justify-between select-none ${
                    isChecked
                      ? 'bg-brand-50/60 border-brand-300 text-brand-950 shadow-soft-sm'
                      : 'bg-surface-50/60 border-surface-200 text-surface-600 hover:bg-surface-100'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-colors ${
                        isChecked
                          ? 'bg-brand-600 border-brand-600 text-white'
                          : 'bg-white border-surface-300'
                      }`}
                    >
                      {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>
                    <div>
                      <p className="text-xs font-bold leading-tight">{p.name}</p>
                      <p className="text-[10px] text-surface-400 font-medium">{p.category || 'General'}</p>
                    </div>
                  </div>
                  <Badge variant={isChecked ? 'primary' : 'neutral'} size="sm">
                    {isChecked ? 'Allowed' : 'Locked'}
                  </Badge>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
