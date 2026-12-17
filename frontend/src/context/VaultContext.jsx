import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { useToast } from './ToastContext';

const VaultContext = createContext(null);

const VAULT_REAUTH_DURATION = 5 * 60 * 1000; // 5 minutes in milliseconds

export function VaultProvider({ children }) {
  const [vaultActiveUntil, setVaultActiveUntil] = useState(0);
  const [reauthModalOpen, setReauthModalOpen] = useState(false);
  const [pendingCallback, setPendingCallback] = useState(null);
  const [reauthLoading, setReauthLoading] = useState(false);
  const [reauthError, setReauthError] = useState('');
  const { showToast } = useToast();

  const isVaultUnlocked = vaultActiveUntil > Date.now();

  // Tick timer to update re-auth countdown
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!isVaultUnlocked) return;
    const interval = setInterval(() => {
      if (Date.now() >= vaultActiveUntil) {
        setVaultActiveUntil(0);
        showToast('Vault lock engaged: Re-authentication expired.', 'info');
      } else {
        setTick((t) => t + 1);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isVaultUnlocked, vaultActiveUntil, showToast]);

  const unlockVault = (durationMs = VAULT_REAUTH_DURATION) => {
    setVaultActiveUntil(Date.now() + durationMs);
  };

  const lockVault = () => {
    setVaultActiveUntil(0);
    showToast('Vault locked securely.', 'info');
  };

  const requestVaultAccess = useCallback((onSuccess) => {
    if (Date.now() < vaultActiveUntil) {
      if (onSuccess) onSuccess();
      return;
    }
    setPendingCallback(() => onSuccess);
    setReauthError('');
    setReauthModalOpen(true);
  }, [vaultActiveUntil]);

  const submitReauth = async (password) => {
    if (!password) {
      setReauthError('Password is required');
      return;
    }
    setReauthLoading(true);
    setReauthError('');
    try {
      await api.post('/api/vault/reauth', { password });
      unlockVault();
      setReauthModalOpen(false);
      showToast('Identity verified. Vault unlocked for 5 minutes.', 'success');
      if (pendingCallback) {
        pendingCallback();
        setPendingCallback(null);
      }
    } catch (err) {
      setReauthError(err.message || 'Verification failed. Incorrect password.');
    } finally {
      setReauthLoading(false);
    }
  };

  const closeReauthModal = () => {
    setReauthModalOpen(false);
    setPendingCallback(null);
    setReauthError('');
  };

  const remainingSeconds = Math.max(0, Math.floor((vaultActiveUntil - Date.now()) / 1000));

  return (
    <VaultContext.Provider
      value={{
        isVaultUnlocked,
        remainingSeconds,
        unlockVault,
        lockVault,
        requestVaultAccess,
        reauthModalOpen,
        reauthLoading,
        reauthError,
        submitReauth,
        closeReauthModal
      }}
    >
      {children}
    </VaultContext.Provider>
  );
}

export function useVault() {
  const context = useContext(VaultContext);
  if (!context) {
    throw new Error('useVault must be used within a VaultProvider');
  }
  return context;
}
