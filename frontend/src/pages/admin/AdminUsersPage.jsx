import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Edit2,
  Trash2,
  KeyRound,
  UserCheck,
  UserX,
  Shield,
  Mail,
  Users,
  Check,
  X,
  Bell,
  ExternalLink,
  AtSign,
  Search,
  Sparkles,
  Link2,
  Download,
  Upload
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Input } from '../../components/common/Input';
import { Table } from '../../components/common/Table';
import { Badge } from '../../components/common/Badge';
import { UserAccessDrawer } from '../../components/admin/UserAccessDrawer';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

export function AdminUsersPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('accounts'); // 'accounts' | 'profiles'
  const [profileSearch, setProfileSearch] = useState('');
  const [importingUsers, setImportingUsers] = useState(false);
  const [accessDrawerUser, setAccessDrawerUser] = useState(null);
  const userXlsxRef = useRef(null);

  const handleImportUsersXlsx = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingUsers(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post('/api/admin/users/import-xlsx', fd);
      showToast(`Imported users: ${res.createdCount} created, ${res.updatedCount} updated`, 'success');
      fetchUsers();
    } catch (err) {
      showToast(err.message || 'User Excel import failed', 'error');
    } finally {
      setImportingUsers(false);
      if (userXlsxRef.current) userXlsxRef.current.value = '';
    }
  };

  // User form modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [username, setUsername] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [department, setDepartment] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('employee');
  const [password, setPassword] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [canAccessCrushing, setCanAccessCrushing] = useState(false);
  const [canAccessAttendance, setCanAccessAttendance] = useState(false);
  const [canAccessTools, setCanAccessTools] = useState(false);
  const [canAccessCentralPortal, setCanAccessCentralPortal] = useState(false);
  const [canUploadProduction, setCanUploadProduction] = useState(false);
  const [assignedUnit, setAssignedUnit] = useState('');
  const [assignedStreams, setAssignedStreams] = useState([]);
  const [saving, setSaving] = useState(false);

  const STREAM_SCOPE_OPTIONS = [
    { key: 'sugar', label: 'Sugar' },
    { key: 'cogeneration', label: 'Cogeneration' },
    { key: 'distillery_ena', label: 'ENA' },
    { key: 'distillery_ethanol', label: 'Ethanol' },
  ];

  const toggleAssignedStream = (key) => {
    setAssignedStreams((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  // Quick Email Edit modal
  const [quickEmailModalOpen, setQuickEmailModalOpen] = useState(false);
  const [quickEmailUser, setQuickEmailUser] = useState(null);
  const [quickEmailVal, setQuickEmailVal] = useState('');
  const [quickEmailLoading, setQuickEmailLoading] = useState(false);

  // Reset Password modal
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetTargetUser, setResetTargetUser] = useState(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const data = await api.get('/api/admin/users');
      const list = Array.isArray(data) ? data : (data?.users || []);
      setUsers(list);
    } catch (err) {
      showToast('Failed to load user accounts', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleOpenCreate = () => {
    setEditingUser(null);
    setUsername('');
    setEmployeeId('');
    setDisplayName('');
    setDepartment('General Operations');
    setEmail('');
    setRole('employee');
    setPassword('');
    setIsActive(true);
    setCanAccessCrushing(false);
    setCanAccessAttendance(false);
    setCanAccessTools(false);
    setCanAccessCentralPortal(false);
    setCanUploadProduction(false);
    setAssignedUnit('');
    setAssignedStreams([]);
    setUserModalOpen(true);
  };

  const handleOpenEdit = (u) => {
    setEditingUser(u);
    setUsername(u.username);
    setEmployeeId(u.employeeId || '');
    setDisplayName(u.displayName || '');
    setDepartment(u.department || '');
    setEmail(u.email || '');
    setRole(u.role || 'employee');
    setPassword('');
    setIsActive(u.isActive !== false);
    setCanAccessCrushing(u.canAccessCrushing === true || u.username === '2668');
    setCanAccessAttendance(u.canAccessAttendance === true || u.username === '2668' || u.role === 'admin' || u.role === 'superadmin');
    setCanAccessTools(u.canAccessTools === true || u.username === '2668' || u.role === 'superadmin');
    setCanAccessCentralPortal(u.canAccessCentralPortal === true || u.username === '2668' || u.role === 'superadmin' || (u.role === 'admin' && u.canAccessCentralPortal !== false));
    setCanUploadProduction(u.canUploadProduction === true || u.username === '2668' || u.role === 'superadmin' || (u.role === 'admin' && u.canUploadProduction !== false));
    setAssignedUnit(u.assignedUnit || '');
    setAssignedStreams(Array.isArray(u.assignedStreams) ? u.assignedStreams : []);
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        username,
        employeeId,
        displayName,
        department,
        email: email ? email.trim() : null,
        role,
        isActive,
        canAccessCrushing,
        canAccessAttendance,
        canAccessTools,
        canAccessCentralPortal,
        canUploadProduction,
        assignedUnit,
        assignedStreams,
      };
      if (password) payload.password = password;

      if (editingUser) {
        await api.put(`/api/admin/users/${editingUser.id}`, payload);
        showToast('User account updated successfully', 'success');
      } else {
        if (!password) {
          showToast('Initial password is required for new accounts', 'error');
          setSaving(false);
          return;
        }
        await api.post('/api/admin/users', payload);
        showToast('Employee account created successfully', 'success');
      }
      setUserModalOpen(false);
      fetchUsers();
    } catch (err) {
      showToast(err.message || 'Failed to save account', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetPasswordVal) return;
    setResetLoading(true);
    try {
      await api.post(`/api/admin/users/${resetTargetUser.id}/reset-password`, {
        newPassword: resetPasswordVal,
      });
      showToast(`Password reset for ${resetTargetUser.username}`, 'success');
      setResetModalOpen(false);
      setResetPasswordVal('');
    } catch (err) {
      showToast(err.message || 'Failed to reset password', 'error');
    } finally {
      setResetLoading(false);
    }
  };

  const handleDeleteUser = async (id, uName) => {
    if (!window.confirm(`Permanently remove user '${uName}'?`)) return;
    try {
      await api.delete(`/api/admin/users/${id}`);
      showToast('User account deleted', 'info');
      setUsers((prev) => prev.filter((u) => u.id !== id));
    } catch (err) {
      showToast(err.message || 'Failed to delete user', 'error');
    }
  };

  const handleToggleCrushingAccess = async (userObj) => {
    const nextVal = !Boolean(userObj.canAccessCrushing || userObj.username === '2668');
    try {
      await api.put(`/api/admin/users/${userObj.id}`, {
        canAccessCrushing: nextVal
      });
      showToast(
        nextVal
          ? `Sugarcane Crushing access granted to ${userObj.displayName || userObj.username} (Connected to Daily Notifications)`
          : `Sugarcane Crushing access revoked from ${userObj.displayName || userObj.username}`,
        'success'
      );
      setUsers((prev) =>
        prev.map((u) => (u.id === userObj.id ? { ...u, canAccessCrushing: nextVal } : u))
      );
    } catch (err) {
      showToast(err.message || 'Failed to update crushing access', 'error');
    }
  };

  const handleOpenQuickEmail = (userObj) => {
    setQuickEmailUser(userObj);
    setQuickEmailVal(userObj.email || '');
    setQuickEmailModalOpen(true);
  };

  const handleSaveQuickEmail = async (e) => {
    e.preventDefault();
    if (!quickEmailUser) return;
    setQuickEmailLoading(true);
    try {
      await api.put(`/api/admin/users/${quickEmailUser.id}`, {
        email: quickEmailVal ? quickEmailVal.trim() : null
      });
      showToast(`Email updated for ${quickEmailUser.displayName || quickEmailUser.username}`, 'success');
      setUsers((prev) =>
        prev.map((u) => (u.id === quickEmailUser.id ? { ...u, email: quickEmailVal ? quickEmailVal.trim().toLowerCase() : null } : u))
      );
      setQuickEmailModalOpen(false);
    } catch (err) {
      showToast(err.message || 'Failed to update email address', 'error');
    } finally {
      setQuickEmailLoading(false);
    }
  };

  const columns = [
    {
      key: 'user',
      header: 'Employee / User',
      render: (u) => (
        <div>
          <p className="font-bold text-surface-900">{u.displayName || u.username}</p>
          <p className="text-[11px] text-surface-400 font-mono">@{u.username} • ID: {u.employeeId || 'N/A'}</p>
        </div>
      ),
    },
    {
      key: 'email',
      header: 'Email / Contact',
      render: (u) => (
        <div className="flex items-center gap-1.5">
          <Mail className="w-3.5 h-3.5 text-surface-400 flex-shrink-0" />
          {u.email ? (
            <span className="text-xs text-surface-700 font-medium font-mono">{u.email}</span>
          ) : (
            <button
              type="button"
              onClick={() => handleOpenQuickEmail(u)}
              className="text-[10px] text-amber-700 bg-amber-50 hover:bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200 transition-colors"
              title="Click to set email"
            >
              + Set Email
            </button>
          )}
        </div>
      ),
    },
    {
      key: 'department',
      header: 'Department',
      render: (u) => <span className="text-xs text-surface-600">{u.department || '—'}</span>,
    },
    {
      key: 'role',
      header: 'Role',
      render: (u) => (
        <Badge variant={u.role === 'superadmin' ? 'danger' : u.role === 'admin' ? 'primary' : 'neutral'} size="sm">
          {u.role === 'superadmin' ? 'Super Administrator' : u.role === 'admin' ? 'Administrator' : 'Employee'}
        </Badge>
      ),
    },
    {
      key: 'crushing',
      header: 'Crushing Access',
      render: (u) => {
        const has = u.canAccessCrushing === true || u.username === '2668';
        return (
          <button
            type="button"
            onClick={() => handleToggleCrushingAccess(u)}
            className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full cursor-pointer transition-colors ${
              has ? 'bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100' : 'bg-surface-100 text-surface-400 hover:bg-surface-200'
            }`}
            title="Click to toggle Sugarcane Crushing access"
          >
            {has ? 'Enabled' : 'Disabled'}
          </button>
        );
      },
    },
    /* Attendance column commented out
    {
      key: 'attendance',
      header: 'Attendance Access',
      render: (u) => {
        const has = u.canAccessAttendance === true || u.username === '2668' || u.role === 'admin' || u.role === 'superadmin';
        return (
          <span
            className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full ${
              has ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-surface-100 text-surface-400'
            }`}
          >
            {has ? 'Enabled' : 'Disabled'}
          </span>
        );
      },
    },
    */
    {
      key: 'tools',
      header: 'Tools Access',
      render: (u) => {
        const has = u.canAccessTools === true || u.username === '2668' || u.role === 'superadmin';
        return (
          <span
            className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full ${
              has ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-surface-100 text-surface-400'
            }`}
          >
            {has ? 'Enabled' : 'Disabled'}
          </span>
        );
      },
    },
    {
      key: 'centralPortal',
      header: 'Central Portal',
      render: (u) => {
        const has = u.canAccessCentralPortal === true || u.username === '2668' || u.role === 'superadmin' || (u.role === 'admin' && u.canAccessCentralPortal !== false);
        const canUpload = u.canUploadProduction === true || u.username === '2668' || u.role === 'superadmin' || (u.role === 'admin' && u.canUploadProduction !== false);
        return (
          <div className="flex flex-col gap-0.5">
            <span
              className={`inline-flex items-center w-fit text-[10px] font-bold px-2 py-0.5 rounded-full ${
                has ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-surface-100 text-surface-400'
              }`}
            >
              {has ? (canUpload ? 'View + Upload' : 'View Only') : 'Disabled'}
            </span>
            {u.assignedUnit && (
              <span className="text-[9px] font-mono text-indigo-700">{u.assignedUnit}</span>
            )}
            {Array.isArray(u.assignedStreams) && u.assignedStreams.length > 0 && (
              <span className="text-[9px] font-semibold text-purple-700 truncate max-w-[140px]" title={u.assignedStreams.join(', ')}>
                Streams: {u.assignedStreams.map(s => STREAM_SCOPE_OPTIONS.find(o => o.key === s)?.label || s).join(', ')}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (u) => (
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
            u.isActive !== false ? 'text-emerald-700' : 'text-rose-600'
          }`}
        >
          {u.isActive !== false ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
          {u.isActive !== false ? 'Active' : 'Locked'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (u) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => setAccessDrawerUser(u)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 rounded-lg transition-colors"
            title="Manage User Access & Permissions"
          >
            <Shield className="w-3.5 h-3.5" /> Access
          </button>
          <button
            type="button"
            onClick={() => {
              setResetTargetUser(u);
              setResetPasswordVal('');
              setResetModalOpen(true);
            }}
            className="p-1.5 text-surface-400 hover:text-brand-600 rounded-lg hover:bg-surface-100 transition-colors"
            title="Reset Password"
          >
            <KeyRound className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleOpenEdit(u)}
            className="p-1.5 text-surface-400 hover:text-surface-700 rounded-lg hover:bg-surface-100 transition-colors"
            title="Edit User"
          >
            <Edit2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleDeleteUser(u.id, u.username)}
            className="p-1.5 text-surface-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
            title="Delete User"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const filteredProfileUsers = useMemo(() => {
    if (!profileSearch) return users;
    const q = profileSearch.toLowerCase().trim();
    return users.filter(
      (u) =>
        (u.displayName && u.displayName.toLowerCase().includes(q)) ||
        (u.username && u.username.toLowerCase().includes(q)) ||
        (u.employeeId && String(u.employeeId).toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.department && u.department.toLowerCase().includes(q))
    );
  }, [users, profileSearch]);

  const profileColumns = [
    {
      key: 'user',
      header: 'Employee Profile',
      render: (u) => {
        const initials = (u.displayName || u.username || 'U')
          .split(' ')
          .map((n) => n[0])
          .join('')
          .substring(0, 2)
          .toUpperCase();
        return (
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-600 to-rose-400 text-white flex items-center justify-center font-bold text-xs shadow-soft-sm flex-shrink-0">
              {initials}
            </div>
            <div>
              <p className="font-bold text-surface-900 leading-tight">{u.displayName || u.username}</p>
              <p className="text-[11px] text-surface-400 font-mono mt-0.5">@{u.username} • ID: {u.employeeId || 'N/A'}</p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'department',
      header: 'Department',
      render: (u) => (
        <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-surface-100 text-surface-700 border border-surface-200">
          {u.department || 'General'}
        </span>
      ),
    },
    {
      key: 'email',
      header: 'Registered Email Address',
      render: (u) => (
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Mail className="w-3.5 h-3.5 text-brand-600 flex-shrink-0" />
            {u.email ? (
              <span className="text-xs font-mono font-bold text-surface-900">{u.email}</span>
            ) : (
              <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                No Email Registered
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleOpenQuickEmail(u)}
            className="text-[10px] font-bold text-brand-600 hover:text-brand-800 hover:underline flex items-center gap-1"
          >
            <Edit2 className="w-3 h-3" />
            <span>{u.email ? 'Change Email' : '+ Add Email'}</span>
          </button>
        </div>
      ),
    },
    {
      key: 'crushingEmailStatus',
      header: 'Daily Crushing Reports',
      render: (u) => {
        const has = u.canAccessCrushing === true || u.username === '2668';
        const hasEmail = Boolean(u.email);
        return (
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  has && hasEmail
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : has && !hasEmail
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-surface-100 text-surface-500 border border-surface-200'
                }`}
              >
                {has && hasEmail
                  ? 'Eligible (Crushing Allowed)'
                  : has && !hasEmail
                  ? 'Allowed (Needs Email)'
                  : 'Excluded (No Crushing Access)'}
              </span>
              <button
                type="button"
                onClick={() => handleToggleCrushingAccess(u)}
                className="text-[10px] text-surface-500 hover:text-brand-600 font-semibold underline"
                title="Toggle crushing permission"
              >
                {has ? 'Revoke' : 'Allow'}
              </button>
            </div>
            <p className="text-[10px] text-surface-400">
              {has
                ? 'Authorized for automated & manual reports'
                : 'Excluded from sugarcane crushing broadcasts'}
            </p>
          </div>
        );
      },
    },
    {
      key: 'emailBuilderStatus',
      header: 'Email Builder Broadcasts',
      render: (u) => {
        const hasEmail = Boolean(u.email);
        return (
          <div className="space-y-1">
            <span
              className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full ${
                hasEmail
                  ? 'bg-sky-50 text-sky-800 border border-sky-200'
                  : 'bg-surface-100 text-surface-500'
              }`}
            >
              {hasEmail ? 'Connected Recipient' : 'Missing Email'}
            </span>
            <p className="text-[10px] text-surface-400">
              {hasEmail ? 'Available in announcement recipient selector' : 'Cannot receive announcements'}
            </p>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Manage',
      align: 'right',
      render: (u) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            size="xs"
            variant="secondary"
            onClick={() => handleOpenQuickEmail(u)}
            icon={Mail}
          >
            Email
          </Button>
          <Button
            size="xs"
            variant="secondary"
            onClick={() => handleOpenEdit(u)}
            icon={Edit2}
          >
            Edit
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header & Navigation Sub-Tabs */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-surface-200/80 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-brand-50 text-brand-700 border border-brand-200">
                Directory Administration
              </span>
              <span className="text-[10px] font-mono text-surface-400">
                {users.length} Total Users • {users.filter(u => u.email).length} With Email Registered
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-surface-900 tracking-tight">
              User Accounts & Profile Email Directory
            </h2>
            <p className="text-xs text-surface-500 mt-0.5">
              Manage login credentials, configure registered email addresses, and monitor access across portals.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Button onClick={handleOpenCreate} size="sm" icon={Plus}>
              Create User Account
            </Button>
          </div>
        </div>

        {/* Bulk User Excel Onboarding Bar */}
        <div className="mt-4 p-3.5 rounded-2xl bg-surface-50 border border-surface-200 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-surface-600">
            <span className="font-bold text-surface-900">Bulk Employee Onboarding (.xlsx):</span>{' '}
            Download the sample template, add employees, and upload to create/update accounts in bulk.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.open('/api/admin/users/sample-xlsx', '_blank')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-surface-200 bg-white text-xs font-semibold text-surface-700 hover:bg-surface-100"
            >
              <Download className="w-3.5 h-3.5" /> Sample .xlsx
            </button>
            <input
              ref={userXlsxRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportUsersXlsx}
              className="hidden"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              icon={Upload}
              loading={importingUsers}
              onClick={() => userXlsxRef.current?.click()}
            >
              Upload Users .xlsx
            </Button>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-2 mt-5 pt-4 border-t border-surface-100">
          <button
            type="button"
            onClick={() => setActiveTab('accounts')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'accounts'
                ? 'bg-brand-600 text-white shadow-soft'
                : 'text-surface-600 hover:text-surface-900 hover:bg-surface-100'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>User Accounts Directory ({users.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profiles')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'profiles'
                ? 'bg-brand-600 text-white shadow-soft'
                : 'text-surface-600 hover:text-surface-900 hover:bg-surface-100'
            }`}
          >
            <AtSign className="w-4 h-4" />
            <span>Profile & Email Management Table</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white font-mono">
              {users.filter(u => u.email).length}/{users.length}
            </span>
          </button>
        </div>
      </div>

      {activeTab === 'accounts' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-surface-900">All System Accounts</h3>
            <span className="text-xs text-surface-400">Total: {users.length} accounts</span>
          </div>
          <Table columns={columns} data={users} loading={loading} emptyMessage="No users found." />
        </div>
      ) : (
        <div className="space-y-4 animate-in fade-in duration-150">
          {/* Quick Info Banner for Email Directory Integration */}
          <div className="bg-gradient-to-r from-brand-50/70 via-white to-sky-50/70 rounded-2xl p-4 border border-brand-100/80 shadow-soft-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center flex-shrink-0 shadow-soft-sm">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-surface-900">Centralized Profile Email Directory</h4>
                <p className="text-[11px] text-surface-500 mt-0.5">
                  Emails configured here connect directly to <b>Daily Crushing Notifications</b> (/admin/notifications) and the <b>Email Template Builder</b> (/admin/email-builder).
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/admin/notifications')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-surface-200 text-[11px] font-bold text-surface-700 hover:text-brand-600 hover:border-brand-200 transition-colors shadow-soft-xs"
              >
                <Bell className="w-3.5 h-3.5 text-sky-600" />
                <span>Crushing Notifications</span>
                <ExternalLink className="w-3 h-3 text-surface-400" />
              </button>

              <button
                type="button"
                onClick={() => navigate('/admin/email-builder')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-surface-200 text-[11px] font-bold text-surface-700 hover:text-brand-600 hover:border-brand-200 transition-colors shadow-soft-xs"
              >
                <Sparkles className="w-3.5 h-3.5 text-brand-600" />
                <span>Email Builder</span>
                <ExternalLink className="w-3 h-3 text-surface-400" />
              </button>
            </div>
          </div>

          {/* Search bar */}
          <div className="flex items-center justify-between gap-3">
            <div className="relative w-full max-w-sm">
              <Search className="w-4 h-4 text-surface-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search by name, username, ID, email, or dept..."
                value={profileSearch}
                onChange={(e) => setProfileSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-surface-200 bg-white placeholder-surface-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </div>
            <span className="text-xs text-surface-500 whitespace-nowrap">
              Showing {filteredProfileUsers.length} of {users.length} employee profiles
            </span>
          </div>

          <Table
            columns={profileColumns}
            data={filteredProfileUsers}
            loading={loading}
            emptyMessage="No profiles match the search criteria."
          />
        </div>
      )}

      {/* Quick Edit Email Modal */}
      <Modal
        isOpen={quickEmailModalOpen}
        onClose={() => setQuickEmailModalOpen(false)}
        title={`Update Email: ${quickEmailUser?.displayName || quickEmailUser?.username}`}
        subtitle="This email address connects to Password Recovery, Crushing Notifications, and Email Builder."
      >
        <form onSubmit={handleSaveQuickEmail} className="space-y-4">
          <Input
            label="Registered Email Address"
            type="email"
            placeholder="e.g. employee@rbpssk.com"
            value={quickEmailVal}
            onChange={(e) => setQuickEmailVal(e.target.value)}
            leftIcon={Mail}
            autoFocus
          />

          <div className="p-3 bg-surface-50 rounded-xl border border-surface-200 text-[11px] text-surface-500 space-y-1">
            <p className="font-semibold text-surface-700">Connected Services:</p>
            <p>• <b>Forgot Password Recovery</b>: Password reset emails will be dispatched to this address.</p>
            <p>• <b>Sugarcane Crushing Notifications</b>: If Crushing Access is enabled, daily reports will be delivered here.</p>
            <p>• <b>Email Template Builder</b>: This profile will be available in the announcement recipient selector.</p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setQuickEmailModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={quickEmailLoading}>
              Save Email Address
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit User Modal */}
      <Modal
        isOpen={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? `Edit Account: @${editingUser.username}` : 'Create Employee Account'}
        subtitle="Configure role, identification, email contact, and department access."
      >
        <form onSubmit={handleSaveUser} className="space-y-4">
          <Input
            label="Username"
            placeholder="e.g. 2668 or john.doe"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            disabled={!!editingUser} // username cannot change
            autoFocus={!editingUser}
          />

          <Input
            label="Employee ID"
            placeholder="e.g. EMP-2668"
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
          />

          <Input
            label="Full Display Name"
            placeholder="e.g. Ramesh Patil"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
          />

          <Input
            label="Registered Email Address"
            type="email"
            placeholder="e.g. employee@rbpssk.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            leftIcon={Mail}
          />

          <Input
            label="Department"
            placeholder="e.g. Cane Accounting / Sugar Yard"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
          />

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-surface-700 uppercase tracking-wider mb-1.5">
                Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full text-xs font-semibold px-3 py-2.5 rounded-xl border border-surface-200 bg-surface-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
              >
                <option value="superadmin">Super Administrator (Full Admin Access)</option>
                <option value="admin">Administrator</option>
                <option value="employee">Standard Employee</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-surface-700 uppercase tracking-wider mb-1.5">
                Account Status
              </label>
              <select
                value={isActive ? 'active' : 'inactive'}
                onChange={(e) => setIsActive(e.target.value === 'active')}
                className="w-full text-xs font-semibold px-3 py-2.5 rounded-xl border border-surface-200 bg-surface-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
              >
                <option value="active">Active</option>
                <option value="inactive">Locked / Disabled</option>
              </select>
            </div>
          </div>

          {!editingUser && (
            <Input
              label="Initial Password"
              type="password"
              placeholder="Minimum 9 characters with upper, lower, number, symbol"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          )}

          <div className="p-3.5 rounded-2xl border border-surface-200 bg-surface-50/70">
            <label className="flex items-center gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={canAccessCrushing}
                onChange={(e) => setCanAccessCrushing(e.target.checked)}
                className="w-4 h-4 text-brand-600 rounded border-surface-300 focus:ring-brand-500 cursor-pointer"
              />
              <div>
                <span className="text-xs font-bold text-surface-900 flex items-center gap-1.5">
                  Sugarcane Crushing Analytics Access
                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                    Analytics
                  </span>
                </span>
                <p className="text-[10px] text-surface-500 mt-0.5">
                  Allow this user to access the /crushing page, analytics dashboard, and reports.
                </p>
              </div>
            </label>
          </div>

          {/* Biometric Attendance module commented out
          <div className="p-3.5 rounded-2xl border border-surface-200 bg-surface-50/70">
            <label className="flex items-center gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={canAccessAttendance}
                onChange={(e) => setCanAccessAttendance(e.target.checked)}
                className="w-4 h-4 text-brand-600 rounded border-surface-300 focus:ring-brand-500 cursor-pointer"
              />
              <div>
                <span className="text-xs font-bold text-surface-900 flex items-center gap-1.5">
                  Biometric Attendance Calendar Access
                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                    Bio-Sync
                  </span>
                </span>
                <p className="text-[10px] text-surface-500 mt-0.5">
                  Allow this user to view their own personal monthly biometric attendance calendar (/attendance).
                </p>
              </div>
            </label>
          </div>
          */}

          <div className="p-3.5 rounded-2xl border border-surface-200 bg-surface-50/70">
            <label className="flex items-center gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={canAccessTools}
                onChange={(e) => setCanAccessTools(e.target.checked)}
                className="w-4 h-4 text-amber-600 rounded border-surface-300 focus:ring-amber-500 cursor-pointer"
              />
              <div>
                <span className="text-xs font-bold text-surface-900 flex items-center gap-1.5">
                  Enterprise Tools Gateway Access
                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                    Utility
                  </span>
                </span>
                <p className="text-[10px] text-surface-500 mt-0.5">
                  Allow this user to access internal operations tools and utility gateway (http://192.168.1.91:8051/).
                </p>
              </div>
            </label>
          </div>

          <div className="p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/40 space-y-3">
            <label className="flex items-center gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={canAccessCentralPortal}
                onChange={(e) => setCanAccessCentralPortal(e.target.checked)}
                className="w-4 h-4 text-emerald-600 rounded border-surface-300 focus:ring-emerald-500 cursor-pointer"
              />
              <div>
                <span className="text-xs font-bold text-surface-900 flex items-center gap-1.5">
                  Central Portal Access (Multi-Division)
                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Divisions
                  </span>
                </span>
                <p className="text-[10px] text-surface-500 mt-0.5">
                  Allow viewing Sugar, Molasses, Cogeneration, Distillery &amp; Liquor dashboards (/central-portal).
                </p>
              </div>
            </label>

            <label className="flex items-center gap-3 cursor-pointer select-none pl-1">
              <input
                type="checkbox"
                checked={canUploadProduction}
                onChange={(e) => {
                  const val = e.target.checked;
                  setCanUploadProduction(val);
                  if (val) setCanAccessCentralPortal(true);
                }}
                className="w-4 h-4 text-emerald-600 rounded border-surface-300 focus:ring-emerald-500 cursor-pointer"
              />
              <div>
                <span className="text-xs font-bold text-surface-900">
                  Allow Bulk Excel Upload &amp; Manual Entry (canUploadProduction)
                </span>
                <p className="text-[10px] text-surface-500 mt-0.5">
                  Allows uploading Excel/CSV files and submitting production records.
                </p>
              </div>
            </label>

            <div className="pt-1">
              <label className="block text-[10px] font-bold text-surface-700 uppercase tracking-wider mb-1">
                Restrict Uploader to Factory Unit (Optional)
              </label>
              <select
                value={assignedUnit}
                onChange={(e) => setAssignedUnit(e.target.value)}
                className="w-full text-xs font-semibold px-3 py-2 rounded-xl border border-surface-200 bg-white focus:outline-none"
              >
                <option value="">All Factory Units (Unrestricted)</option>
                <option value="Unit 1">Unit 1 Only</option>
                <option value="Unit 2">Unit 2 Only</option>
                <option value="Unit 3">Unit 3 Only</option>
                <option value="Unit 4">Unit 4 Only</option>
              </select>
            </div>

            <div className="pt-1">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[10px] font-bold text-surface-700 uppercase tracking-wider">
                  Restrict to Production Streams (Optional — empty = All Streams)
                </label>
                {assignedStreams.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setAssignedStreams([])}
                    className="text-[10px] font-bold text-rose-600 hover:underline"
                  >
                    Clear (All)
                  </button>
                )}
              </div>
              <p className="text-[10px] text-surface-500 mb-2">
                Use this to assign Admin 1 to Sugar/Molasses and Admin 2 to Ethanol only. SuperAdmin is always unrestricted.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {STREAM_SCOPE_OPTIONS.map((opt) => {
                  const selected = assignedStreams.includes(opt.key);
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => toggleAssignedStream(opt.key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                        selected
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-surface-700 border-surface-200 hover:bg-surface-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setUserModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingUser ? 'Save Changes' : 'Create Account'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        isOpen={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title={`Reset Password: ${resetTargetUser?.username}`}
        subtitle="Set a new compliant password for this employee account."
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <Input
            label="New Password"
            type="password"
            placeholder="At least 9 characters with complexity"
            value={resetPasswordVal}
            onChange={(e) => setResetPasswordVal(e.target.value)}
            required
            autoFocus
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setResetModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={resetLoading}>
              Confirm Password Reset
            </Button>
          </div>
        </form>
      </Modal>

      <UserAccessDrawer
        user={accessDrawerUser}
        onClose={() => setAccessDrawerUser(null)}
        onSaved={fetchUsers}
      />
    </div>
  );
}
