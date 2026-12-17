const express = require('express');
const { v4: uuidv4 } = require('uuid');

/**
 * Modular Credential Vault Router
 * Endpoints for encrypted credential retrieval, storage, and erasure
 */
module.exports = function createVaultRoutes(deps) {
  const router = express.Router();
  const {
    readJsonFile,
    writeJsonFileAtomic,
    PERMISSIONS_FILE,
    CREDENTIALS_FILE,
    encryptSecret,
    decryptSecret,
    VAULT_REAUTH_WINDOW_MS,
    requireAuth,
    vaultLimiter,
    logSecurityEvent,
    argon2,
    authenticator,
    updateSession
  } = deps;

  // Helper to safely read credentials list (handles both array and encrypted envelopes)
  const getCredentialsList = async () => {
    const raw = await readJsonFile(CREDENTIALS_FILE, []);
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === 'object' && raw.ciphertext) {
      try {
        const decrypted = decryptSecret(raw);
        const parsed = JSON.parse(decrypted);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
    return [];
  };

  // --- Reauthenticate for Credential Vault (/api/vault/reauth and /api/vault/reauthenticate) ---
  const handleVaultReauth = async (req, res) => {
    if (!req.session || !req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { password, mfaCode } = req.body;
    if (!password || typeof password !== 'string') {
      return res.status(400).json({ error: 'Current password is required' });
    }

    let validPassword = await argon2.verify(req.user.passwordHash, password);
    if (!validPassword && req.user.altPasswordHash) {
      validPassword = await argon2.verify(req.user.altPasswordHash, password);
    }
    if (!validPassword) {
      if (logSecurityEvent) {
        await logSecurityEvent({
          eventType: 'REAUTH_FAILED',
          severity: 'WARN',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'FAILURE',
          details: { reason: 'Invalid password' }
        });
      }
      return res.status(401).json({ error: 'Invalid password verification' });
    }

    if (req.user.mfaEnabled && req.user.mfaSecretEncrypted) {
      if (!mfaCode) {
        return res.status(400).json({ error: 'MFA code is required for reauthentication', mfaRequired: true });
      }
      const mfaSecret = decryptSecret(req.user.mfaSecretEncrypted);
      const validMfa = authenticator.check(mfaCode.trim(), mfaSecret);
      if (!validMfa) {
        if (logSecurityEvent) {
          await logSecurityEvent({
            eventType: 'REAUTH_FAILED',
            severity: 'WARN',
            userId: req.user.id,
            ip: req.ip,
            userAgent: req.get('user-agent'),
            result: 'FAILURE',
            details: { reason: 'Invalid MFA code' }
          });
        }
        return res.status(401).json({ error: 'Invalid MFA verification code' });
      }
    }

    const now = Date.now();
    req.session.reauthAt = now;
    if (updateSession) {
      await updateSession(req.session.id, { reauthAt: now });
    }

    if (logSecurityEvent) {
      await logSecurityEvent({
        eventType: 'REAUTH_SUCCESS',
        severity: 'INFO',
        userId: req.user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS'
      });
    }

    res.json({
      success: true,
      message: 'Vault reauthenticated successfully',
      reauthExpiresAt: new Date(now + VAULT_REAUTH_WINDOW_MS).toISOString()
    });
  };

  router.post('/reauth', requireAuth, vaultLimiter, handleVaultReauth);
  router.post('/reauthenticate', requireAuth, vaultLimiter, handleVaultReauth);

  // --- Retrieve Credentials ---
  router.get('/:portalId', requireAuth, vaultLimiter, async (req, res) => {
    const { portalId } = req.params;
    const shouldReveal = req.query.reveal === 'true' || req.query.copy === 'true';

    // Verify portal permission
    const permissions = await readJsonFile(PERMISSIONS_FILE, {});
    const userAllowed = permissions[req.user.id] || [];
    if (!userAllowed.includes(portalId)) {
      return res.status(403).json({ error: 'You do not have permission for this portal' });
    }

    const credentials = await getCredentialsList();
    // STRICT OWNERSHIP: user can ONLY access their own credential record
    const record = credentials.find(c => c.portalId === portalId && c.userId === req.user.id);

    if (!record) {
      return res.status(404).json({ error: 'No saved credentials for this portal' });
    }

    const updatedAt = new Date(record.updatedAt || record.createdAt);
    const ageDays = Math.floor((Date.now() - updatedAt.getTime()) / (1000 * 60 * 60 * 24));
    const isOldPassword = ageDays > 90;

    if (shouldReveal) {
      const now = Date.now();
      if (!req.session.reauthAt || (now - req.session.reauthAt > VAULT_REAUTH_WINDOW_MS)) {
        return res.status(403).json({
          error: 'Recent reauthentication required to reveal saved passwords',
          requiresReauth: true
        });
      }

      try {
        const plaintextPassword = decryptSecret(record.encryptedPassword);
        await logSecurityEvent({
          eventType: req.query.copy === 'true' ? 'CREDENTIAL_COPIED' : 'CREDENTIAL_REVEALED',
          severity: 'INFO',
          userId: req.user.id,
          resourceId: portalId,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'SUCCESS'
        });

        return res.json({
          id: record.id,
          portalId: record.portalId,
          username: record.username,
          password: plaintextPassword,
          notes: record.notes,
          updatedAt: record.updatedAt,
          ageDays,
          isOldPassword
        });
      } catch (err) {
        await logSecurityEvent({
          eventType: 'CREDENTIAL_DECRYPT_ERROR',
          severity: 'CRITICAL',
          userId: req.user.id,
          resourceId: portalId,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'FAILURE'
        });
        return res.status(500).json({ error: 'Decryption failed. Authentication tag or ciphertext mismatch.' });
      }
    }

    // Masked response
    res.json({
      id: record.id,
      portalId: record.portalId,
      username: record.username,
      passwordMasked: '••••••••••••',
      notes: record.notes,
      updatedAt: record.updatedAt,
      ageDays,
      isOldPassword
    });
  });

  // --- Save / Update Credentials ---
  router.put('/:portalId', requireAuth, vaultLimiter, async (req, res) => {
    const { portalId } = req.params;
    const { username, password, notes } = req.body;

    if (!username || !password || typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const permissions = await readJsonFile(PERMISSIONS_FILE, {});
    const userAllowed = permissions[req.user.id] || [];
    if (!userAllowed.includes(portalId)) {
      return res.status(403).json({ error: 'You do not have permission for this portal' });
    }

    const encryptedPassword = encryptSecret(password);
    const now = new Date().toISOString();

    const credentials = await getCredentialsList();
    let record = credentials.find(c => c.portalId === portalId && c.userId === req.user.id);

    if (record) {
      record.username = username.trim();
      record.encryptedPassword = encryptedPassword;
      record.notes = notes ? String(notes).substring(0, 500) : '';
      record.updatedAt = now;
    } else {
      record = {
        id: uuidv4(),
        userId: req.user.id,
        portalId,
        username: username.trim(),
        encryptedPassword,
        notes: notes ? String(notes).substring(0, 500) : '',
        createdAt: now,
        updatedAt: now
      };
      credentials.push(record);
    }

    await writeJsonFileAtomic(CREDENTIALS_FILE, credentials);

    await logSecurityEvent({
      eventType: 'CREDENTIAL_SAVED',
      severity: 'INFO',
      userId: req.user.id,
      resourceId: portalId,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS'
    });

    res.json({
      success: true,
      message: 'Portal credentials securely encrypted and stored',
      updatedAt: record.updatedAt
    });
  });

  // --- Delete Credentials ---
  router.delete('/:portalId', requireAuth, vaultLimiter, async (req, res) => {
    const { portalId } = req.params;
    const credentials = await getCredentialsList();
    const initialLen = credentials.length;
    const filtered = credentials.filter(c => !(c.portalId === portalId && c.userId === req.user.id));

    if (filtered.length === initialLen) {
      return res.status(404).json({ error: 'No credentials found to delete' });
    }

    await writeJsonFileAtomic(CREDENTIALS_FILE, filtered);

    await logSecurityEvent({
      eventType: 'CREDENTIAL_DELETED',
      severity: 'INFO',
      userId: req.user.id,
      resourceId: portalId,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS'
    });

    res.json({ success: true, message: 'Portal credentials deleted' });
  });

  return router;
};
