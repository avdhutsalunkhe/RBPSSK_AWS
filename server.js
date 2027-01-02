/**
 * Secure Centralized Portal & Credential Management System
 * Production-Grade Security-First Implementation
 */

require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const argon2 = require('argon2');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const multer = require('multer');
const sharp = require('sharp');
const otplib = require('otplib');
const authenticator = {
  generateSecret: () => otplib.generateSecret(),
  keyuri: (username, issuer, secret) => otplib.generateURI({ label: username, issuer, secret }),
  check: (token, secret) => {
    try {
      return otplib.verifySync({ secret, token }).valid === true;
    } catch (e) {
      return false;
    }
  }
};
const qrcode = require('qrcode');
const { v4: uuidv4 } = require('uuid');
const backupService = require('./lib/backup_service');
const db = require('./lib/mongo_db');

// ==========================================
// 1. CONFIGURATION & CONSTANTS
// ==========================================
const PORT = parseInt(process.env.PORT, 10) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const NODE_ENV = process.env.NODE_ENV || 'production';
const FRONTEND_URL = (process.env.FRONTEND_URL || '').replace(/\/+$/, '');
const BACKEND_URL = (process.env.BACKEND_URL || process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || FRONTEND_URL || '')
  .split(',')
  .map(s => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_IDLE_TIMEOUT_MS = (parseInt(process.env.SESSION_IDLE_TIMEOUT_MINUTES, 10) || 20) * 60 * 1000;
const SESSION_ABSOLUTE_TIMEOUT_MS = (parseInt(process.env.SESSION_ABSOLUTE_TIMEOUT_HOURS, 10) || 8) * 60 * 60 * 1000;
const VAULT_REAUTH_WINDOW_MS = 5 * 60 * 1000; // 5 minutes re-auth window for credentials
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true';
const SESSION_COOKIE_NAME = 'rbpssk_session_id';

const DATA_DIR = path.join(__dirname, 'data');
const SESSIONS_DIR = path.join(DATA_DIR, 'sessions');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const ICONS_DIR = path.join(UPLOADS_DIR, 'portal-icons');

const USERS_FILE = path.join(DATA_DIR, 'users.json');
const PORTALS_FILE = path.join(DATA_DIR, 'portals.json');
const PERMISSIONS_FILE = path.join(DATA_DIR, 'permissions.json');
const CREDENTIALS_FILE = path.join(DATA_DIR, 'credentials.json');
const PERSONAL_LINKS_FILE = path.join(DATA_DIR, 'personal_links.json');
const AUDIT_FILE = path.join(DATA_DIR, 'security-events.jsonl');

// Encryption keys for AES-256-GCM
const ACTIVE_KEY_VERSION = process.env.PORTAL_ACTIVE_KEY_VERSION || 'v1';
const ENCRYPTION_KEYS = {
  v1: process.env.PORTAL_ENCRYPTION_KEY_V1 ? Buffer.from(process.env.PORTAL_ENCRYPTION_KEY_V1, 'hex') : crypto.randomBytes(32),
  v2: process.env.PORTAL_ENCRYPTION_KEY_V2 ? Buffer.from(process.env.PORTAL_ENCRYPTION_KEY_V2, 'hex') : null
};
const AUDIT_HMAC_KEY = process.env.AUDIT_HMAC_KEY ? Buffer.from(process.env.AUDIT_HMAC_KEY, 'hex') : crypto.randomBytes(32);

// Argon2id configuration (OWASP recommended parameters)
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MB
  timeCost: 3,
  parallelism: 4
};

/**
 * Validate password complexity:
 * Minimum 9 characters, at least 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special character
 */
function validatePasswordComplexity(password) {
  if (typeof password !== 'string') {
    return { valid: false, error: 'Password is required' };
  }
  if (password.length < 9) {
    return { valid: false, error: 'Password must be at least 9 characters long' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Password cannot exceed 128 characters' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one uppercase letter (A-Z)' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one lowercase letter (a-z)' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one number (0-9)' };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one special character' };
  }
  return { valid: true };
}

// ==========================================
// 2. DATA INTEGRITY & ATOMIC STORAGE LAYER
// ==========================================
const fileLocks = new Map();

/**
 * Execute an async operation with a mutex lock on a file path
 */
async function withFileLock(filePath, fn) {
  let prevPromise = fileLocks.get(filePath) || Promise.resolve();
  let release;
  const currentPromise = new Promise(resolve => { release = resolve; });
  fileLocks.set(filePath, prevPromise.then(() => currentPromise));
  await prevPromise;
  try {
    return await fn();
  } finally {
    release();
    if (fileLocks.get(filePath) === currentPromise) {
      fileLocks.delete(filePath);
    }
  }
}

/**
 * Encrypt plaintext using AES-256-GCM
 */
function encryptSecret(plaintext, keyVersion = ACTIVE_KEY_VERSION) {
  const key = ENCRYPTION_KEYS[keyVersion];
  if (!key) {
    throw new Error(`Encryption key version '${keyVersion}' not available.`);
  }
  const iv = crypto.randomBytes(12); // 96-bit IV recommended for GCM
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let ciphertext = cipher.update(plaintext, 'utf8', 'base64');
  ciphertext += cipher.final('base64');
  const tag = cipher.getAuthTag();

  return {
    ciphertext,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    keyVersion
  };
}

/**
 * Decrypt ciphertext using AES-256-GCM with authentication tag check
 */
