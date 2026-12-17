import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, Copy, Check, Lock, Save, KeyRound } from 'lucide-react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { useVault } from '../../context/VaultContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';

export function CredentialModal({ portal, isOpen, onClose }) {
  const { requestVaultAccess, isVaultUnlocked } = useVault();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [revealedPassword, setRevealedPassword] = useState(null);
  const [isRevealed, setIsRevealed] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  // Fetch credential record on modal open
  useEffect(() => {
    if (!isOpen || !portal) return;
    setLoading(true);
    setIsRevealed(false);
    setRevealedPassword(null);
    api
      .get(`/api/vault/credentials/${portal.id}`)
      .then((data) => {
        setUsername(data.username || '');
        setPassword('');
      })
      .catch(() => {
        setUsername('');
        setPassword('');
      })
      .finally(() => setLoading(false));
  }, [isOpen, portal]);

  const handleRevealPassword = () => {
    if (isRevealed) {
      setIsRevealed(false);
      return;
    }

    requestVaultAccess(async () => {
      try {
        const data = await api.get(`/api/vault/reveal/${portal.id}`);
        setRevealedPassword(data.password || '');
        setIsRevealed(true);
      } catch (err) {
        showToast(err.message || 'Failed to reveal password', 'error');
      }
    });
  };

  const handleCopyPassword = () => {
    requestVaultAccess(async () => {
      try {
        let textToCopy = revealedPassword;
        if (!textToCopy) {
          const data = await api.get(`/api/vault/reveal/${portal.id}`);
          textToCopy = data.password;
          setRevealedPassword(data.password);
        }
        await navigator.clipboard.writeText(textToCopy);
        setIsCopied(true);
        showToast('Password copied to clipboard safely!', 'success');
        setTimeout(() => setIsCopied(false), 2000);
      } catch (err) {
        showToast('Failed to copy password', 'error');
      }
    });
  };

  const handleSaveCredentials = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post(`/api/vault/credentials/${portal.id}`, {
        username,
        password: password || undefined, // only update password if provided
      });
      showToast('Vault credentials updated securely.', 'success');
      onClose();
    } catch (err) {
      showToast(err.message || 'Failed to save credentials', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!portal) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Credentials Vault: ${portal.name}`}
      subtitle="Encrypted with AES-256-GCM. Passwords remain masked until authorized."
      maxWidth="max-w-md"
    >
      {loading ? (
        <div className="py-8 text-center text-xs text-surface-400">Retrieving encrypted vault metadata...</div>
      ) : (
        <form onSubmit={handleSaveCredentials} className="space-y-4">
          <Input
            label="Portal Login Username / ID"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. employee.name or ID"
            required
          />

          <div>
            <label className="block text-xs font-semibold text-surface-700 uppercase tracking-wider mb-1.5">
              Portal Password
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type={isRevealed ? 'text' : 'password'}
                  readOnly={!password}
                  value={isRevealed ? revealedPassword : (password || '••••••••••••')}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={revealedPassword ? '' : 'Enter new password to update'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 bg-surface-50 text-sm font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>

              <button
                type="button"
                onClick={handleRevealPassword}
                className="p-2.5 rounded-xl border border-surface-200 bg-white hover:bg-surface-100 text-surface-600 transition-colors"
                title={isRevealed ? 'Hide Password' : 'Reveal Password (requires re-auth)'}
              >
                {isRevealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={handleCopyPassword}
                className="p-2.5 rounded-xl border border-surface-200 bg-white hover:bg-surface-100 text-surface-600 transition-colors"
                title="Copy Password safely"
              >
                {isCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <p className="mt-1 text-[11px] text-surface-400">
              {password ? 'New password ready to save.' : 'Leave as dots to retain existing password.'}
            </p>
          </div>

          <div className="flex justify-between items-center pt-3 border-t border-surface-100">
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" loading={saving} icon={Save}>
              Save Changes
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
