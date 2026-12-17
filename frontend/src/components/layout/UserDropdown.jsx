import React, { useState, useRef, useEffect } from 'react';
import {
  User,
  KeyRound,
  ShieldAlert,
  MonitorSmartphone,
  LogOut,
  ChevronDown,
  Download,
  Check,
  QrCode,
  Mail,
  Building2,
  ShieldCheck
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { api } from '../../services/api';
import { useNavigate } from 'react-router-dom';

export function UserDropdown() {
  const { user, logout, checkAuth, updateUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Profile Modal state
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileEmail, setProfileEmail] = useState('');
  const [profileDisplayName, setProfileDisplayName] = useState('');
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');

  // Modals state
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdLoading, setPwdLoading] = useState(false);
  const [pwdError, setPwdError] = useState('');

  // MFA Modal state
  const [mfaModalOpen, setMfaModalOpen] = useState(false);
  const [mfaSetupData, setMfaSetupData] = useState(null);
  const [mfaVerifyCode, setMfaVerifyCode] = useState('');
  const [mfaLoading, setMfaLoading] = useState(false);

  // Sessions Modal state
  const [sessionsModalOpen, setSessionsModalOpen] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleOpenProfile = () => {
    setIsOpen(false);
    setProfileEmail(user?.email || '');
    setProfileDisplayName(user?.displayName || '');
    setProfileError('');
    setProfileModalOpen(true);
  };

  const handleProfileUpdate = async (e) => {
    e.preventDefault();
    setProfileLoading(true);
    setProfileError('');
    try {
      const res = await api.put('/api/auth/profile', {
        email: profileEmail ? profileEmail.trim() : null,
        displayName: profileDisplayName ? profileDisplayName.trim() : user?.displayName
      });
      if (updateUser && res.user) {
        updateUser(res.user);
      }
      showToast('Profile and registered email updated successfully!', 'success');
      setProfileModalOpen(false);
    } catch (err) {
      setProfileError(err.message || 'Failed to update profile');
    } finally {
      setProfileLoading(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setPwdError('New passwords do not match');
      return;
    }
    setPwdLoading(true);
    setPwdError('');
    try {
      await api.post('/api/auth/change-password', {
        currentPassword,
        newPassword
      });
      showToast('Password changed successfully!', 'success');
      setPwdModalOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPwdError(err.message || 'Failed to change password');
    } finally {
      setPwdLoading(false);
    }
  };

  const handleOpenMfa = async () => {
    setIsOpen(false);
    setMfaModalOpen(true);
    setMfaLoading(true);
    try {
      const data = await api.post('/api/auth/mfa/enroll');
      setMfaSetupData(data);
    } catch (err) {
      showToast(err.message || 'Failed to initiate MFA setup', 'error');
      setMfaModalOpen(false);
    } finally {
      setMfaLoading(false);
    }
  };

  const handleConfirmMfaEnrollment = async (e) => {
    e.preventDefault();
    if (!mfaVerifyCode) return;
    setMfaLoading(true);
    try {
      await api.post('/api/auth/mfa/confirm', { token: mfaVerifyCode });
      showToast('MFA Authenticator successfully enabled on your account!', 'success');
      setMfaModalOpen(false);
      setMfaVerifyCode('');
      checkAuth();
    } catch (err) {
      showToast(err.message || 'Verification failed. Code may be invalid or expired.', 'error');
    } finally {
      setMfaLoading(false);
    }
  };

  const handleOpenSessions = async () => {
    setIsOpen(false);
    setSessionsModalOpen(true);
    setSessionsLoading(true);
    try {
      const data = await api.get('/api/auth/sessions');
      setSessions(data.sessions || []);
    } catch (err) {
      showToast('Failed to fetch active sessions', 'error');
    } finally {
      setSessionsLoading(false);
    }
  };

  const handleRevokeOtherSessions = async () => {
    try {
      await api.post('/api/auth/sessions/revoke-others');
      showToast('All other active sessions revoked.', 'success');
      handleOpenSessions();
    } catch (err) {
      showToast('Failed to revoke sessions', 'error');
    }
  };

  const userInitials = (user?.displayName || user?.username || 'U')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2.5 p-1.5 pl-2 rounded-2xl hover:bg-surface-100 transition-colors border border-transparent hover:border-surface-200"
      >
        <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-brand-600 to-rose-400 text-white flex items-center justify-center font-bold text-xs shadow-soft-sm">
          {userInitials}
        </div>
        <div className="hidden sm:block text-left">
          <p className="text-xs font-bold text-surface-900 leading-tight truncate max-w-[120px]">
            {user?.displayName || user?.username}
          </p>
          <p className="text-[10px] text-surface-400">
            {user?.role === 'superadmin' ? 'Super Administrator' : user?.role === 'admin' ? 'Administrator' : 'Employee'}
          </p>
        </div>
        <ChevronDown className="w-4 h-4 text-surface-400" />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white shadow-soft-lg border border-surface-200 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="px-4 py-3 border-b border-surface-100 bg-surface-50/50 rounded-t-2xl">
            <p className="text-xs font-bold text-surface-900 truncate">{user?.displayName || user?.username}</p>
            <p className="text-[11px] text-surface-500 truncate">{user?.department || 'RBPSSK Enterprise'}</p>
            <p className="text-[10px] font-mono text-surface-400 mt-0.5">ID: {user?.employeeId || user?.id}</p>
          </div>

          <div className="py-1">
            <button
              onClick={handleOpenProfile}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-surface-700 hover:bg-surface-100 transition-colors"
            >
              <User className="w-4 h-4 text-surface-400" />
              <span>My Profile & Contact</span>
            </button>

            <button
              onClick={() => {
                setIsOpen(false);
                setPwdModalOpen(true);
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-surface-700 hover:bg-surface-100 transition-colors"
            >
              <KeyRound className="w-4 h-4 text-surface-400" />
              <span>Change Password</span>
            </button>

            <button
              onClick={handleOpenMfa}
              className="w-full flex items-center justify-between px-4 py-2 text-xs text-surface-700 hover:bg-surface-100 transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-4 h-4 text-surface-400" />
                <span>MFA Authenticator</span>
              </div>
              <span
                className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                  user?.mfaEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-surface-200 text-surface-600'
                }`}
              >
                {user?.mfaEnabled ? 'Active' : 'Off'}
              </span>
            </button>

            <button
              onClick={handleOpenSessions}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-surface-700 hover:bg-surface-100 transition-colors"
            >
              <MonitorSmartphone className="w-4 h-4 text-surface-400" />
              <span>Active Sessions</span>
            </button>

            <button
              onClick={() => {
                setIsOpen(false);
                navigate('/ext');
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-surface-700 hover:bg-surface-100 transition-colors"
            >
              <Download className="w-4 h-4 text-surface-400" />
              <span>Chrome Extension</span>
            </button>
          </div>

          <div className="border-t border-surface-100 pt-1">
            <button
              onClick={() => {
                setIsOpen(false);
                logout();
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-rose-600 hover:bg-rose-50 transition-colors font-semibold"
            >
              <LogOut className="w-4 h-4 text-rose-500" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}

      {/* Password Change Modal */}
      <Modal
        isOpen={pwdModalOpen}
        onClose={() => setPwdModalOpen(false)}
        title="Change Your Password"
        subtitle="Password must be at least 9 characters with upper, lower, number, and special symbols."
      >
        <form onSubmit={handlePasswordChange} className="space-y-4">
          {pwdError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {pwdError}
            </div>
          )}
          <Input
            label="Current Password"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
          <Input
            label="New Password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            autoComplete="new-password"
          />
          <Input
            label="Confirm New Password"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            autoComplete="new-password"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setPwdModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={pwdLoading}>
              Update Password
            </Button>
          </div>
        </form>
      </Modal>

      {/* MFA Authenticator Setup Modal */}
      <Modal
        isOpen={mfaModalOpen}
        onClose={() => setMfaModalOpen(false)}
        title="MFA Authenticator Setup"
        subtitle="Scan QR code using Google Authenticator, Microsoft Authenticator, or 1Password."
      >
        {mfaLoading && !mfaSetupData ? (
          <div className="py-8 text-center text-xs text-surface-500">Preparing QR Code...</div>
        ) : mfaSetupData ? (
          <form onSubmit={handleConfirmMfaEnrollment} className="space-y-4">
            <div className="flex flex-col items-center justify-center p-4 bg-surface-50 rounded-2xl border border-surface-200">
              {mfaSetupData.qrCode ? (
                <img src={mfaSetupData.qrCode} alt="MFA QR Code" className="w-48 h-48 rounded-xl bg-white p-2 shadow-sm" />
              ) : (
                <div className="w-48 h-48 flex items-center justify-center bg-white rounded-xl">
                  <QrCode className="w-16 h-16 text-surface-400" />
                </div>
              )}
              <div className="mt-3 text-center">
                <p className="text-[11px] font-semibold text-surface-500">Manual Entry Secret Key:</p>
                <code className="text-xs font-mono font-bold text-brand-700 select-all bg-white px-2 py-0.5 rounded border border-surface-200">
                  {mfaSetupData.secret}
                </code>
              </div>
            </div>

            <Input
              label="6-Digit Verification Code"
              placeholder="e.g. 123456"
              maxLength={6}
              value={mfaVerifyCode}
              onChange={(e) => setMfaVerifyCode(e.target.value)}
              required
              autoFocus
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setMfaModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={mfaLoading}>
                Enable 2FA
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Active Sessions Modal */}
      <Modal
        isOpen={sessionsModalOpen}
        onClose={() => setSessionsModalOpen(false)}
        title="Active Login Sessions"
        subtitle="Manage browsers and devices currently signed into your account."
        maxWidth="max-w-lg"
      >
        <div className="space-y-3">
          {sessionsLoading ? (
            <div className="py-8 text-center text-xs text-surface-400">Loading active sessions...</div>
          ) : sessions.length === 0 ? (
            <div className="py-8 text-center text-xs text-surface-400">No session details available.</div>
          ) : (
            sessions.map((s, idx) => (
              <div key={idx} className="p-3.5 rounded-xl border border-surface-200 bg-surface-50 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-surface-900">{s.userAgent || 'Web Browser'}</p>
                  <p className="text-[11px] text-surface-500">IP: {s.ip} • Last active: {new Date(s.lastActiveAt).toLocaleTimeString()}</p>
                </div>
                {s.isCurrent && (
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full">
                    Current Device
                  </span>
                )}
              </div>
            ))
          )}

          <div className="flex justify-between items-center pt-4 border-t border-surface-100">
            <Button variant="danger" size="sm" onClick={handleRevokeOtherSessions}>
              Revoke Other Devices
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setSessionsModalOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>

      {/* My Profile Modal */}
      <Modal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        title="My Employee Profile & Contact"
        subtitle="View and update your display name, registered contact email, and module privileges."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleProfileUpdate} className="space-y-4">
          {profileError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-xl font-medium">
              {profileError}
            </div>
          )}

          {/* User Header Summary Card */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-tr from-surface-50 to-surface-100/80 border border-surface-200 flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-brand-600 to-rose-400 text-white flex items-center justify-center font-bold text-sm shadow-soft-sm flex-shrink-0">
              {(user?.displayName || user?.username || 'U').substring(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-surface-900 truncate">{user?.displayName || user?.username}</p>
              <p className="text-[11px] text-surface-500 font-medium">@{user?.username} • ID: {user?.employeeId || 'N/A'}</p>
              <div className="flex items-center gap-1.5 mt-1">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-brand-50 text-brand-700 border border-brand-200 uppercase tracking-wide">
                  {user?.role === 'superadmin' ? 'Super Administrator' : user?.role === 'admin' ? 'Administrator' : 'Employee'}
                </span>
                <span className="text-[10px] text-surface-500 font-medium">
                  {user?.department || 'RBPSSK'}
                </span>
              </div>
            </div>
          </div>

          <Input
            label="Full Display Name"
            placeholder="Your official full name"
            value={profileDisplayName}
            onChange={(e) => setProfileDisplayName(e.target.value)}
            required
            leftIcon={User}
          />

          <Input
            label="Registered Contact Email Address"
            type="email"
            placeholder="e.g. employee@rbpssk.com"
            value={profileEmail}
            onChange={(e) => setProfileEmail(e.target.value)}
            leftIcon={Mail}
          />

          {/* Connected Services Note */}
          <div className="p-3 rounded-xl bg-surface-50 border border-surface-200 text-[11px] text-surface-500 space-y-1">
            <p className="font-semibold text-surface-700">Email Integrations:</p>
            <p>• <b>Password Recovery</b>: Used to send secure reset codes if you forget your password.</p>
            <p>• <b>Crushing Daily Reports</b>: Used if you have Sugarcane Crushing access (/admin/notifications).</p>
            <p>• <b>Portal Announcements</b>: Receives important announcements from the administrator.</p>
          </div>

          {/* Module Privileges Card */}
          <div className="space-y-2 pt-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-surface-500">
              Module Access Permissions
            </label>
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 rounded-xl border border-surface-200 bg-surface-50">
                <p className="text-[10px] font-bold text-surface-700">Sugarcane Crushing</p>
                <span
                  className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-md mt-1 ${
                    user?.canAccessCrushing || user?.username === '2668' || user?.role === 'superadmin'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-surface-200 text-surface-600'
                  }`}
                >
                  {user?.canAccessCrushing || user?.username === '2668' || user?.role === 'superadmin'
                    ? 'Authorized'
                    : 'Locked'}
                </span>
              </div>

              {/* Biometric Attendance module commented out
              <div className="p-2.5 rounded-xl border border-surface-200 bg-surface-50">
                <p className="text-[10px] font-bold text-surface-700">Biometric Attendance</p>
                <span
                  className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-md mt-1 ${
                    user?.canAccessAttendance || user?.username === '2668' || user?.role === 'admin' || user?.role === 'superadmin'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-surface-200 text-surface-600'
                  }`}
                >
                  {user?.canAccessAttendance || user?.username === '2668' || user?.role === 'admin' || user?.role === 'superadmin'
                    ? 'Authorized'
                    : 'Locked'}
                </span>
              </div>
              */}

              <div className="p-2.5 rounded-xl border border-surface-200 bg-surface-50">
                <p className="text-[10px] font-bold text-surface-700">Enterprise Tools</p>
                <span
                  className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-md mt-1 ${
                    user?.canAccessTools || user?.username === '2668' || user?.role === 'superadmin'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-surface-200 text-surface-600'
                  }`}
                >
                  {user?.canAccessTools || user?.username === '2668' || user?.role === 'superadmin'
                    ? 'Authorized'
                    : 'Locked'}
                </span>
              </div>

              <div className="p-2.5 rounded-xl border border-surface-200 bg-surface-50">
                <p className="text-[10px] font-bold text-surface-700">Central Portal</p>
                <span
                  className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-md mt-1 ${
                    user?.canAccessCentralPortal || user?.username === '2668' || user?.role === 'admin' || user?.role === 'superadmin'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-surface-200 text-surface-600'
                  }`}
                >
                  {user?.canAccessCentralPortal || user?.username === '2668' || user?.role === 'admin' || user?.role === 'superadmin'
                    ? 'Authorized'
                    : 'Locked'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-surface-100">
            <Button variant="secondary" onClick={() => setProfileModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={profileLoading}>
              Save Profile
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