function decryptSecret(encryptedPayload) {
  const { ciphertext, iv, tag, keyVersion } = encryptedPayload;
  const key = ENCRYPTION_KEYS[keyVersion || ACTIVE_KEY_VERSION];
  if (!key) {
    throw new Error(`Decryption key version '${keyVersion}' not found.`);
  }
  const ivBuffer = Buffer.from(iv, 'base64');
  const tagBuffer = Buffer.from(tag, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, ivBuffer);
  decipher.setAuthTag(tagBuffer);
  let decrypted = decipher.update(ciphertext, 'base64', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

/**
 * Read JSON file from disk (used when MongoDB is unavailable)
 */
function readJsonFileFromDisk(filePath, defaultValue = null) {
  try {
    if (!fs.existsSync(filePath)) return defaultValue;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw || !raw.trim()) return defaultValue;
    return JSON.parse(raw);
  } catch (err) {
    console.error('[STORAGE FILE READ ERROR]', filePath, err.message);
    return defaultValue;
  }
}

/**
 * Atomically write JSON to disk (fallback / dual-write when MongoDB is down)
 */
async function writeJsonFileToDisk(filePath, data) {
  return withFileLock(filePath, async () => {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, filePath);
  });
}

/**
 * Read data from MongoDB, falling back to local JSON files if Mongo is down.
 */
async function readJsonFile(filePath, defaultValue = null) {
  const norm = path.resolve(filePath).toLowerCase();
  try {
    if (norm === path.resolve(USERS_FILE).toLowerCase()) {
      const users = await db.getUsers();
      return users || defaultValue || [];
    } else if (norm === path.resolve(PORTALS_FILE).toLowerCase()) {
      const portals = await db.getPortals();
      return portals || defaultValue || [];
    } else if (norm === path.resolve(PERMISSIONS_FILE).toLowerCase()) {
      const perms = await db.getAllPermissions();
      return perms || defaultValue || {};
    } else if (norm === path.resolve(CREDENTIALS_FILE).toLowerCase()) {
      const creds = await db.getAllCredentials();
      return creds || defaultValue || [];
    } else if (norm === path.resolve(PERSONAL_LINKS_FILE).toLowerCase()) {
      const links = await db.getAllPersonalLinksAdmin();
      return links || defaultValue || [];
    }
  } catch (dbErr) {
    console.error('[STORAGE READ ERROR]', dbErr.message, '- falling back to file:', filePath);
    return readJsonFileFromDisk(filePath, defaultValue);
  }
  return readJsonFileFromDisk(filePath, defaultValue);
}

/**
 * Write data to MongoDB; on failure, persist to local JSON so auth/admin still work offline.
 */
async function writeJsonFileAtomic(filePath, data) {
  const norm = path.resolve(filePath).toLowerCase();
  try {
    if (norm === path.resolve(USERS_FILE).toLowerCase()) {
      if (Array.isArray(data)) {
        const remainingIds = new Set(data.filter(u => u && u.id).map(u => u.id));
        const existing = await db.getUsers();
        for (const ex of existing) {
          if (!remainingIds.has(ex.id)) await db.deleteUser(ex.id);
        }
        for (const u of data) await db.saveUser(u);
      }
    } else if (norm === path.resolve(PORTALS_FILE).toLowerCase()) {
      if (Array.isArray(data)) {
        const remainingIds = new Set(data.filter(p => p && p.id).map(p => p.id));
        const existing = await db.getPortals();
        for (const ex of existing) {
          if (!remainingIds.has(ex.id)) await db.deletePortal(ex.id);
        }
        for (const p of data) await db.savePortal(p);
      }
    } else if (norm === path.resolve(PERMISSIONS_FILE).toLowerCase()) {
      if (data && typeof data === 'object') {
        for (const [uid, pids] of Object.entries(data)) {
          if (Array.isArray(pids)) await db.setUserPermissions(uid, pids);
        }
      }
    } else if (norm === path.resolve(CREDENTIALS_FILE).toLowerCase()) {
      if (Array.isArray(data)) {
        const remainingIds = new Set(data.filter(c => c && c.id).map(c => c.id));
        const existing = await db.getAllCredentials();
        for (const ex of existing) {
          if (!remainingIds.has(ex.id)) await db.deleteCredential(ex.id);
        }
        for (const c of data) await db.saveCredential(c);
      }
    } else if (norm === path.resolve(PERSONAL_LINKS_FILE).toLowerCase()) {
      const list = Array.isArray(data) ? data : Object.values(data);
      const remainingIds = new Set(list.filter(l => l && l.id).map(l => l.id));
      const existing = await db.getAllPersonalLinksAdmin();
      for (const ex of existing) {
        if (!remainingIds.has(ex.id)) await db.deletePersonalLink(ex.id, ex.userId);
      }
      for (const l of list) {
        if (l && l.id) await db.savePersonalLink(l);
      }
    }
    return true;
  } catch (dbErr) {
    console.warn('[STORAGE WRITE ERROR]', dbErr.message, '- writing file fallback:', filePath);
    await writeJsonFileToDisk(filePath, data);
    return true;
  }
}

/**
 * Ensure all required directories and files exist
 */
function initializeStorage() {
  [UPLOADS_DIR, ICONS_DIR].forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
  });

  db.initDatabase().catch(err => {
    console.warn('[STORAGE] MongoDB init:', err.message);
  });
}

initializeStorage();

// ==========================================
// 3. SECURITY AUDIT LOGGING & HMAC HASH CHAIN (MONGODB)
// ==========================================
let lastLogHash = '0000000000000000000000000000000000000000000000000000000000000000';

// Initialize last log hash from MongoDB entries
async function initAuditChain() {
  try {
    const mongoDbInstance = await db.getDb();
    const lastDoc = await mongoDbInstance.collection('security_audit_events')
      .find({})
      .sort({ timestamp: -1 })
      .limit(1)
      .toArray();
    if (lastDoc.length > 0 && lastDoc[0].entryHash) {
      lastLogHash = lastDoc[0].entryHash;
    }
  } catch (err) {
    console.error('[AUDIT] Failed to initialize audit chain hash from MongoDB:', err.message);
  }
}
initAuditChain();

/**
 * Log structured security event with HMAC integrity into MongoDB
 */
