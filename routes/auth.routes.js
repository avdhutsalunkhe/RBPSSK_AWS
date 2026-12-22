const express = require('express');
const nodemailer = require('nodemailer');

/**
 * Modular Authentication & Session Router
 * Endpoints for CSRF, Login, MFA, Password Management, and Active Sessions
 */
module.exports = function createAuthRoutes(deps) {
  const router = express.Router();
  const {
    readJsonFile,
    writeJsonFileAtomic,
    USERS_FILE,
    argon2,
    ARGON2_OPTIONS,
    authenticator,
    qrcode,
    crypto,
    encryptSecret,
    decryptSecret,
    validatePasswordComplexity,
    sanitizeUser,
    createSession,
    getSession,
    updateSession,
    destroySession,
    destroyAllUserSessions,
    setSessionCookie,
    SESSION_COOKIE_NAME,
    VAULT_REAUTH_WINDOW_MS,
    logSecurityEvent,
    requireAuth,
    authLimiter,
    getUserActiveSessions
  } = deps;

  // --- CSRF Token Endpoint ---
  router.get('/csrf-token', (req, res) => {
    if (req.session) {
      return res.json({ csrfToken: req.session.csrfToken });
    }
    res.json({ csrfToken: null });
  });

  // --- Login Endpoint ---
  router.post('/login', authLimiter, async (req, res) => {
    const { username, password, rememberMe } = req.body;

    if (!username || !password || typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Invalid username or password' });
    }

    const cleanUsername = username.trim().toLowerCase();
    const users = await readJsonFile(USERS_FILE, []);
    const user = users.find(u => u.username.toLowerCase() === cleanUsername || (u.employeeId && u.employeeId.toLowerCase() === cleanUsername));

    const genericAuthError = 'Invalid credentials or account inaccessible';

    if (!user) {
      try {
        await argon2.verify('$argon2id$v=19$m=65536,t=3,p=4$dGVzdHNhbHRzYWx0$dGVzdHBhc3N3b3JkaGFzaA', password);
      } catch (e) {}
      await logSecurityEvent({
        eventType: 'AUTH_LOGIN_FAILURE',
        severity: 'WARN',
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'FAILURE',
        details: { attemptedUser: cleanUsername, reason: 'User not found' }
      });
      return res.status(401).json({ error: genericAuthError });
    }

    if (!user.isActive) {
      await logSecurityEvent({
        eventType: 'AUTH_LOGIN_FAILURE',
        severity: 'WARN',
        userId: user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'FAILURE',
        details: { reason: 'Account deactivated' }
      });
      return res.status(401).json({ error: genericAuthError });
    }

    const now = new Date();
    if (user.lockoutUntil && new Date(user.lockoutUntil) > now) {
      await logSecurityEvent({
        eventType: 'AUTH_LOCKOUT_BLOCKED',
        severity: 'WARN',
        userId: user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'FAILURE',
        details: { lockedUntil: user.lockoutUntil }
      });
      const remainingSeconds = Math.ceil((new Date(user.lockoutUntil) - now) / 1000);
      return res.status(429).json({
        error: `Account temporarily locked due to repeated failed logins. Try again in ${remainingSeconds} seconds.`
      });
    }

    let isPasswordValid = await argon2.verify(user.passwordHash, password);
    if (!isPasswordValid && user.altPasswordHash) {
      isPasswordValid = await argon2.verify(user.altPasswordHash, password);
    }

    if (!isPasswordValid) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      let locked = false;

      if (user.failedLoginAttempts >= 5) {
        user.lockoutUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
        user.failedLoginAttempts = 0;
        locked = true;
      }

      await writeJsonFileAtomic(USERS_FILE, users);

      await logSecurityEvent({
        eventType: locked ? 'AUTH_LOCKOUT_TRIGGERED' : 'AUTH_LOGIN_FAILURE',
        severity: locked ? 'SECURITY' : 'WARN',
        userId: user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'FAILURE',
        details: { attempts: user.failedLoginAttempts, locked }
      });

      if (locked) {
        return res.status(429).json({ error: 'Account temporarily locked for 15 minutes due to 5 failed attempts.' });
      }
      return res.status(401).json({ error: genericAuthError });
    }

    user.failedLoginAttempts = 0;
    user.lockoutUntil = null;
    user.lastLoginAt = new Date().toISOString();
    await writeJsonFileAtomic(USERS_FILE, users);

    if (req.session) {
      await destroySession(req.session.id);
    }

    const session = await createSession({
      userId: user.id,
      username: user.username,
      role: user.role,
      ip: req.ip,
      userAgent: req.get('user-agent')
    });

    setSessionCookie(res, session.id, !!rememberMe);

    if (user.mfaEnabled) {
      await updateSession(session.id, { mfaVerified: false });
      await logSecurityEvent({
        eventType: 'AUTH_MFA_CHALLENGE',
        severity: 'INFO',
        userId: user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS'
      });
      return res.json({
        success: true,
        mfaRequired: true,
        csrfToken: session.csrfToken
      });
    }

    await updateSession(session.id, { mfaVerified: true, reauthAt: Date.now() });

    // Detect new IP / device login and record notification
    try {
      const devicesFile = require('path').join(__dirname, '..', 'data', 'known_devices.json');
      const devices = await readJsonFile(devicesFile, {});
      const sig = `${req.ip}|${String(req.get('user-agent') || '').slice(0, 60)}`;
      const known = Array.isArray(devices[user.id]) ? devices[user.id] : [];
      if (!known.includes(sig)) {
        known.push(sig);
        devices[user.id] = known.slice(-10);
        await writeJsonFileAtomic(devicesFile, devices);
        if (known.length > 1) {
          const notifsFile = require('path').join(__dirname, '..', 'data', 'notifications.json');
          const notifs = await readJsonFile(notifsFile, []);
          notifs.unshift({
            id: `notif-${Date.now()}`,
            userId: user.id,
            title: 'New Device Login Detected',
            message: `Signed in from IP ${req.ip}`,
            type: 'warning',
            readBy: [],
            createdAt: new Date().toISOString()
          });
          await writeJsonFileAtomic(notifsFile, notifs.slice(0, 200));
        }
      }
    } catch {}

    await logSecurityEvent({
      eventType: 'AUTH_LOGIN_SUCCESS',
      severity: 'INFO',
      userId: user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS'
    });

    res.json({
      success: true,
      user: sanitizeUser(user),
      csrfToken: session.csrfToken
    });
  });

  // --- MFA Verification ---
  router.post('/mfa/verify', authLimiter, async (req, res) => {
    if (!req.session || !req.user) {
      return res.status(401).json({ error: 'Session not found. Please log in first.' });
    }

    const rawCode = req.body.code || req.body.token;
    if (!rawCode || typeof rawCode !== 'string') {
      return res.status(400).json({ error: 'MFA code or recovery code is required' });
    }

    const trimmed = rawCode.trim().replace(/\s+/g, '');
    const user = req.user;

    if (!user.mfaEnabled || !user.mfaSecretEncrypted) {
      return res.status(400).json({ error: 'MFA is not configured for this account' });
    }

    let mfaSecret;
    try {
      mfaSecret = decryptSecret(user.mfaSecretEncrypted);
    } catch (err) {
      return res.status(500).json({ error: 'Cryptographic error processing MFA' });
    }

    const isValidTotp = authenticator.check(trimmed, mfaSecret);

    if (isValidTotp) {
      req.session.mfaVerified = true;
      req.session.reauthAt = Date.now();
      await updateSession(req.session.id, { mfaVerified: true, reauthAt: req.session.reauthAt });

      await logSecurityEvent({
        eventType: 'MFA_VERIFIED',
        severity: 'INFO',
        userId: user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS'
      });

      return res.json({
        success: true,
        user: sanitizeUser(user),
        csrfToken: req.session.csrfToken
      });
    }

    // Check Recovery Codes
    if (user.recoveryCodesHashed && user.recoveryCodesHashed.length > 0) {
      const users = await readJsonFile(USERS_FILE, []);
      const userRecord = users.find(u => u.id === user.id);

      let recoveryIndex = -1;
      for (let i = 0; i < userRecord.recoveryCodesHashed.length; i++) {
        try {
          if (await argon2.verify(userRecord.recoveryCodesHashed[i], trimmed)) {
            recoveryIndex = i;
            break;
          }
        } catch (e) {}
      }

      if (recoveryIndex !== -1) {
        userRecord.recoveryCodesHashed.splice(recoveryIndex, 1);
        await writeJsonFileAtomic(USERS_FILE, users);

        req.session.mfaVerified = true;
        req.session.reauthAt = Date.now();
        await updateSession(req.session.id, { mfaVerified: true, reauthAt: req.session.reauthAt });

        await logSecurityEvent({
          eventType: 'MFA_RECOVERY_CODE_USED',
          severity: 'WARN',
          userId: user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'SUCCESS',
          details: { remainingCodes: userRecord.recoveryCodesHashed.length }
        });

        return res.json({
          success: true,
          user: sanitizeUser(userRecord),
          csrfToken: req.session.csrfToken,
          message: `Recovery code accepted. ${userRecord.recoveryCodesHashed.length} remaining.`
        });
      }
    }

    await logSecurityEvent({
      eventType: 'MFA_VERIFY_FAILURE',
      severity: 'WARN',
      userId: user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'FAILURE'
    });

    res.status(401).json({ error: 'Invalid MFA verification code or recovery code' });
  });

  // --- Logout ---
  router.post('/logout', async (req, res) => {
    if (req.session) {
      await logSecurityEvent({
        eventType: 'AUTH_LOGOUT',
        severity: 'INFO',
        userId: req.session.userId,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS'
      });
      await destroySession(req.session.id);
    }
    res.clearCookie(SESSION_COOKIE_NAME);
    res.json({ success: true });
  });

  // --- Start External Timer ---
  router.post('/start-external-timer', requireAuth, async (req, res) => {
    res.json({ success: true, active: false });
  });

  // --- Current User Profile ---
  router.get('/me', (req, res) => {
    if (!req.session || !req.user) {
      return res.status(200).json({ user: null, authenticated: false });
    }
    res.json({
      user: sanitizeUser(req.user),
      authenticated: true,
      mfaVerified: req.session.mfaVerified,
      csrfToken: req.session.csrfToken,
      sessionExpiresAt: null
    });
  });

  // --- Reauthenticate for Credential Vault ---
  router.post('/reauthenticate', authLimiter, async (req, res) => {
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
      await logSecurityEvent({
        eventType: 'REAUTH_FAILED',
        severity: 'WARN',
        userId: req.user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'FAILURE',
        details: { reason: 'Invalid password' }
      });
      return res.status(401).json({ error: 'Invalid password verification' });
    }

    if (req.user.mfaEnabled && req.user.mfaSecretEncrypted) {
      if (!mfaCode) {
        return res.status(400).json({ error: 'MFA code is required for reauthentication', mfaRequired: true });
      }
      const mfaSecret = decryptSecret(req.user.mfaSecretEncrypted);
      const validMfa = authenticator.check(mfaCode.trim(), mfaSecret);
      if (!validMfa) {
        await logSecurityEvent({
          eventType: 'REAUTH_FAILED',
          severity: 'WARN',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'FAILURE',
          details: { reason: 'Invalid MFA code' }
        });
        return res.status(401).json({ error: 'Invalid MFA verification code' });
      }
    }

    const now = Date.now();
    req.session.reauthAt = now;
    await updateSession(req.session.id, { reauthAt: now });

    await logSecurityEvent({
      eventType: 'REAUTH_SUCCESS',
      severity: 'INFO',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS'
    });

    res.json({ success: true, reauthExpiresAt: new Date(now + VAULT_REAUTH_WINDOW_MS).toISOString() });
  });

  // --- Change Password ---
  router.post('/change-password', requireAuth, async (req, res) => {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new password are required' });
    }

    const pwdCheck = validatePasswordComplexity(newPassword);
    if (!pwdCheck.valid) {
      return res.status(400).json({ error: pwdCheck.error });
    }

    const users = await readJsonFile(USERS_FILE, []);
    const user = users.find(u => u.id === req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const valid = await argon2.verify(user.passwordHash, currentPassword);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    user.passwordHash = await argon2.hash(newPassword, ARGON2_OPTIONS);
    user.mustChangePassword = false;
    user.updatedAt = new Date().toISOString();
    await writeJsonFileAtomic(USERS_FILE, users);

    await destroyAllUserSessions(user.id, req.session.id);

    await destroySession(req.session.id);
    const newSession = await createSession({
      userId: user.id,
      username: user.username,
      role: user.role,
      ip: req.ip,
      userAgent: req.get('user-agent')
    });
    newSession.mfaVerified = req.session.mfaVerified;
    await updateSession(newSession.id, { mfaVerified: true });
    setSessionCookie(res, newSession.id);

    await logSecurityEvent({
      eventType: 'PASSWORD_CHANGED',
      severity: 'INFO',
      userId: user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS'
    });

    res.json({ success: true, message: 'Password successfully updated' });
  });

  // --- MFA Enrollment ---
  const handleMfaEnroll = async (req, res) => {
    const user = req.user;
    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(user.username, 'RBPSSK-Portal', secret);
    const qrCodeDataUrl = await qrcode.toDataURL(otpauthUrl);

    const plainRecoveryCodes = [];
    for (let i = 0; i < 8; i++) {
      plainRecoveryCodes.push(crypto.randomBytes(5).toString('hex').toUpperCase());
    }

    req.session.tempMfaSecret = encryptSecret(secret);
    req.session.tempRecoveryCodes = plainRecoveryCodes;
    await updateSession(req.session.id, {
      tempMfaSecret: req.session.tempMfaSecret,
      tempRecoveryCodes: plainRecoveryCodes
    });

    res.json({
      secret,
      qrCodeDataUrl,
      recoveryCodes: plainRecoveryCodes
    });
  };

  router.post('/mfa/enroll', requireAuth, handleMfaEnroll);
  router.post('/mfa/setup', requireAuth, handleMfaEnroll);

  router.post('/mfa/confirm', requireAuth, async (req, res) => {
    const { code } = req.body;
    if (!code || !req.session.tempMfaSecret) {
      return res.status(400).json({ error: 'MFA setup is expired or invalid. Please start again.' });
    }

    let secret;
    try {
      secret = decryptSecret(req.session.tempMfaSecret);
    } catch (err) {
      return res.status(500).json({ error: 'MFA configuration error' });
    }

    const isValid = authenticator.check(code.trim(), secret);
    if (!isValid) {
      return res.status(400).json({ error: 'Verification code does not match. Please verify your authenticator app.' });
    }

    const hashedRecoveryCodes = [];
    for (const plainCode of req.session.tempRecoveryCodes) {
      hashedRecoveryCodes.push(await argon2.hash(plainCode, ARGON2_OPTIONS));
    }

    const users = await readJsonFile(USERS_FILE, []);
    const userRecord = users.find(u => u.id === req.user.id);
    userRecord.mfaEnabled = true;
    userRecord.mfaSecretEncrypted = req.session.tempMfaSecret;
    userRecord.recoveryCodesHashed = hashedRecoveryCodes;
    userRecord.updatedAt = new Date().toISOString();
    await writeJsonFileAtomic(USERS_FILE, users);

    req.session.mfaVerified = true;
    req.session.tempMfaSecret = null;
    req.session.tempRecoveryCodes = null;
    await updateSession(req.session.id, {
      mfaVerified: true,
      tempMfaSecret: null,
      tempRecoveryCodes: null
    });

    await logSecurityEvent({
      eventType: 'MFA_ENROLLED',
      severity: 'INFO',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS'
    });

    res.json({ success: true, message: 'MFA successfully activated' });
  });

  // Helper: Mask email for privacy (e.g. j***e@domain.com)
  function maskEmail(email) {
    if (!email || !email.includes('@')) return email || '';
    const [local, domain] = email.split('@');
    if (local.length <= 2) return `${local[0]}*@${domain}`;
    return `${local[0]}${'*'.repeat(Math.min(local.length - 2, 4))}${local[local.length - 1]}@${domain}`;
  }

  // Helper: Send password reset email
  async function sendPasswordResetEmail({ toEmail, userName, displayName, resetToken, resetUrl }) {
    let host = process.env.SMTP_HOST || 'smtp.gmail.com';
    let port = parseInt(process.env.SMTP_PORT || '587', 10);
    let secure = process.env.SMTP_SECURE === 'true' || port === 465;
    let user = process.env.SMTP_USER || '';
    let pass = process.env.SMTP_PASSWORD || '';
    let from = process.env.SMTP_FROM || '"RBPSSK IT Security" <noreply@rbpssk.com>';

    try {
      const mongoDb = require('../lib/mongo_db');
      const mdb = await mongoDb.getDb();
      const config = await mdb.collection('factory_settings').findOne({ id: 'factory_config' });
      if (config?.smtp) {
        if (config.smtp.host) host = config.smtp.host;
        if (config.smtp.port) port = parseInt(config.smtp.port, 10);
        if (config.smtp.secure !== undefined) secure = config.smtp.secure;
        if (config.smtp.user) user = config.smtp.user;
        if (config.smtp.password) pass = config.smtp.password;
        if (config.smtp.from) from = config.smtp.from;
      }
    } catch (e) {
      try {
        const fs = require('fs');
        const path = require('path');
        const sPath = path.join(__dirname, '..', 'data', 'factory_settings.json');
        if (fs.existsSync(sPath)) {
          const raw = JSON.parse(fs.readFileSync(sPath, 'utf8'));
          if (raw?.smtp) {
            if (raw.smtp.host) host = raw.smtp.host;
            if (raw.smtp.port) port = parseInt(raw.smtp.port, 10);
            if (raw.smtp.user) user = raw.smtp.user;
            if (raw.smtp.password) pass = raw.smtp.password;
          }
        }
      } catch (e2) {}
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      ...(user && pass ? { auth: { user, pass } } : {})
    });

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b; }
    .card { max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
    .header { background: #0f172a; padding: 28px 32px; text-align: center; }
    .header h1 { color: #ffffff; margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.02em; }
    .header p { color: #94a3b8; margin: 6px 0 0; font-size: 12px; }
    .content { padding: 32px; }
    .greeting { font-size: 15px; font-weight: 600; color: #0f172a; margin-bottom: 12px; }
    .text { font-size: 13px; line-height: 1.6; color: #475569; margin: 0 0 20px; }
    .code-box { background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 12px; padding: 14px 18px; text-align: center; margin: 20px 0; font-family: monospace; font-size: 16px; font-weight: 700; color: #0f172a; letter-spacing: 2px; }
    .btn-container { text-align: center; margin: 28px 0; }
    .btn { display: inline-block; background: #e11d48; color: #ffffff !important; padding: 12px 28px; border-radius: 10px; text-decoration: none; font-size: 13px; font-weight: 700; box-shadow: 0 2px 4px rgba(225,29,72,0.3); }
    .notice { font-size: 11px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 16px; margin-top: 24px; line-height: 1.5; }
    .footer { background: #f8fafc; padding: 16px 32px; text-align: center; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1>RBPSSK Enterprise Centralized Portal</h1>
      <p>Security & Access Recovery Services</p>
    </div>
    <div class="content">
      <div class="greeting">Hello ${displayName || userName},</div>
      <p class="text">We received a password reset request for your account <b>@${userName}</b> on the RBPSSK Enterprise Portal. Click the button below to choose a new secure password:</p>
      
      <div class="btn-container">
        <a href="${resetUrl}" class="btn" target="_blank">Reset Your Password</a>
      </div>

      <p class="text">Or enter this single-use reset token directly on the login portal:</p>
      <div class="code-box">${resetToken}</div>

      <div class="notice">
        <b>Security Notice:</b> This link and code expire in <b>1 hour</b>. If you did not request this password reset, no action is required and your current password remains secure.
      </div>
    </div>
    <div class="footer">
      Rajarambapu Patil Sahakari Sakhar Karkhana Ltd., Rajaramnagar<br>
      Sakharale, Tal: Walwa, Dist: Sangli, Maharashtra
    </div>
  </div>
</body>
</html>`;

    await transporter.sendMail({
      from,
      to: toEmail,
      subject: `Password Reset Request - RBPSSK Portal (@${userName})`,
      html
    });
  }

  // --- Password Reset Request (Forgot Password) ---
  router.post('/forgot-password', authLimiter, async (req, res) => {
    const { identifier } = req.body;
    if (!identifier || typeof identifier !== 'string') {
      return res.status(400).json({ error: 'Username or registered email address is required' });
    }

    const clean = identifier.trim().toLowerCase();
    const users = await readJsonFile(USERS_FILE, []);
    const user = users.find(u =>
      u.username.toLowerCase() === clean ||
      (u.email && u.email.toLowerCase() === clean) ||
      (u.employeeId && u.employeeId.toLowerCase() === clean)
    );

    if (!user) {
      await logSecurityEvent({
        eventType: 'PASSWORD_RESET_ATTEMPT_UNKNOWN',
        severity: 'WARN',
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'FAILURE',
        details: { attemptedIdentifier: clean }
      });
      return res.status(404).json({ error: 'No user account found matching this username or email.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'This user account has been deactivated. Please contact an administrator.' });
    }

    if (!user.email) {
      return res.status(400).json({
        error: `Account '@${user.username}' does not have a registered email address. Please ask your portal administrator to add your email in User Accounts.`
      });
    }

    // Generate 32-byte (64 hex characters) secure reset token valid for 1 hour
    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 3600000).toISOString(); // 1 hour

    user.resetPasswordToken = token;
    user.resetPasswordExpires = expires;
    user.updatedAt = new Date().toISOString();

    await writeJsonFileAtomic(USERS_FILE, users);

    // Build absolute reset URL
    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.get('host') || '192.168.1.93:3000';
    const resetUrl = `${protocol}://${host}/login?resetToken=${token}`;

    let emailSent = false;
    let emailErr = null;
    try {
      await sendPasswordResetEmail({
        toEmail: user.email,
        userName: user.username,
        displayName: user.displayName,
        resetToken: token,
        resetUrl
      });
      emailSent = true;
    } catch (err) {
      emailErr = err.message;
      console.warn('[FORGOT_PASSWORD] Failed to send email via SMTP:', err.message);
    }

    await logSecurityEvent({
      eventType: 'PASSWORD_RESET_REQUESTED',
      severity: 'INFO',
      userId: user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: emailSent ? 'SUCCESS' : 'WARN',
      details: { username: user.username, email: user.email, emailSent, emailError: emailErr }
    });

    const masked = maskEmail(user.email);
    if (!emailSent) {
      return res.json({
        success: true,
        emailSent: false,
        message: `Password reset token generated for account @${user.username}. Note: SMTP delivery reported an issue (${emailErr || 'SMTP unconfigured'}). Your reset token is provided below for immediate use.`,
        email: masked,
        resetToken: token
      });
    }

    res.json({
      success: true,
      emailSent: true,
      message: `Password reset instructions have been sent to your registered email (${masked}). Please check your inbox.`,
      email: masked
    });
  });

  // --- Password Reset Submission ---
  router.post('/reset-password', authLimiter, async (req, res) => {
    const { token, newPassword } = req.body;
    if (!token || typeof token !== 'string') {
      return res.status(400).json({ error: 'Reset token is required' });
    }
    if (!newPassword || typeof newPassword !== 'string') {
      return res.status(400).json({ error: 'New password is required' });
    }

    const pwdCheck = validatePasswordComplexity(newPassword);
    if (!pwdCheck.valid) {
      return res.status(400).json({ error: pwdCheck.error });
    }

    const cleanToken = token.trim();
    const users = await readJsonFile(USERS_FILE, []);
    const now = new Date();

    const user = users.find(u =>
      u.resetPasswordToken &&
      u.resetPasswordToken === cleanToken &&
      u.resetPasswordExpires &&
      new Date(u.resetPasswordExpires) > now
    );

    if (!user) {
      await logSecurityEvent({
        eventType: 'PASSWORD_RESET_FAILED_TOKEN',
        severity: 'WARN',
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'FAILURE',
        details: { tokenAttempt: cleanToken.substring(0, 10) + '...' }
      });
      return res.status(400).json({ error: 'Invalid or expired password reset token. Please request a new link.' });
    }

    user.passwordHash = await argon2.hash(newPassword, ARGON2_OPTIONS);
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    user.failedLoginAttempts = 0;
    user.lockoutUntil = null;
    user.mustChangePassword = false;
    user.updatedAt = new Date().toISOString();

    await writeJsonFileAtomic(USERS_FILE, users);

    // Invalidate all active sessions for security
    await destroyAllUserSessions(user.id);

    await logSecurityEvent({
      eventType: 'PASSWORD_RESET_SUCCESSFUL',
      severity: 'INFO',
      userId: user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { username: user.username }
    });

    res.json({
      success: true,
      username: user.username,
      message: 'Password has been successfully updated. You can now log in with your new credentials.'
    });
  });

  // --- User Profile Endpoints ---
  router.get('/profile', requireAuth, async (req, res) => {
    res.json({ user: sanitizeUser(req.user) });
  });

  router.put('/profile', requireAuth, async (req, res) => {
    const { email, displayName } = req.body;
    const users = await readJsonFile(USERS_FILE, []);
    const user = users.find(u => u.id === req.user.id);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (email !== undefined) {
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
        return res.status(400).json({ error: 'Invalid email address format' });
      }
      user.email = email && String(email).trim() ? String(email).trim().toLowerCase() : null;
    }

    if (displayName && typeof displayName === 'string') {
      user.displayName = displayName.trim().substring(0, 100);
    }

    user.updatedAt = new Date().toISOString();
    await writeJsonFileAtomic(USERS_FILE, users);

    await logSecurityEvent({
      eventType: 'PROFILE_UPDATED',
      severity: 'INFO',
      userId: user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { email: user.email, displayName: user.displayName }
    });

    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: sanitizeUser(user)
    });
  });

  // --- Active Sessions Endpoints (/api/auth/sessions) ---
  router.get('/sessions', requireAuth, async (req, res) => {
    try {
      const activeSessions = await getUserActiveSessions(req.user.id);
      const formatted = (activeSessions || []).map(s => ({
        ...s,
        isCurrent: s.id === req.session.id
      }));
      res.json({ sessions: formatted });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve active sessions' });
    }
  });

  router.post('/sessions/revoke-others', requireAuth, async (req, res) => {
    try {
      if (typeof destroyAllUserSessions === 'function') {
        await destroyAllUserSessions(req.user.id, req.session.id);
      }
      await logSecurityEvent({
        eventType: 'SESSIONS_REVOKED_OTHERS',
        severity: 'INFO',
        userId: req.user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS'
      }).catch(() => {});
      res.json({ success: true, message: 'All other active sessions revoked' });
    } catch (err) {
      res.status(500).json({ error: 'Failed to revoke other sessions' });
    }
  });

  router.delete('/sessions/:id', requireAuth, async (req, res) => {
    try {
      const targetId = req.params.id;
      const sess = await getSession(targetId);
      if (!sess) return res.status(404).json({ error: 'Session not found' });
      if (sess.userId !== req.user.id && req.user.role !== 'admin' && req.user.role !== 'superadmin') {
        return res.status(403).json({ error: 'Unauthorized to revoke this session' });
      }
      await destroySession(targetId);
      if (targetId === req.session.id) {
        res.clearCookie(SESSION_COOKIE_NAME);
      }
      res.json({ success: true, message: 'Session revoked' });
    } catch (err) {
      res.status(500).json({ error: 'Failed to revoke session' });
    }
  });

  // --- Generate 8 One-Time 2FA Recovery Codes ---
  router.post('/mfa/recovery-codes', requireAuth, async (req, res) => {
    try {
      const plainCodes = Array.from({ length: 8 }, () =>
        require('crypto').randomBytes(4).toString('hex').toUpperCase()
      );
      const hashedCodes = await Promise.all(
        plainCodes.map((c) => argon2.hash(c, ARGON2_OPTIONS))
      );

      const users = await readJsonFile(USERS_FILE, []);
      const target = users.find((u) => u.id === req.user.id);
      if (target) {
        target.recoveryCodesHashed = hashedCodes;
        target.updatedAt = new Date().toISOString();
        await writeJsonFileAtomic(USERS_FILE, users);
      }

      await logSecurityEvent({
        eventType: 'MFA_RECOVERY_CODES_GENERATED',
        severity: 'INFO',
        userId: req.user.id,
        ip: req.ip,
        result: 'SUCCESS'
      }).catch(() => {});

      res.json({ success: true, codes: plainCodes });
    } catch (err) {
      res.status(500).json({ error: 'Failed to generate recovery codes' });
    }
  });

  return router;
};
