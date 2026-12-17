import React, { useState } from 'react';
import { ShieldCheck, Lock, Eye, EyeOff } from 'lucide-react';
import { useVault } from '../../context/VaultContext';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { Input } from '../common/Input';

export function ReauthModal() {
  const { reauthModalOpen, reauthLoading, reauthError, submitReauth, closeReauthModal } = useVault();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    submitReauth(password);
  };

  return (
    <Modal
      isOpen={reauthModalOpen}
      onClose={closeReauthModal}
      title="Security Re-Authentication Required"
      subtitle="To protect sensitive portal credentials, verify your account password. Unlocks vault for 5 minutes."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-3 p-3.5 bg-brand-50/70 border border-brand-200 rounded-xl">
          <ShieldCheck className="w-6 h-6 text-brand-600 flex-shrink-0" />
          <p className="text-xs text-brand-900 leading-relaxed">
            All stored passwords are encrypted using <strong>AES-256-GCM</strong>. Verification ensures only you can view or copy credentials.
          </p>
        </div>

        {reauthError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
            {reauthError}
          </div>
        )}

        <Input
          label="Your Account Password"
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter your current password"
          required
          autoFocus
          leftIcon={Lock}
          rightIcon={showPassword ? EyeOff : Eye}
          onRightIconClick={() => setShowPassword(!showPassword)}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={closeReauthModal}>
            Cancel
          </Button>
          <Button type="submit" loading={reauthLoading}>
            Unlock Vault
          </Button>
        </div>
      </form>
    </Modal>
  );
}