async function logSecurityEvent({
  eventType,
  severity = 'INFO',
  userId = null,
  ip = null,
  userAgent = null,
  correlationId = null,
  resourceId = null,
  result = 'SUCCESS',
  details = {}
}) {
  // Sanitize details: strictly remove any passwords, keys, or tokens
  const safeDetails = { ...details };
  delete safeDetails.password;
  delete safeDetails.passwordHash;
  delete safeDetails.secret;
  delete safeDetails.token;
  delete safeDetails.recoveryCodes;
  delete safeDetails.rawSecret;
  delete safeDetails.credential;

  const eventId = uuidv4();
  const timestamp = new Date().toISOString();
  const coreData = {
    timestamp,
    id: eventId,
    eventType,
    severity,
    userId,
    ip: ip ? String(ip).replace(/::ffff:/, '') : 'unknown',
    userAgent: userAgent ? String(userAgent).substring(0, 150) : 'unknown',
    correlationId: correlationId || uuidv4(),
    resourceId,
    result,
    details: safeDetails,
    prevHash: lastLogHash
  };

  const entryHash = crypto.createHmac('sha256', AUDIT_HMAC_KEY)
    .update(lastLogHash + JSON.stringify(coreData))
    .digest('hex');

  coreData.entryHash = entryHash;
  lastLogHash = entryHash;

  try {
    fs.appendFileSync(AUDIT_FILE, JSON.stringify(coreData) + '\n');
  } catch (e) {}

  try {
    await db.logSecurityAuditEvent(coreData);
  } catch (e) {
    console.warn('[AUDIT] Mongo write failed (file audit retained):', e.message);
  }
  return coreData;
}

// ==========================================
// 4. SESSION MANAGEMENT STORE (MongoDB + file fallback)
// ==========================================
function sessionFilePath(sessionId) {
  return path.join(SESSIONS_DIR, `${sessionId}.json`);
}

function ensureSessionsDir() {
  if (!fs.existsSync(SESSIONS_DIR)) {
    fs.mkdirSync(SESSIONS_DIR, { recursive: true, mode: 0o700 });
  }
}

