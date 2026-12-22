const express = require('express');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');
const XLSX = require('xlsx');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');

/**
 * Extended Enterprise Features Router
 * Covers: User Preferences, Portal Health & Favorites, Bulk User Excel,
 * Server Health, Audit CSV Export, SSL Monitor, Force Logout All,
 * In-App Notifications, Analytics, and Central SSO Tokens.
 */
module.exports = function createFeaturesRoutes(deps) {
  const router = express.Router();
  const {
    readJsonFile,
    writeJsonFileAtomic,
    USERS_FILE,
    PORTALS_FILE,
    PERMISSIONS_FILE,
    AUDIT_FILE,
    requireAuth,
    requireSuperAdmin,
    logSecurityEvent,
    argon2,
    ARGON2_OPTIONS,
    db
  } = deps;

  const DATA_DIR = path.join(__dirname, '..', 'data');
  const PREFS_FILE = path.join(DATA_DIR, 'user_preferences.json');
  const NOTIFICATIONS_FILE = path.join(DATA_DIR, 'notifications.json');
  const SSL_DOMAINS_FILE = path.join(DATA_DIR, 'ssl_domains.json');
  const ALERT_CONFIG_FILE = path.join(DATA_DIR, 'alert_config.json');
  const SSO_TOKENS_FILE = path.join(DATA_DIR, 'sso_tokens.json');
  const TRANSLATIONS_FILE = path.join(DATA_DIR, 'translations.json');

  const xlsxUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }
  });

  // Cached portal health map { portalId: { status, statusCode, latencyMs, checkedAt } }
  let portalHealthCache = {};
  let lastHealthSweep = 0;

  async function addNotification(targetUserId, title, message, type = 'info') {
    const list = await readJsonFile(NOTIFICATIONS_FILE, []);
    list.unshift({
      id: `notif-${uuidv4().slice(0, 8)}`,
      userId: targetUserId || 'ALL',
      title,
      message,
      type,
      readBy: [],
      createdAt: new Date().toISOString()
    });
    await writeJsonFileAtomic(NOTIFICATIONS_FILE, list.slice(0, 200));
  }

  // ==========================================
  // 1. USER PREFERENCES (Favorites, Dark Mode, Language)
  // ==========================================
  router.get('/preferences', requireAuth, async (req, res) => {
    const allPrefs = await readJsonFile(PREFS_FILE, {});
    const prefs = allPrefs[req.user.id] || {
      favoritePortalIds: [],
      theme: 'light',
      language: 'en'
    };
    res.json(prefs);
  });

  router.put('/preferences', requireAuth, async (req, res) => {
    const allPrefs = await readJsonFile(PREFS_FILE, {});
    const current = allPrefs[req.user.id] || {
      favoritePortalIds: [],
      theme: 'light',
      language: 'en'
    };

    const { favoritePortalIds, theme, language } = req.body || {};
    allPrefs[req.user.id] = {
      favoritePortalIds: Array.isArray(favoritePortalIds) ? favoritePortalIds.map(String) : current.favoritePortalIds,
      theme: theme === 'dark' ? 'dark' : (theme === 'light' ? 'light' : current.theme),
      language: language === 'mr' ? 'mr' : (language === 'en' ? 'en' : current.language),
      updatedAt: new Date().toISOString()
    };

    await writeJsonFileAtomic(PREFS_FILE, allPrefs);
    res.json({ success: true, preferences: allPrefs[req.user.id] });
  });

  // ==========================================
  // 1b. AI TRANSLATION WITH MONGODB + FILE CACHE
  // First time -> Gemini API -> saved in MongoDB; 2nd+ time -> served from DB
  // ==========================================
  router.post('/translate', requireAuth, async (req, res) => {
    const { texts = [], targetLang = 'mr' } = req.body || {};
    if (!Array.isArray(texts) || texts.length === 0) {
      return res.json({ translations: {}, source: 'empty' });
    }

    const cleanTexts = Array.from(
      new Set(texts.map((t) => String(t || '').trim()).filter(Boolean))
    ).slice(0, 60);

    if (targetLang === 'en') {
      const identity = {};
      cleanTexts.forEach((t) => { identity[t] = t; });
      return res.json({ translations: identity, source: 'identity' });
    }

    const results = {};
    const missing = [];

    // 1. Check MongoDB cache first, then JSON fallback
    let mongoCol = null;
    try {
      if (db?.getDb) {
        const mongo = await db.getDb();
        mongoCol = mongo.collection('translations');
        const cachedDocs = await mongoCol
          .find({ targetLang, sourceText: { $in: cleanTexts } })
          .toArray();
        cachedDocs.forEach((doc) => {
          results[doc.sourceText] = doc.translatedText;
        });
      }
    } catch {}

    const jsonCache = await readJsonFile(TRANSLATIONS_FILE, {});
    const langCache = jsonCache[targetLang] || {};
    cleanTexts.forEach((txt) => {
      if (!results[txt]) {
        if (langCache[txt]) {
          results[txt] = langCache[txt];
        } else {
          missing.push(txt);
        }
      }
    });

    if (missing.length === 0) {
      return res.json({ translations: results, source: 'db_cache', cachedCount: cleanTexts.length });
    }

    // 2. Call Gemini API only for uncached strings
    const apiKey = process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_TRANSLATE_MODEL || 'gemini-3.5-flash-lite';
    let apiTranslated = {};

    if (apiKey) {
      try {
        const langLabel = targetLang === 'mr' ? 'Marathi (मराठी)' : targetLang;
        const prompt = `Translate each string in the JSON array below into ${langLabel}. Keep brand names like "RBPSSK" and technical acronyms like "IT", "SOP", "QR", "SSL", "AWS" natural. Return ONLY a valid JSON object mapping each exact original string to its ${langLabel} translation.\n\n${JSON.stringify(missing)}`;

        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const geminiRes = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
          })
        });

        if (geminiRes.ok) {
          const payload = await geminiRes.json();
          const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
          const parsed = JSON.parse(rawText);
          if (parsed && typeof parsed === 'object') {
            apiTranslated = parsed;
          }
        }
      } catch (err) {
        console.warn('[TRANSLATE] Gemini API fallback:', err.message);
      }
    }

    // 3. Persist newly translated pairs to MongoDB + JSON cache
    const newRecords = [];
    missing.forEach((txt) => {
      const translated = apiTranslated[txt] ? String(apiTranslated[txt]).trim() : txt;
      results[txt] = translated;
      if (apiTranslated[txt]) {
        langCache[txt] = translated;
        newRecords.push({
          sourceText: txt,
          targetLang,
          translatedText: translated,
          model,
          createdAt: new Date().toISOString()
        });
      }
    });

    if (newRecords.length > 0) {
      jsonCache[targetLang] = langCache;
      await writeJsonFileAtomic(TRANSLATIONS_FILE, jsonCache).catch(() => {});
      if (mongoCol) {
        await Promise.all(
          newRecords.map((rec) =>
            mongoCol.updateOne(
              { sourceText: rec.sourceText, targetLang: rec.targetLang },
              { $set: rec },
              { upsert: true }
            )
          )
        ).catch(() => {});
      }
    }

    res.json({
      translations: results,
      source: newRecords.length > 0 ? 'gemini_and_db' : 'fallback',
      newlyCached: newRecords.length
    });
  });

  // ==========================================
  // 2. PORTAL HEALTH / UPTIME CHECK
  // ==========================================
  router.get('/portals/health-status', requireAuth, async (req, res) => {
    const now = Date.now();
    if (now - lastHealthSweep > 60000) {
      const portals = await readJsonFile(PORTALS_FILE, []);
      await Promise.all(
        portals.map(async (p) => {
          const url = p.url;
          if (!url || !/^https?:\/\//i.test(url)) {
            portalHealthCache[p.id] = { status: 'unknown', checkedAt: new Date().toISOString() };
            return;
          }
          const start = Date.now();
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 3000);
          try {
            const resp = await fetch(url, { method: 'HEAD', signal: controller.signal });
            portalHealthCache[p.id] = {
              status: resp.status < 500 ? 'online' : 'offline',
              statusCode: resp.status,
              latencyMs: Date.now() - start,
              checkedAt: new Date().toISOString()
            };
          } catch {
            portalHealthCache[p.id] = {
              status: 'offline',
              latencyMs: Date.now() - start,
              checkedAt: new Date().toISOString()
            };
          } finally {
            clearTimeout(timer);
          }
        })
      );
      lastHealthSweep = now;
    }
    res.json({ statuses: portalHealthCache });
  });

  // ==========================================
  // 3. IN-APP NOTIFICATIONS
  // ==========================================
  router.get('/notifications', requireAuth, async (req, res) => {
    const list = await readJsonFile(NOTIFICATIONS_FILE, []);
    const mine = list
      .filter((n) => n.userId === 'ALL' || n.userId === req.user.id)
      .slice(0, 25)
      .map((n) => ({
        ...n,
        isRead: Array.isArray(n.readBy) && n.readBy.includes(req.user.id)
      }));
    const unreadCount = mine.filter((n) => !n.isRead).length;
    res.json({ notifications: mine, unreadCount });
  });

  router.post('/notifications/:id/read', requireAuth, async (req, res) => {
    const list = await readJsonFile(NOTIFICATIONS_FILE, []);
    const target = list.find((n) => n.id === req.params.id);
    if (target) {
      if (!Array.isArray(target.readBy)) target.readBy = [];
      if (!target.readBy.includes(req.user.id)) target.readBy.push(req.user.id);
      await writeJsonFileAtomic(NOTIFICATIONS_FILE, list);
    }
    res.json({ success: true });
  });

  router.post('/notifications/read-all', requireAuth, async (req, res) => {
    const list = await readJsonFile(NOTIFICATIONS_FILE, []);
    list.forEach((n) => {
      if (n.userId === 'ALL' || n.userId === req.user.id) {
        if (!Array.isArray(n.readBy)) n.readBy = [];
        if (!n.readBy.includes(req.user.id)) n.readBy.push(req.user.id);
      }
    });
    await writeJsonFileAtomic(NOTIFICATIONS_FILE, list);
    res.json({ success: true });
  });

  // ==========================================
  // 4. CENTRAL SSO TOKEN (For eProcurement / External RBPSSK Apps)
  // ==========================================
  router.post('/sso/token', requireAuth, async (req, res) => {
    const { targetApp = 'external' } = req.body || {};
    const token = crypto.randomBytes(24).toString('hex');
    const tokens = await readJsonFile(SSO_TOKENS_FILE, []);
    const now = Date.now();
    const active = tokens.filter((t) => new Date(t.expiresAt).getTime() > now);
    active.push({
      token,
      userId: req.user.id,
      username: req.user.username,
      displayName: req.user.displayName,
      email: req.user.email,
      role: req.user.role,
      targetApp: String(targetApp).slice(0, 64),
      expiresAt: new Date(now + 2 * 60 * 1000).toISOString()
    });
    await writeJsonFileAtomic(SSO_TOKENS_FILE, active);
    await logSecurityEvent({
      eventType: 'SSO_TOKEN_ISSUED',
      severity: 'INFO',
      userId: req.user.id,
      ip: req.ip,
      result: 'SUCCESS',
      details: { targetApp: String(targetApp).slice(0, 64) }
    }).catch(() => {});
    res.json({ success: true, ssoToken: token, expiresInSeconds: 120 });
  });

  router.post('/sso/verify', async (req, res) => {
    const { ssoToken } = req.body || {};
    if (!ssoToken) return res.status(400).json({ error: 'ssoToken is required' });
    const tokens = await readJsonFile(SSO_TOKENS_FILE, []);
    const idx = tokens.findIndex((t) => t.token === ssoToken);
    if (idx === -1) return res.status(401).json({ error: 'Invalid or expired SSO token' });
    const match = tokens[idx];
    tokens.splice(idx, 1);
    await writeJsonFileAtomic(SSO_TOKENS_FILE, tokens);
    if (new Date(match.expiresAt).getTime() < Date.now()) {
      return res.status(401).json({ error: 'SSO token expired' });
    }
    res.json({
      success: true,
      user: {
        id: match.userId,
        username: match.username,
        displayName: match.displayName,
        email: match.email,
        role: match.role
      }
    });
  });

  // ==========================================
  // 5. BULK USER EXCEL IMPORT / SAMPLE (Admin)
  // ==========================================
  router.get('/admin/users/sample-xlsx', requireSuperAdmin, async (req, res) => {
    const sampleRows = [
      {
        username: '3001',
        displayName: 'Ramesh Patil',
        email: 'ramesh.patil@rbpssk.in',
        department: 'IT',
        designation: 'System Engineer',
        role: 'user',
        password: 'User@12345',
        isActive: 'T'
      },
      {
        username: '3002',
        displayName: 'Sunita Deshmukh',
        email: 'sunita.d@rbpssk.in',
        department: 'Purchase',
        designation: 'Purchase Officer',
        role: 'admin',
        password: 'User@12345',
        isActive: 'T'
      }
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    ws['!cols'] = [
      { wch: 16 }, { wch: 24 }, { wch: 28 }, { wch: 18 },
      { wch: 22 }, { wch: 12 }, { wch: 16 }, { wch: 10 }
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Users');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="users_sample.xlsx"');
    res.send(buffer);
  });

  router.post('/admin/users/import-xlsx', requireSuperAdmin, (req, res, next) => {
    xlsxUpload.single('file')(req, res, (err) => {
      if (err) return res.status(400).json({ error: err.message });
      next();
    });
  }, async (req, res) => {
    if (!req.file?.buffer) return res.status(400).json({ error: 'Please upload an .xlsx file' });
    try {
      const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      if (!rows.length) return res.status(400).json({ error: 'Spreadsheet is empty' });

      const users = await readJsonFile(USERS_FILE, []);
      let createdCount = 0;
      let updatedCount = 0;
      const errors = [];

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const username = String(r.username || '').trim();
        if (!username) {
          errors.push(`Row ${i + 2}: Missing username`);
          continue;
        }
        const existing = users.find((u) => String(u.username).toLowerCase() === username.toLowerCase());
        const isActive = ['t', 'true', '1', 'yes', ''].includes(String(r.isActive).trim().toLowerCase());
        const role = ['superadmin', 'admin', 'user'].includes(String(r.role).trim().toLowerCase())
          ? String(r.role).trim().toLowerCase()
          : 'user';

        if (existing) {
          if (r.displayName) existing.displayName = String(r.displayName).trim();
          if (r.email) existing.email = String(r.email).trim();
          if (r.department) existing.department = String(r.department).trim();
          if (r.designation) existing.designation = String(r.designation).trim();
          existing.role = role;
          existing.isActive = isActive;
          existing.updatedAt = new Date().toISOString();
          if (db?.updateUser) await db.updateUser(existing.id, existing).catch(() => {});
          updatedCount++;
        } else {
          const rawPwd = String(r.password || 'Rbpssk@12345').trim();
          const passwordHash = await argon2.hash(rawPwd, ARGON2_OPTIONS);
          const newUser = {
            id: `user-${uuidv4()}`,
            username,
            displayName: String(r.displayName || username).trim(),
            email: String(r.email || '').trim(),
            department: String(r.department || 'General').trim(),
            designation: String(r.designation || 'Employee').trim(),
            role,
            passwordHash,
            isActive,
            mfaEnabled: false,
            canAccessTools: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
          users.push(newUser);
          if (db?.createUser) await db.createUser(newUser).catch(() => {});
          createdCount++;
        }
      }

      await writeJsonFileAtomic(USERS_FILE, users);
      await logSecurityEvent({
        eventType: 'USERS_BULK_XLSX_IMPORTED',
        severity: 'INFO',
        userId: req.user.id,
        ip: req.ip,
        result: 'SUCCESS',
        details: { createdCount, updatedCount }
      });

      res.json({ success: true, createdCount, updatedCount, errors: errors.slice(0, 20) });
    } catch (err) {
      res.status(500).json({ error: err.message || 'Failed to import users' });
    }
  });

  // ==========================================
  // 6. SERVER HEALTH, ANALYTICS, AUDIT CSV, SSL MONITOR, FORCE LOGOUT
  // ==========================================
  router.get('/admin/system/health', requireSuperAdmin, async (req, res) => {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    let diskInfo = 'N/A';
    try {
      if (process.platform !== 'win32') {
        diskInfo = execSync("df -h / | awk 'NR==2 {print $3 \" / \" $2 \" (\" $5 \")\"}'").toString().trim();
      }
    } catch {}

    let dbStatus = 'disconnected';
    try {
      if (db?.getDb) {
        await db.getDb();
        dbStatus = 'connected';
      }
    } catch {}

    const backupsDir = path.join(os.homedir(), 'backups');
    let lastBackup = null;
    try {
      if (fs.existsSync(backupsDir)) {
        const stat = fs.statSync(backupsDir);
        lastBackup = stat.mtime.toISOString();
      }
    } catch {}

    res.json({
      uptimeSeconds: Math.floor(process.uptime()),
      nodeVersion: process.version,
      platform: `${os.type()} ${os.release()}`,
      cpuLoadAvg: os.loadavg()[0]?.toFixed(2) || '0.00',
      cpuCount: os.cpus().length,
      memoryUsedMB: Math.round(usedMem / 1024 / 1024),
      memoryTotalMB: Math.round(totalMem / 1024 / 1024),
      memoryPercent: Math.round((usedMem / totalMem) * 100),
      diskUsage: diskInfo,
      dbStatus,
      lastBackup
    });
  });

  router.get('/admin/analytics/summary', requireSuperAdmin, async (req, res) => {
    const events = await readJsonFile(AUDIT_FILE, []);
    const users = await readJsonFile(USERS_FILE, []);
    const portals = await readJsonFile(PORTALS_FILE, []);

    const last7Days = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      last7Days[d] = { date: d, logins: 0, failures: 0 };
    }

    events.forEach((ev) => {
      const day = String(ev.timestamp || '').slice(0, 10);
      if (last7Days[day]) {
        if (ev.eventType === 'LOGIN_SUCCESS') last7Days[day].logins++;
        if (ev.eventType === 'LOGIN_FAILED') last7Days[day].failures++;
      }
    });

    res.json({
      totalUsers: users.length,
      activeUsers: users.filter((u) => u.isActive !== false).length,
      totalPortals: portals.length,
      dailyStats: Object.values(last7Days)
    });
  });

  router.get('/admin/audit/export-csv', requireSuperAdmin, async (req, res) => {
    const events = await readJsonFile(AUDIT_FILE, []);
    const header = 'timestamp,eventType,severity,userId,ip,result\n';
    const sanitizeCsvCell = (val) => {
      let s = String(val ?? '').replace(/"/g, '""');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s}"`;
    };
    const lines = events.slice(0, 1000).map((e) =>
      [e.timestamp, e.eventType, e.severity, e.userId || '', e.ip || '', e.result || '']
        .map(sanitizeCsvCell)
        .join(',')
    );
    await logSecurityEvent({
      eventType: 'AUDIT_LOGS_EXPORTED_CSV',
      severity: 'INFO',
      userId: req.user.id,
      ip: req.ip,
      result: 'SUCCESS'
    }).catch(() => {});
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="audit_logs_${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(header + lines.join('\n'));
  });

  router.post('/admin/security/force-logout-all', requireSuperAdmin, async (req, res) => {
    const sessionsDir = path.join(DATA_DIR, 'sessions');
    let cleared = 0;
    try {
      if (fs.existsSync(sessionsDir)) {
        const files = fs.readdirSync(sessionsDir);
        files.forEach((f) => {
          fs.unlinkSync(path.join(sessionsDir, f));
          cleared++;
        });
      }
      if (db?.getDb) {
        const mongo = await db.getDb();
        await mongo.collection('portal_sessions').deleteMany({});
      }
    } catch {}

    await logSecurityEvent({
      eventType: 'FORCE_LOGOUT_ALL',
      severity: 'CRITICAL',
      userId: req.user.id,
      ip: req.ip,
      result: 'SUCCESS',
      details: { clearedSessions: cleared }
    });

    res.json({ success: true, clearedSessions: cleared });
  });

  // SSL & Domain Expiry Monitor
  router.get('/admin/ssl-domains', requireSuperAdmin, async (req, res) => {
    const defaults = [
      { id: 'dom-1', domain: 'rbpssk.in', expiryDate: '2027-03-17', sslExpiry: '2027-03-17', notes: 'Main Portal (EC2 + Certbot)' },
      { id: 'dom-2', domain: 'rbpssk-eprocurement.amplify.app', expiryDate: 'Managed', sslExpiry: 'Managed', notes: 'eProcurement Frontend (Amplify)' }
    ];
    const list = await readJsonFile(SSL_DOMAINS_FILE, defaults);
    res.json({ domains: list });
  });

  router.post('/admin/ssl-domains', requireSuperAdmin, async (req, res) => {
    const { domain, expiryDate, sslExpiry, notes } = req.body || {};
    if (!domain) return res.status(400).json({ error: 'Domain is required' });
    const list = await readJsonFile(SSL_DOMAINS_FILE, []);
    list.push({
      id: `dom-${uuidv4().slice(0, 6)}`,
      domain: String(domain).trim(),
      expiryDate: String(expiryDate || '').trim(),
      sslExpiry: String(sslExpiry || '').trim(),
      notes: String(notes || '').trim()
    });
    await writeJsonFileAtomic(SSL_DOMAINS_FILE, list);
    res.json({ success: true, domains: list });
  });

  // Telegram / Webhook Alert Config
  router.get('/admin/alerts/config', requireSuperAdmin, async (req, res) => {
    const cfg = await readJsonFile(ALERT_CONFIG_FILE, {
      webhookUrl: '',
      telegramBotToken: '',
      telegramChatId: '',
      notifyOnNewDeviceLogin: true,
      notifyOnBackup: true
    });
    res.json(cfg);
  });

  router.put('/admin/alerts/config', requireSuperAdmin, async (req, res) => {
    const current = await readJsonFile(ALERT_CONFIG_FILE, {});
    const {
      webhookUrl = current.webhookUrl || '',
      telegramBotToken = current.telegramBotToken || '',
      telegramChatId = current.telegramChatId || '',
      notifyOnNewDeviceLogin = current.notifyOnNewDeviceLogin ?? true,
      notifyOnBackup = current.notifyOnBackup ?? true
    } = req.body || {};

    const updated = {
      webhookUrl: String(webhookUrl).trim(),
      telegramBotToken: String(telegramBotToken).trim(),
      telegramChatId: String(telegramChatId).trim(),
      notifyOnNewDeviceLogin: Boolean(notifyOnNewDeviceLogin),
      notifyOnBackup: Boolean(notifyOnBackup),
      updatedAt: new Date().toISOString()
    };
    await writeJsonFileAtomic(ALERT_CONFIG_FILE, updated);
    await logSecurityEvent({
      eventType: 'ALERT_CONFIG_UPDATED',
      severity: 'WARN',
      userId: req.user.id,
      ip: req.ip,
      result: 'SUCCESS'
    }).catch(() => {});
    res.json({ success: true, config: updated });
  });

  router.addNotification = addNotification;
  return router;
};
