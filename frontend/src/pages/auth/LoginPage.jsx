import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Eye, EyeOff, Lock, User, AlertCircle, ArrowRight, ShieldCheck, Download, Mail, KeyRound, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Modal } from '../../components/common/Modal';
import { api } from '../../services/api';

export function LoginPage() {
  const { login, verifyMfa, mfaPending, cancelMfa } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // MFA verification state
  const [mfaCode, setMfaCode] = useState('');
  const [mfaLoading, setMfaLoading] = useState(false);
  const [mfaError, setMfaError] = useState('');
  const [isRecoveryCode, setIsRecoveryCode] = useState(false);

  // Forgot / Reset Password state
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');
  const [resetMode, setResetMode] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState('');

  // Restore remembered username from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('rbpssk_remembered_username');
    if (saved) {
      setUsername(saved);
      setRememberMe(true);
    }

    // Auto-open reset modal if ?resetToken= is provided in URL
    const tokenFromUrl = searchParams.get('resetToken');
    if (tokenFromUrl) {
      setResetToken(tokenFromUrl);
      setResetMode(true);
      setForgotModalOpen(true);
    }
  }, [searchParams]);

  const getReturnTarget = () => {
    return '/dashboard';
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (rememberMe) {
        localStorage.setItem('rbpssk_remembered_username', username);
      } else {
        localStorage.removeItem('rbpssk_remembered_username');
      }

      const res = await login(username, password, rememberMe);
      if (!res.mfaRequired) {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Invalid username or password');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyMfa = async (e) => {
    e.preventDefault();
    setMfaError('');
    setMfaLoading(true);

    try {
      await verifyMfa(mfaCode, isRecoveryCode);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setMfaError(err.message || 'Verification failed. Code may be invalid or expired.');
    } finally {
      setMfaLoading(false);
    }
  };

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setForgotError('');
    setForgotSuccess('');
    setForgotLoading(true);

    try {
      const res = await api.post('/api/auth/forgot-password', {
        identifier: forgotIdentifier
      });
      setForgotSuccess(res.message || 'Password reset instructions have been sent to your registered email.');
      if (res.resetToken) {
        setResetToken(res.resetToken);
      }
    } catch (err) {
      setForgotError(err.message || 'Failed to request password reset. Please try again.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handlePerformReset = async (e) => {
    e.preventDefault();
    setResetError('');
    setResetSuccess('');

    if (resetPassword !== resetConfirmPassword) {
      setResetError('Passwords do not match. Please ensure both passwords match.');
      return;
    }

    if (resetPassword.length < 8) {
      setResetError('Password must be at least 8 characters long.');
      return;
    }

    setResetLoading(true);
    try {
      const res = await api.post('/api/auth/reset-password', {
        token: resetToken,
        newPassword: resetPassword
      });
      setResetSuccess(res.message || 'Password successfully updated! You can now sign in.');
      if (res.username) {
        setUsername(res.username);
      }
      setTimeout(() => {
        setForgotModalOpen(false);
        setResetMode(false);
        setResetPassword('');
        setResetConfirmPassword('');
        setResetToken('');
        setPassword('');
      }, 2000);
    } catch (err) {
      setResetError(err.message || 'Failed to reset password. Please check token validity.');
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-50 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 relative overflow-x-clip">
      {/* Decorative gradient blur background */}
      <div className="absolute top-0 -left-4 w-96 h-96 bg-brand-100/50 rounded-full blur-3xl -z-10 pointer-events-none" />
      <div className="absolute bottom-0 -right-4 w-96 h-96 bg-rose-100/40 rounded-full blur-3xl -z-10 pointer-events-none" />

      <div className="mx-auto w-full max-w-[min(92vw,28rem)] text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white shadow-soft-md border border-surface-200/80 mb-4 p-2.5">
          <img src="/logo.png" alt="RBPSSK Logo" className="w-full h-full object-contain" />
        </div>
        <h2 className="text-[clamp(1.5rem,2.4vw,1.875rem)] font-extrabold text-surface-900 tracking-tight">
          Centralized Portal
        </h2>
        <p className="mt-1.5 text-xs sm:text-sm text-surface-500 font-medium">
          One secure workspace for all enterprise web applications
        </p>
      </div>

      <div className="mt-8 mx-auto w-full max-w-[min(92vw,28rem)]">
        <div className="bg-white py-8 px-6 sm:px-8 shadow-card-hover rounded-3xl border border-surface-200/80">
          {error && (
            <div className="mb-5 flex items-start gap-3 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-medium animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <div className="leading-relaxed">{error}</div>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <Input
              label="Username or Employee ID"
              placeholder="e.g. 2668 or admin"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoFocus
              leftIcon={User}
              autoComplete="username"
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              leftIcon={Lock}
              rightIcon={showPassword ? EyeOff : Eye}
              onRightIconClick={() => setShowPassword(!showPassword)}
              autoComplete="current-password"
            />

            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-surface-300 text-brand-600 focus:ring-brand-500 w-4 h-4 cursor-pointer"
                />
                <span className="text-xs text-surface-600 font-medium">Remember on this device</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setForgotModalOpen(true);
                  setForgotError('');
                  setForgotSuccess('');
                  setResetError('');
                  setResetSuccess('');
                  if (username) setForgotIdentifier(username);
                }}
                className="text-xs font-semibold text-brand-600 hover:text-brand-700 hover:underline transition-colors"
              >
                Forgot password?
              </button>
            </div>

            <Button
              type="submit"
              loading={loading}
              className="w-full mt-2 font-semibold shadow-soft-md"
              size="lg"
            >
              <span>Sign In to Workspace</span>
              <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>
          </form>

          {/* Extension Download Banner */}
          <div className="mt-6 pt-6 border-t border-surface-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-brand-600" />
              <span className="text-xs text-surface-500 font-medium">Auto-Fill Extension</span>
            </div>
            <Link
              to="/ext"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .ZIP</span>
            </Link>
          </div>
        </div>

        {/* Security Notice */}
        <p className="mt-6 text-center text-[11px] text-surface-400">
          Protected by Argon2id, AES-256-GCM Vault & HMAC-Chained Audit Security.
        </p>
      </div>

      {/* MFA Authenticator Verification Modal */}
      <Modal
        isOpen={mfaPending}
        onClose={cancelMfa}
        title="Two-Factor Authentication (MFA)"
        subtitle="Open your authenticator app to get your 6-digit one-time code."
      >
        <form onSubmit={handleVerifyMfa} className="space-y-4">
          {mfaError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-xl font-medium">
              {mfaError}
            </div>
          )}

          <Input
            label={isRecoveryCode ? 'Single-Use Recovery Code' : '6-Digit TOTP Code'}
            placeholder={isRecoveryCode ? 'e.g. REC-XXXX-XXXX' : 'e.g. 123456'}
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            maxLength={isRecoveryCode ? 24 : 6}
            required
            autoFocus
          />

          <div className="text-right">
            <button
              type="button"
              onClick={() => {
                setIsRecoveryCode(!isRecoveryCode);
                setMfaCode('');
                setMfaError('');
              }}
              className="text-xs text-brand-600 hover:underline font-medium"
            >
              {isRecoveryCode ? 'Use 6-digit Authenticator code instead' : 'Use a backup recovery code'}
            </button>
          </div>

          <div className="flex justify-between items-center pt-2">
            <Button variant="secondary" onClick={cancelMfa}>
              Cancel
            </Button>
            <Button type="submit" loading={mfaLoading}>
              Verify & Enter
            </Button>
          </div>
        </form>
      </Modal>

      {/* Forgot / Reset Password Modal */}
      <Modal
        isOpen={forgotModalOpen}
        onClose={() => setForgotModalOpen(false)}
        title={resetMode ? 'Set New Account Password' : 'Reset Portal Password'}
        subtitle={
          resetMode
            ? 'Enter your single-use reset token and choose a new secure password.'
            : 'Enter your username or registered email address to receive password reset instructions.'
        }
      >
        {!resetMode ? (
          <form onSubmit={handleRequestReset} className="space-y-4">
            {forgotError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-xl font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <span>{forgotError}</span>
              </div>
            )}

            {forgotSuccess && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 rounded-xl font-medium flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p>{forgotSuccess}</p>
                  <p className="text-[11px] text-emerald-700">Check your email inbox or spam folder for the secure reset link.</p>
                </div>
              </div>
            )}

            <Input
              label="Username or Registered Email"
              placeholder="e.g. 2668 or user@rbpssk.com"
              value={forgotIdentifier}
              onChange={(e) => setForgotIdentifier(e.target.value)}
              required
              autoFocus
              leftIcon={Mail}
            />

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setResetMode(true);
                  setResetError('');
                }}
                className="text-xs font-semibold text-brand-600 hover:underline"
              >
                Already have a reset token / code?
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                type="button"
                onClick={() => setForgotModalOpen(false)}
              >
                Close
              </Button>
              <Button type="submit" loading={forgotLoading}>
                <span>Send Reset Email</span>
                <Mail className="w-4 h-4 ml-1.5" />
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handlePerformReset} className="space-y-4">
            {resetError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-700 rounded-xl font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <span>{resetError}</span>
              </div>
            )}

            {resetSuccess && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 rounded-xl font-medium flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>{resetSuccess}</span>
              </div>
            )}

            <Input
              label="Reset Token (64-character token or code from email)"
              placeholder="Paste the reset token here"
              value={resetToken}
              onChange={(e) => setResetToken(e.target.value)}
              required
              leftIcon={KeyRound}
              autoFocus={!resetToken}
            />

            <Input
              label="New Password"
              type={showResetPassword ? 'text' : 'password'}
              placeholder="Minimum 8 characters (letters + numbers)"
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              required
              leftIcon={Lock}
              rightIcon={showResetPassword ? EyeOff : Eye}
              onRightIconClick={() => setShowResetPassword(!showResetPassword)}
            />

            <Input
              label="Confirm New Password"
              type={showResetPassword ? 'text' : 'password'}
              placeholder="Re-enter your new password"
              value={resetConfirmPassword}
              onChange={(e) => setResetConfirmPassword(e.target.value)}
              required
              leftIcon={Lock}
            />

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setResetMode(false);
                  setForgotError('');
                }}
                className="text-xs font-semibold text-surface-500 hover:text-surface-700 hover:underline"
              >
                ← Back to request reset email
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                type="button"
                onClick={() => setForgotModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={resetLoading}>
                <span>Update Password</span>
                <KeyRound className="w-4 h-4 ml-1.5" />
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