function saveSessionToDisk(sessionData) {
  ensureSessionsDir();
  const fp = sessionFilePath(sessionData.id);
  const tmp = `${fp}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(sessionData), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, fp);
}

function readSessionFromDisk(sessionId) {
  const fp = sessionFilePath(sessionId);
  if (!fs.existsSync(fp)) return null;
  try {
    return JSON.parse(fs.readFileSync(fp, 'utf8'));
  } catch (err) {
    return null;
  }
}

function deleteSessionFromDisk(sessionId) {
  const fp = sessionFilePath(sessionId);
  try {
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  } catch (err) {}
}

async function persistSession(sessionData) {
  try {
    await db.saveSession(sessionData);
  } catch (err) {
    console.warn('[SESSION] Mongo save failed, using disk:', err.message);
    saveSessionToDisk(sessionData);
  }
}

async function createSession({ userId, username, role, ip, userAgent }) {
  const sessionId = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  const sessionData = {
    id: sessionId,
    userId,
    username,
    role,
    ip: ip ? String(ip).replace(/::ffff:/, '') : 'unknown',
    userAgent: userAgent ? String(userAgent).substring(0, 150) : 'unknown',
    createdAt: now,
    lastActivityAt: now,
    absoluteExpiresAt: now + SESSION_ABSOLUTE_TIMEOUT_MS,
    idleExpiresAt: now + SESSION_IDLE_TIMEOUT_MS,
    reauthAt: 0,
    mfaVerified: false,
    csrfToken
  };

  await persistSession(sessionData);
  return sessionData;
}

async function getSession(sessionId) {
  if (!sessionId || typeof sessionId !== 'string') return null;

  try {
    let session = null;
    try {
      session = await db.getSession(sessionId);
    } catch (dbErr) {
      session = readSessionFromDisk(sessionId);
    }
    if (!session) {
      session = readSessionFromDisk(sessionId);
    }
    if (!session) return null;

    const now = Date.now();
    if (now - session.createdAt > SESSION_ABSOLUTE_TIMEOUT_MS) {
      await destroySession(sessionId);
      return null;
    }
    if (now - session.lastActivityAt > SESSION_IDLE_TIMEOUT_MS) {
      await destroySession(sessionId);
      return null;
    }

    session.lastActivityAt = now;
    session.idleExpiresAt = now + SESSION_IDLE_TIMEOUT_MS;
    await persistSession(session);
    return session;
  } catch (err) {
    return null;
  }
}

async function updateSession(sessionId, updates) {
  const session = await getSession(sessionId);
  if (!session) return null;
  const updated = {
    ...session,
    ...updates,
    lastActivityAt: Date.now(),
    idleExpiresAt: Date.now() + SESSION_IDLE_TIMEOUT_MS
  };
  await persistSession(updated);
  return updated;
}

async function destroySession(sessionId) {
  if (!sessionId) return;
  try {
    await db.destroySession(sessionId);
  } catch (err) {}
  deleteSessionFromDisk(sessionId);
}

async function destroyAllUserSessions(userId, exceptSessionId = null) {
  try {
    const mongoDbInstance = await db.getDb();
    const query = { userId };
    if (exceptSessionId) {
      query.id = { $ne: exceptSessionId };
    }
    await mongoDbInstance.collection('portal_sessions').deleteMany(query);
  } catch (err) {
    console.error('[SESSION] Error destroying user sessions:', err.message);
  }
}

async function getUserActiveSessions(userId) {
  try {
    const mongoDbInstance = await db.getDb();
    const docs = await mongoDbInstance.collection('portal_sessions').find({ userId }).toArray();
    const now = Date.now();
    return docs
      .filter(sess =>
        now - sess.createdAt <= SESSION_ABSOLUTE_TIMEOUT_MS &&
        now - sess.lastActivityAt <= SESSION_IDLE_TIMEOUT_MS
      )
      .map(sess => ({
        id: sess.id,
        ip: sess.ip,
        userAgent: sess.userAgent,
        createdAt: new Date(sess.createdAt).toISOString(),
        lastActivityAt: new Date(sess.lastActivityAt).toISOString(),
        mfaVerified: !!sess.mfaVerified
      }));
  } catch (err) {
    console.error('[SESSION] Error listing user sessions:', err.message);
    return [];
  }
}

// Periodic cleanup of expired session records in MongoDB every 10 minutes (unref to avoid hanging tests)
const cleanupTimer = setInterval(async () => {
  try {
    await db.pruneExpiredSessions();
  } catch (err) {}
}, 10 * 60 * 1000);
if (cleanupTimer.unref) cleanupTimer.unref();

// ==========================================
// 6. EXPRESS APPLICATION & MIDDLEWARE
// ==========================================
const app = express();
app.set('trust proxy', true);

// Security Defense: Strip and block sensitive credentials in URL query strings (prevents GET credential leak)
app.use((req, res, next) => {
  if (req.query && (req.query.password !== undefined || req.query.pass !== undefined || req.query.pwd !== undefined)) {
    console.warn(`[SECURITY ALERT] Sensitive credential query parameter detected in URL from IP ${req.ip}. Redirecting to sanitize URL.`);
    const cleanUrl = req.path || '/';
    return res.redirect(302, cleanUrl);
  }
  next();
});

// Security Headers with Helmet
const cspConnectSrc = ["'self'", ...ALLOWED_ORIGINS, BACKEND_URL].filter(Boolean);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      connectSrc: Array.from(new Set(cspConnectSrc)),
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: (COOKIE_SECURE && NODE_ENV === 'production') ? [] : null
    }
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  crossOriginOpenerPolicy: (COOKIE_SECURE && NODE_ENV === 'production') ? { policy: 'same-origin' } : false,
  originAgentCluster: false,
  hsts: (COOKIE_SECURE && NODE_ENV === 'production') ? {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  } : false
}));

// CORS Handler (uses ALLOWED_ORIGINS / FRONTEND_URL from .env when configured)
app.use((req, res, next) => {
  if (req.path.startsWith('/api/public/feedback')) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  }

  const origin = req.headers.origin;
  const externalOrigins = [
    'https://io.rajarambapu.sugarconnect.in',
    'http://io.rajarambapu.sugarconnect.in',
    'http://192.168.1.91:8072'
  ];
  const isLocalLanOrigin = Boolean(origin && /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)(:\d+)?$/i.test(origin));
  if (origin) {
    const isAllowed = ALLOWED_ORIGINS.length === 0 || ALLOWED_ORIGINS.includes(origin) || externalOrigins.includes(origin) || isLocalLanOrigin;
    if (isAllowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, X-CSRF-Token, Authorization');
    }
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Body parsing with safe size bounds
app.use(express.json({ limit: '500kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(cookieParser());

// Helper to reliably extract client IP behind reverse proxy / IIS ARR
const getClientIp = (req) => {
  let ip = req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';
  if (Array.isArray(ip)) ip = ip[0];
  if (typeof ip === 'string') {
    if (ip.includes(',')) ip = ip.split(',')[0].trim();
    if (ip.startsWith('[') && ip.includes(']')) {
      ip = ip.substring(1, ip.indexOf(']'));
    } else if (ip.includes(':') && ip.indexOf(':') === ip.lastIndexOf(':')) {
      ip = ip.split(':')[0];
    }
  }
  return ip;
};

const rateLimitConfig = {
  validate: false,
  keyGenerator: (req) => getClientIp(req),
  standardHeaders: true,
  legacyHeaders: false
};

// Global Rate Limiting
const globalApiLimiter = rateLimit({
  ...rateLimitConfig,
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000,
  message: { error: 'Too many requests from this client. Please try again later.' }
});
app.use('/api/', globalApiLimiter);

// Strict Rate Limiting for Auth and Vault operations
const authLimiter = rateLimit({
  ...rateLimitConfig,
  windowMs: 15 * 60 * 1000,
  max: 20, // 20 requests per 15 minutes per IP to prevent brute-force attacks
  message: { error: 'Too many authentication attempts. Please try again in 15 minutes.' }
});

const vaultLimiter = rateLimit({
  ...rateLimitConfig,
  windowMs: 5 * 60 * 1000,
  max: 100,
  message: { error: 'Too many vault operations. Please wait before retrying.' }
});

// Middleware: Extract & validate session
app.use(async (req, res, next) => {
  req.session = null;
  let sessionId = req.cookies[SESSION_COOKIE_NAME];
  if (!sessionId && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    sessionId = req.headers.authorization.slice(7).trim();
  }
  if (sessionId) {
    const session = await getSession(sessionId);
    if (session) {
      // Cross-check user account status
      const users = await readJsonFile(USERS_FILE, []);
      const user = users.find(u => u.id === session.userId);
      if (user && user.isActive) {
        req.session = session;
        user.canAccessCrushing = user.canAccessCrushing !== undefined
          ? Boolean(user.canAccessCrushing)
          : (user.username === '2668' || user.role === 'superadmin');
        user.canAccessAttendance = user.canAccessAttendance !== undefined
          ? Boolean(user.canAccessAttendance)
          : (user.username === '2668' || user.role === 'admin' || user.role === 'superadmin');
        user.canAccessTools = user.canAccessTools !== undefined
          ? Boolean(user.canAccessTools)
          : (user.username === '2668' || user.role === 'superadmin');
        user.canAccessCentralPortal = user.canAccessCentralPortal !== undefined
          ? Boolean(user.canAccessCentralPortal)
          : (user.username === '2668' || user.role === 'admin' || user.role === 'superadmin');
        user.canUploadProduction = user.canUploadProduction !== undefined
          ? Boolean(user.canUploadProduction)
          : (user.username === '2668' || user.role === 'admin' || user.role === 'superadmin');
        user.assignedUnit = user.assignedUnit || '';
        user.assignedStreams = Array.isArray(user.assignedStreams) ? user.assignedStreams : [];
        req.user = user;
      } else {
        // Account disabled or deleted; kill session
        await destroySession(sessionId);
        res.clearCookie(SESSION_COOKIE_NAME);
      }
    } else {
      res.clearCookie(SESSION_COOKIE_NAME);
    }
  }
  next();
});

// Middleware: CSRF Token Verification for state-changing requests
app.use((req, res, next) => {
  const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
  if (safeMethods.includes(req.method)) {
    return next();
  }

  // Exempt unauthenticated login, public csrf fetch, extension endpoints, and external meter reading endpoints
  if (
    req.path === '/api/auth/login' ||
    req.path === '/api/auth/csrf-token' ||
    req.path.startsWith('/api/extension/') ||
    /^\/api\/vehicles\/requests\/[^/]+\/(start-trip|end-trip|diesel)$/.test(req.path)
  ) {
    return next();
  }

  if (!req.session) {
    return next(); // requireAuth will catch unauthenticated
  }

  const clientToken = req.headers['x-csrf-token'] || (req.body && req.body._csrf);
  if (!clientToken || clientToken !== req.session.csrfToken) {
    logSecurityEvent({
      eventType: 'CSRF_REJECTED',
      severity: 'WARN',
      userId: req.session.userId,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'FAILURE',
      details: { path: req.path, method: req.method }
    });
    return res.status(403).json({ error: 'CSRF validation failed. Refresh the page and try again.' });
  }

  next();
});

// Authentication Guard Middleware
function requireAuth(req, res, next) {
  if (!req.session || !req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (!req.session.mfaVerified && req.user.mfaEnabled) {
    return res.status(403).json({ error: 'MFA verification required', mfaRequired: true });
  }
  next();
}

// Admin Guard Middleware (Allows 'admin' and 'superadmin')
function requireAdmin(req, res, next) {
  if (!req.session || !req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (req.user.role !== 'admin' && req.user.role !== 'superadmin') {
    logSecurityEvent({
      eventType: 'AUTHORIZATION_FAILURE',
      severity: 'WARN',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'FAILURE',
      details: { attemptedRole: 'admin', actualRole: req.user.role, path: req.path }
    });
    return res.status(403).json({ error: 'Administrative privileges required' });
  }
  next();
}

// SuperAdmin Guard Middleware (Strictly controls /admin Control Center)
function requireSuperAdmin(req, res, next) {
  if (!req.session || !req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (req.user.role !== 'superadmin' && req.user.username !== '2668') {
    logSecurityEvent({
      eventType: 'AUTHORIZATION_FAILURE',
      severity: 'WARN',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'FAILURE',
      details: { attemptedRole: 'superadmin', actualRole: req.user.role, path: req.path }
    });
    return res.status(403).json({ error: 'Super Administrator privileges required' });
  }
  next();
}

// Reauthentication Guard (for revealing/copying passwords)
function requireReauth(req, res, next) {
  const now = Date.now();
  if (!req.session.reauthAt || (now - req.session.reauthAt > VAULT_REAUTH_WINDOW_MS)) {
    return res.status(403).json({
      error: 'Recent reauthentication required to access credential secrets',
      requiresReauth: true
    });
  }
  next();
}

// Safe Cookie Helper (supports COOKIE_DOMAIN=.rbpssk.in for shared login across subdomains like admin.rbpssk.in)
function setSessionCookie(res, sessionId) {
  const cookieOpts = {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: process.env.COOKIE_DOMAIN ? 'lax' : 'strict',
    path: '/',
    maxAge: SESSION_ABSOLUTE_TIMEOUT_MS
  };
  if (process.env.COOKIE_DOMAIN) {
    cookieOpts.domain = process.env.COOKIE_DOMAIN;
  }
  res.cookie(SESSION_COOKIE_NAME, sessionId, cookieOpts);
}

// Helper: Sanitize User for API responses
function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, altPasswordHash, mfaSecretEncrypted, recoveryCodesHashed, resetPasswordToken, resetPasswordExpires, ...safe } = user;
  return {
    ...safe,
    email: user.email || null,
    canAccessCrushing: user.canAccessCrushing !== undefined ? Boolean(user.canAccessCrushing) : (user.username === '2668' || user.role === 'superadmin'),
    canAccessAttendance: user.canAccessAttendance !== undefined ? Boolean(user.canAccessAttendance) : (user.username === '2668' || user.role === 'admin' || user.role === 'superadmin'),
    canAccessTools: user.canAccessTools !== undefined ? Boolean(user.canAccessTools) : (user.username === '2668' || user.role === 'superadmin'),
    feedbackModuleAccess: user.feedbackModuleAccess !== undefined ? Boolean(user.feedbackModuleAccess) : (user.username === '2668' || user.role === 'superadmin'),
    vehicleRoles: Array.isArray(user.vehicleRoles) ? user.vehicleRoles : ((user.username === '2668' || user.role === 'superadmin' || user.role === 'admin') ? ['user', 'gma', 'vi'] : ['user']),
    helpdeskRoles: Array.isArray(user.helpdeskRoles) ? user.helpdeskRoles : ((user.username === '2668' || user.role === 'superadmin' || user.role === 'admin') ? ['requester', 'technician', 'coordinator'] : ['requester']),
    canAccessWorkplace: user.canAccessWorkplace !== undefined ? Boolean(user.canAccessWorkplace) : true,
    workplaceSections: Array.isArray(user.workplaceSections) ? user.workplaceSections : null,
    canAccessCentralPortal: user.canAccessCentralPortal !== undefined ? Boolean(user.canAccessCentralPortal) : (user.username === '2668' || user.role === 'admin' || user.role === 'superadmin'),
    canUploadProduction: user.canUploadProduction !== undefined ? Boolean(user.canUploadProduction) : (user.username === '2668' || user.role === 'admin' || user.role === 'superadmin'),
    assignedUnit: user.assignedUnit || '',
    assignedStreams: Array.isArray(user.assignedStreams) ? user.assignedStreams : []
  };
}

// ==========================================
// 7. FILE UPLOADS WITH SHARP & STRICT GUARDS
// ==========================================
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024 // 2MB max
  },
  fileFilter: (req, file, cb) => {
    const allowedMime = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedMime.includes(file.mimetype)) {
      return cb(new Error('Invalid image file type. Only PNG, JPEG, and WebP are allowed.'));
    }
    cb(null, true);
  }
});

// Banner image upload for Portal hero cards (Max 15MB)
const bannerUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024 // 15MB max
  },
  fileFilter: (req, file, cb) => {
    const allowedMime = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/pjpeg'];
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!allowedMime.includes(file.mimetype?.toLowerCase()) && !['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
      return cb(new Error('Invalid image file type. Only PNG, JPEG, and WebP are allowed.'));
    }
    cb(null, true);
  }
});

// Excel file upload for Sugarcane Crushing import (Max 20MB)
const excelUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024 // 20MB max
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== '.xlsx' && ext !== '.xls') {
      return cb(new Error('Invalid file type. Only Excel files (.xlsx, .xls) are allowed.'));
    }
    cb(null, true);
  }
});

// ========================================== 
// 8. MODULAR API ROUTES
// ========================================== 
const createApiRouter = require('./routes');

const apiDeps = {
  readJsonFile,
  writeJsonFileAtomic,
  withFileLock,
  USERS_FILE,
  PORTALS_FILE,
  PERMISSIONS_FILE,
  CREDENTIALS_FILE,
  PERSONAL_LINKS_FILE,
  AUDIT_FILE,
  ICONS_DIR,
  DATA_DIR,
  argon2,
  ARGON2_OPTIONS,
  authenticator,
  qrcode,
  crypto,
  sharp,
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
  getUserActiveSessions,
  SESSION_COOKIE_NAME,
  VAULT_REAUTH_WINDOW_MS,
  logSecurityEvent,
  requireAuth,
  requireAdmin,
  requireSuperAdmin,
  authLimiter,
  vaultLimiter,
  globalApiLimiter,
  iconUpload: upload,
  bannerUpload,
  excelUpload,
  backupService,
  db
};

app.use('/api', createApiRouter(apiDeps));
// ==========================================
// 10. STATIC FILE SERVING & ROUTE PROTECTION
// ==========================================

// Serve public email assets (factory logo and banner for email previews)
const EMAIL_ASSETS_DIR = path.join(UPLOADS_DIR, 'email_assets');
if (fs.existsSync(EMAIL_ASSETS_DIR)) {
  app.use('/uploads/email_assets', express.static(EMAIL_ASSETS_DIR, {
    maxAge: '1d',
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    }
  }));
}

// Block direct access to data/, .env, sessions, and private uploads
app.use((req, res, next) => {
  if (req.path.startsWith('/uploads/email_assets/')) {
    return next();
  }
  const protectedPrefixes = ['/data', '/.env', '/uploads', '/backups', '/test'];
  if (protectedPrefixes.some(prefix => req.path === prefix || req.path.startsWith(prefix + '/'))) {
    return res.status(403).json({ error: 'Access to this resource is prohibited.' });
  }
  next();
});

// Mount React SPA assets if built
const FRONTEND_DIST = path.join(__dirname, 'frontend', 'dist');
if (fs.existsSync(FRONTEND_DIST)) {
  app.use(express.static(FRONTEND_DIST));
}

// Explicitly serve legacy and shared root assets
app.get('/logo.png', (req, res) => {
  res.sendFile(path.join(__dirname, 'logo.png'));
});

// Legacy direct file endpoints (kept for backwards compatibility)
app.get('/style.css', (req, res) => {
  res.sendFile(path.join(__dirname, 'style.css'));
});

app.get('/script.js', (req, res) => {
  res.sendFile(path.join(__dirname, 'script.js'));
});

// Vendor Client Assets (Chart.js & SheetJS / XLSX)
app.get('/vendor/chart.js', (req, res) => {
  res.sendFile(path.join(__dirname, 'node_modules', 'chart.js', 'dist', 'chart.umd.js'));
});

app.get('/vendor/xlsx.full.min.js', (req, res) => {
  res.sendFile(path.join(__dirname, 'node_modules', 'xlsx', 'dist', 'xlsx.full.min.js'));
});

// External Portal Logout Return Routes
app.get('/return', (req, res) => {
  res.redirect('/?source=external_logout');
});

app.get('/home', (req, res) => {
  res.redirect('/');
});

// Extension Download Package (.zip)
app.get('/downloads/rbpssk-extension.zip', (req, res) => {
  const filePath = path.join(__dirname, 'downloads', 'rbpssk-extension.zip');
  if (fs.existsSync(filePath)) {
    res.download(filePath, 'rbpssk-extension.zip');
  } else {
    res.status(404).json({ error: 'Extension package not found' });
  }
});

// Health check endpoint for AWS ALB / App Runner / Elastic Beanstalk
app.get('/api/health', async (req, res) => {
  let dbStatus = 'disconnected';
  try {
    await db.getDb();
    dbStatus = 'connected';
  } catch (e) {}
  res.json({ status: 'ok', env: NODE_ENV, uptime: Math.floor(process.uptime()), db: dbStatus });
});

// Public Contact Inquiry Endpoint for Landing Page SEO Contact Form
app.post('/api/public/contact', globalApiLimiter, async (req, res) => {
  try {
    const { name, email, phone, subject, message } = req.body || {};
    if (!name || !message) {
      return res.status(400).json({ error: 'Name and message are required.' });
    }
    const inquiry = {
      name: String(name).trim().slice(0, 120),
      email: String(email || '').trim().slice(0, 120),
      phone: String(phone || '').trim().slice(0, 25),
      subject: String(subject || 'General Inquiry').trim().slice(0, 160),
      message: String(message).trim().slice(0, 2000),
      ip: req.ip,
      createdAt: new Date()
    };
    try {
      const mongoDb = await db.getDb();
      if (mongoDb) {
        await mongoDb.collection('public_contact_inquiries').insertOne(inquiry);
      }
    } catch {}
    res.status(201).json({ success: true, message: 'Thank you! Your inquiry has been received.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit inquiry' });
  }
});

// 404 handler for unmatched API routes
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// SPA Router Fallback for all client application routes
app.use((req, res) => {
  if (req.path.startsWith('/assets/')) {
    return res.status(404).send('Asset not found');
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  if (fs.existsSync(path.join(FRONTEND_DIST, 'index.html'))) {
    res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  } else {
    res.sendFile(path.join(__dirname, 'index.html'));
  }
});

// Centralized error handler
app.use((err, req, res, next) => {
  console.error('[SERVER_ERROR]', err);
  res.status(500).json({ error: 'Internal Server Error' });
});

// ==========================================
// 11. COMMAND LINE INTERFACE UTILITIES
// ==========================================

/**
 * First Administrator Initialization CLI
 * Usage: node server.js --init-admin
 */
async function runAdminInit() {
  console.log('\n======================================================');
  console.log(' SECURE PORTAL — FIRST ADMINISTRATOR INITIALIZATION');
  console.log('======================================================\n');

  const users = await readJsonFile(USERS_FILE, []);
  const existingAdmin = users.find(u => u.role === 'admin');

  if (existingAdmin) {
    console.log(`[INFO] Administrator account already exists: '${existingAdmin.username}'`);
    console.log('To reset an administrator password, use the existing administrator account or run security tests.');
    process.exit(0);
  }

  // Read arguments or environment variables for automated setup
  const username = process.env.ADMIN_INIT_USERNAME || 'admin';
  const password = process.env.ADMIN_INIT_PASSWORD || 'Admin#2026!MasterSecureKey';
  const displayName = 'Chief Security Officer';
  const employeeId = 'EMP-SEC-001';

  if (password.length < 12) {
    console.error('[ERROR] Administrator password must be at least 12 characters.');
    process.exit(1);
  }

  const passwordHash = await argon2.hash(password, ARGON2_OPTIONS);
  const now = new Date().toISOString();

  const adminUser = {
    id: `admin-${uuidv4()}`,
    username: username.toLowerCase(),
    employeeId,
    displayName,
    department: 'Cybersecurity & Infrastructure',
    role: 'admin',
    passwordHash,
    isActive: true,
    mustChangePassword: false,
    mfaEnabled: false,
    mfaSecretEncrypted: null,
    recoveryCodesHashed: [],
    failedLoginAttempts: 0,
    lockoutUntil: null,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now
  };

  users.push(adminUser);
  await writeJsonFileAtomic(USERS_FILE, users);

  // Assign all existing portals to initial admin
  const portals = await readJsonFile(PORTALS_FILE, []);
  const permissions = await readJsonFile(PERMISSIONS_FILE, {});
  permissions[adminUser.id] = portals.map(p => p.id);
  await writeJsonFileAtomic(PERMISSIONS_FILE, permissions);

  await logSecurityEvent({
    eventType: 'ADMIN_INITIALIZED',
    severity: 'INFO',
    userId: adminUser.id,
    ip: '127.0.0.1',
    userAgent: 'CLI',
    result: 'SUCCESS',
    details: { username: adminUser.username }
  });

  console.log('[SUCCESS] Initial administrator created successfully!');
  console.log(`Username:    ${adminUser.username}`);
  console.log(`Employee ID: ${adminUser.employeeId}`);
  console.log(`Display:     ${adminUser.displayName}`);
  console.log(`Assigned:    ${permissions[adminUser.id].length} portal(s)\n`);
  process.exit(0);
}

/**
 * Key Rotation CLI Utility
 * Usage: node server.js --rotate-keys
 */
async function runKeyRotation() {
  console.log('\n======================================================');
  console.log(' SECURE PORTAL — CREDENTIAL VAULT KEY ROTATION');
  console.log('======================================================\n');

  const newVersion = process.env.PORTAL_ACTIVE_KEY_VERSION || 'v2';
  const newKey = ENCRYPTION_KEYS[newVersion];

  if (!newKey) {
    console.error(`[ERROR] Active key version '${newVersion}' is not defined in environment.`);
    process.exit(1);
  }

  const credentials = await readJsonFile(CREDENTIALS_FILE, []);
  console.log(`[INFO] Found ${credentials.length} credential records to evaluate.`);

  console.log(`[INFO] Evaluating credentials for key rotation...`);

  let rotatedCount = 0;
  for (const record of credentials) {
    if (record.encryptedPassword && record.encryptedPassword.keyVersion !== newVersion) {
      const plaintext = decryptSecret(record.encryptedPassword);
      record.encryptedPassword = encryptSecret(plaintext, newVersion);
      record.updatedAt = new Date().toISOString();
      rotatedCount++;
    }
  }

  await writeJsonFileAtomic(CREDENTIALS_FILE, credentials);
  console.log(`[SUCCESS] Re-encrypted ${rotatedCount} credential records with key '${newVersion}'.`);
  process.exit(0);
}

// Check CLI flags
if (process.argv.includes('--init-admin')) {
  runAdminInit().catch(err => {
    console.error('[CLI ERROR]', err);
    process.exit(1);
  });
} else if (process.argv.includes('--rotate-keys')) {
  runKeyRotation().catch(err => {
    console.error('[CLI ERROR]', err);
    process.exit(1);
  });
} else if (require.main === module) {
  // Prevent process crashes on unhandled errors or client socket resets
  process.on('uncaughtException', (err) => {
    console.error('[UNCAUGHT EXCEPTION]', err.stack || err);
  });

  process.on('unhandledRejection', (reason, promise) => {
    console.error('[UNHANDLED REJECTION]', reason);
  });

  const server = app.listen(PORT, HOST, () => {
    console.log(`[PORTAL] Centralized Portal System running on http://${HOST}:${PORT}`);
    console.log(`[ENV] Mode: production/dev (${NODE_ENV}) | Cookie Secure: ${COOKIE_SECURE} | Backend URL: ${BACKEND_URL}`);
    if (FRONTEND_URL) {
      console.log(`[ENV] Frontend URL: ${FRONTEND_URL}`);
    }
  });

  // Read-only WebSocket API (/ws/vehicle-meter) with optional session context for live meter queue
  const { WebSocketServer } = require('ws');
  const wssVehicleMeter = new WebSocketServer({ server, path: '/ws/vehicle-meter' });

  async function fetchVehicleMeterData() {
    try {
      const mongoDb = db && db.getDb ? await db.getDb() : null;
      if (!mongoDb) return { requests: [], logbook: [], fleet: { vehicles: [], drivers: [] } };
      const [rows, vehicles, drivers] = await Promise.all([
        mongoDb.collection('vehicle_requests')
          .find({ status: { $in: ['APPROVED', 'IN_PROGRESS', 'COMPLETED'] } })
          .sort({ updatedAt: -1, createdAt: -1 })
          .toArray(),
        mongoDb.collection('vehicle_masters').find({}).sort({ vehicleNo: 1 }).toArray(),
        mongoDb.collection('driver_masters').find({}).sort({ driverName: 1 }).toArray()
      ]);

      const requests = rows.map((r) => ({ ...r, _id: String(r._id) }));
      const logbook = requests.map((r) => ({
        id: r._id,
        requestCode: r.requestCode,
        status: r.status,
        date: r.requiredDate || '',
        vehicleNo: r.dispatch?.vehicleNo || '',
        vehicleModel: r.dispatch?.vehicleModel || '',
        fromLocation: 'कारखाना',
        toLocation: (r.locations || []).join(' / '),
        startTime: r.dispatch?.outTime || r.requiredStartTime || r.requiredTime || '',
        endTime: r.dispatch?.inTime || r.requiredEndTime || '',
        startMeter: r.dispatch?.startMeterReading ?? null,
        endMeter: r.dispatch?.endMeterReading ?? null,
        totalDistanceKm: r.dispatch?.totalDistanceKm ?? null,
        fuelLiters: r.dispatch?.dieselLiters ?? 0,
        dieselAmount: r.dispatch?.dieselAmount ?? null,
        dieselSlipNo: r.dispatch?.dieselSlipNo ?? null,
        mileageKmPerLiter: r.dispatch?.mileageKmPerLiter ?? null,
        oilLiters: 0,
        workDetails: r.requester?.work || '',
        userName: r.requester?.name || '',
        userDepartment: r.requester?.position || '',
        driverName: r.dispatch?.driverName || '',
        driverPhone: r.dispatch?.driverPhone || '',
        remarks: r.viResponse?.remarks || r.gmaReview?.remarks || ''
      }));

      const todayStr = new Date().toISOString().slice(0, 10);
      const isExpired = (d) => Boolean(d && String(d).slice(0, 10) < todayStr);
      const fleet = {
        vehicles: vehicles.map((v) => ({
          ...v,
          _id: String(v._id),
          policyExpired: isExpired(v.policyExpiryDate),
          pucExpired: isExpired(v.pucExpiryDate)
        })),
        drivers: drivers.map((d) => ({
          ...d,
          _id: String(d._id),
          licenseExpired: isExpired(d.licenseExpiryDate),
          policyExpired: isExpired(d.policyExpiryDate)
        }))
      };

      return { requests, logbook, fleet };
    } catch {
      return { requests: [], logbook: [], fleet: { vehicles: [], drivers: [] } };
    }
  }

  global.broadcastVehicleMeterUpdate = async function broadcastVehicleMeterUpdate(eventType = 'VEHICLE_QUEUE_UPDATE') {
    if (!wssVehicleMeter.clients.size) return;
    const { requests, logbook, fleet } = await fetchVehicleMeterData();
    const payload = JSON.stringify({ type: eventType, requests, logbook, fleet, timestamp: new Date().toISOString() });
    for (const client of wssVehicleMeter.clients) {
      if (client.readyState === 1) {
        try { client.send(payload); } catch {}
      }
    }
  };

  wssVehicleMeter.on('connection', async (ws, req) => {
    // Parse optional session cookie or ?sessionId= for session-aware read-only stream
    let session = null;
    try {
      const cookieHeader = String(req.headers.cookie || '');
      const cookieMatch = cookieHeader.match(new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`));
      const urlObj = new URL(req.url || '/ws/vehicle-meter', 'http://localhost');
      const sid = (cookieMatch && decodeURIComponent(cookieMatch[1])) || urlObj.searchParams.get('sessionId') || '';
      if (sid) session = await getSession(sid);
    } catch {}

    const { requests, logbook, fleet } = await fetchVehicleMeterData();
    ws.send(JSON.stringify({
      type: 'VEHICLE_QUEUE_SNAPSHOT',
      readOnly: true,
      session: { authenticated: Boolean(session), userId: session?.userId || null },
      requests,
      logbook,
      fleet,
      timestamp: new Date().toISOString()
    }));

    // Strictly read-only: only respond to ping/refresh; reject writes
    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(String(raw || '{}'));
        if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
        } else if (msg.type === 'refresh') {
          const latest = await fetchVehicleMeterData();
          ws.send(JSON.stringify({
            type: 'VEHICLE_QUEUE_SNAPSHOT',
            readOnly: true,
            requests: latest.requests,
            logbook: latest.logbook,
            fleet: latest.fleet,
            timestamp: new Date().toISOString()
          }));
        } else {
          ws.send(JSON.stringify({ type: 'ERROR', code: 'READ_ONLY', message: 'WebSocket is strictly read-only. Use HTTP PATCH for updates.' }));
        }
      } catch {}
    });
  });

  server.on('error', (err) => {
    console.error('[SERVER ERROR]', err);
  });

  server.on('clientError', (err, socket) => {
    console.warn('[CLIENT ERROR]', err.message);
    try {
      if (socket && socket.writable && !socket.destroyed) {
        socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
      } else if (socket) {
        socket.destroy();
      }
    } catch (sockErr) {
      // Ignored
    }
  });
}

module.exports = {
  app,
  readJsonFile,
  writeJsonFileAtomic,
  encryptSecret,
  decryptSecret,
  logSecurityEvent,
  createSession,
  getSession,
  updateSession,
  destroySession,
  destroyAllUserSessions,
  ARGON2_OPTIONS,
  withFileLock,
  backupService,
  db
};
