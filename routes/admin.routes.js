const express = require('express');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const XLSX = require('xlsx');
const multer = require('multer');

/**
 * Modular Administrator Router
 * Controls Portals CRUD, Icon Uploads, User Accounts, Permissions Matrix,
 * HMAC Audit Logs, and User Personal Links Oversight.
 */
module.exports = function createAdminRoutes(deps) {
  const router = express.Router();
  const {
    readJsonFile,
    writeJsonFileAtomic,
    USERS_FILE,
    PORTALS_FILE,
    PERMISSIONS_FILE,
    CREDENTIALS_FILE,
    PERSONAL_LINKS_FILE,
    AUDIT_FILE,
    ICONS_DIR,
    argon2,
    ARGON2_OPTIONS,
    validatePasswordComplexity,
    sanitizeUser,
    destroyAllUserSessions,
    requireAdmin,
    requireSuperAdmin,
    logSecurityEvent,
    iconUpload,
    bannerUpload,
    sharp,
    db
  } = deps;

  const BANNERS_DIR = path.join(__dirname, '..', 'uploads', 'portal-banners');
  if (!fs.existsSync(BANNERS_DIR)) {
    try { fs.mkdirSync(BANNERS_DIR, { recursive: true }); } catch (e) {}
  }

  const xlsxUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }
  });

  // Helper to handle optional icon file uploads in multipart forms
  const uploadIconMiddleware = (req, res, next) => {
    if (iconUpload) {
      iconUpload.single('icon')(req, res, (err) => {
        if (err) {
          return res.status(400).json({ error: err.message });
        }
        next();
      });
    } else {
      next();
    }
  };

  const parseBool = (val, defaultVal) => {
    if (val === undefined || val === null || val === '') return defaultVal;
    if (val === false || val === 'false' || val === 0 || val === '0') return false;
    if (val === true || val === 'true' || val === 1 || val === '1') return true;
    return Boolean(val);
  };

  // Enforce requireSuperAdmin on all /api/admin/* sub-routes (Exclusive to Super Administrator)
  router.use(requireSuperAdmin || requireAdmin);

  // ==========================================
  // 1. OVERVIEW & SYSTEM METRICS
  // ==========================================
  router.get('/overview', async (req, res) => {
    const users = await readJsonFile(USERS_FILE, []);
    const portals = await readJsonFile(PORTALS_FILE, []);
    const credentials = await readJsonFile(CREDENTIALS_FILE, []);
    const permissions = await readJsonFile(PERMISSIONS_FILE, {});

    const activeUsers = users.filter(u => u.isActive).length;
    const lockedUsers = users.filter(u => u.lockoutUntil && new Date(u.lockoutUntil) > new Date()).length;
    const mfaUsers = users.filter(u => u.mfaEnabled).length;

    let auditCount = 0;
    try {
      if (db && db.auditLogs) {
        auditCount = await db.auditLogs.countDocuments();
      } else {
        const rawEvents = await readJsonFile(AUDIT_FILE, []);
        auditCount = rawEvents.length;
      }
    } catch (e) {}

    res.json({
      totalPortals: portals.length,
      activePortals: portals.filter(p => p.isActive).length,
      totalUsers: users.length,
      activeUsers,
      lockedUsers,
      mfaUsers,
      totalCredentials: credentials.length,
      totalEvents: auditCount,
      metrics: {
        totalPortals: portals.length,
        activePortals: portals.filter(p => p.isActive).length,
        totalUsers: users.length,
        activeUsers,
        lockedUsers,
        mfaUsers,
        totalCredentialsStored: credentials.length,
        totalEvents: auditCount
      }
    });
  });

  // ==========================================
  // 2. PORTALS MANAGEMENT
  // ==========================================
  router.get('/portals', async (req, res) => {
    const portals = await readJsonFile(PORTALS_FILE, []);
    const permissions = await readJsonFile(PERMISSIONS_FILE, {});

    const portalsWithStats = portals.map(p => {
      let assignedCount = 0;
      Object.values(permissions).forEach(allowedList => {
        if (Array.isArray(allowedList) && allowedList.includes(p.id)) {
          assignedCount++;
        }
      });
      const finalUrl = p.url || p.targetUrl || '';
      return { ...p, url: finalUrl, targetUrl: finalUrl, assignedUsersCount: assignedCount };
    });

    res.json({ portals: portalsWithStats });
  });

  // Upload Portal Icon Endpoint (Must precede /portals/:id)
  router.post('/portals/upload-icon', (req, res) => {
    const uploader = iconUpload.fields([
      { name: 'icon', maxCount: 1 },
      { name: 'file', maxCount: 1 },
      { name: 'image', maxCount: 1 }
    ]);

    uploader(req, res, async (err) => {
      if (err) {
        await logSecurityEvent({
          eventType: 'UPLOAD_REJECTED',
          severity: 'WARN',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'FAILURE',
          details: { error: err.message }
        });
        return res.status(400).json({ error: err.message });
      }

      const uploadedFile = req.file || req.files?.['icon']?.[0] || req.files?.['file']?.[0] || req.files?.['image']?.[0];
      if (!uploadedFile) {
        return res.status(400).json({ error: 'No image file uploaded' });
      }

      try {
        const iconFilename = `icon-${uuidv4()}.png`;
        const targetPath = path.join(ICONS_DIR, iconFilename);

        await sharp(uploadedFile.buffer)
          .resize(128, 128, { fit: 'inside', withoutEnlargement: true })
          .png({ compressionLevel: 9 })
          .toFile(targetPath);

        const iconUrl = `/api/portals/icons/${iconFilename}`;

        await logSecurityEvent({
          eventType: 'UPLOAD_SUCCESS',
          severity: 'INFO',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'SUCCESS',
          details: { filename: iconFilename }
        });

        res.json({ success: true, iconUrl });
      } catch (processError) {
        await logSecurityEvent({
          eventType: 'UPLOAD_REJECTED',
          severity: 'WARN',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'FAILURE',
          details: { reason: 'Corrupted image buffer or validation failure' }
        });
        res.status(400).json({ error: 'Uploaded file is not a valid image or could not be processed.' });
      }
    });
  });

  // Upload Portal Banner Endpoint (Must precede /portals/:id)
  router.post('/portals/upload-banner', (req, res) => {
    const uploader = (bannerUpload || iconUpload).fields([
      { name: 'banner', maxCount: 1 },
      { name: 'file', maxCount: 1 },
      { name: 'image', maxCount: 1 }
    ]);

    uploader(req, res, async (err) => {
      if (err) {
        await logSecurityEvent({
          eventType: 'BANNER_UPLOAD_REJECTED',
          severity: 'WARN',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'FAILURE',
          details: { error: err.message }
        });
        return res.status(400).json({ error: err.message });
      }

      const uploadedFile = req.file || req.files?.['banner']?.[0] || req.files?.['file']?.[0] || req.files?.['image']?.[0];
      if (!uploadedFile) {
        return res.status(400).json({ error: 'No banner image file uploaded' });
      }

      try {
        const bannerFilename = `banner-${uuidv4()}.png`;
        const targetPath = path.join(BANNERS_DIR, bannerFilename);

        await sharp(uploadedFile.buffer)
          .resize(1920, 1080, { fit: 'inside', withoutEnlargement: true })
          .png({ compressionLevel: 8 })
          .toFile(targetPath);

        const bannerUrl = `/api/portals/banners/${bannerFilename}`;

        await logSecurityEvent({
          eventType: 'BANNER_UPLOAD_SUCCESS',
          severity: 'INFO',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'SUCCESS',
          details: { filename: bannerFilename }
        });

        res.json({ success: true, bannerUrl });
      } catch (processError) {
        await logSecurityEvent({
          eventType: 'BANNER_UPLOAD_REJECTED',
          severity: 'WARN',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'FAILURE',
          details: { reason: 'Corrupted banner image buffer or validation failure' }
        });
        res.status(400).json({ error: 'Uploaded file is not a valid image or could not be processed.' });
      }
    });
  });

  router.get('/portals/:id', async (req, res) => {
    const portalId = req.params.id;
    let portal = null;
    try {
      const mongoDb = require('../lib/mongo_db');
      portal = await mongoDb.getPortalById(portalId);
    } catch (e) {}

    if (!portal) {
      const portals = await readJsonFile(PORTALS_FILE, []);
      portal = portals.find(p => p.id === portalId);
    }

    if (!portal) {
      return res.status(404).json({ error: 'Portal not found' });
    }

    const permissions = await readJsonFile(PERMISSIONS_FILE, {});
    let assignedUsersCount = 0;
    Object.values(permissions).forEach(allowedIds => {
      if (Array.isArray(allowedIds) && allowedIds.includes(portal.id)) {
        assignedUsersCount++;
      }
    });

    res.json({ portal: { ...portal, assignedUsersCount } });
  });

  router.post('/portals', uploadIconMiddleware, async (req, res) => {
    const body = req.body || {};
    const {
      name,
      subtitle,
      description,
      url,
      category,
      department,
      owner,
      contactPerson,
      supportEmail,
      supportPhone,
      instructions,
      notes,
      bannerImage,
      icon,
      vaultEnabled,
      openInNewTab,
      links,
      displayOrder,
      isActive
    } = body;

    if (!name || !url) {
      return res.status(400).json({ error: 'Portal name and destination URL are required' });
    }

    try {
      const parsed = new URL(url);
      if (!['https:', 'http:'].includes(parsed.protocol)) {
        return res.status(400).json({ error: 'URL must use https:// or http:// protocol' });
      }
    } catch (e) {
      return res.status(400).json({ error: 'Invalid URL format' });
    }

    let finalIcon = icon ? String(icon).trim() : 'globe';
    if (req.file && sharp) {
      try {
        const iconFilename = `icon-${uuidv4()}.png`;
        const targetPath = path.join(ICONS_DIR, iconFilename);
        await sharp(req.file.buffer)
          .resize(128, 128, { fit: 'inside', withoutEnlargement: true })
          .png({ compressionLevel: 9 })
          .toFile(targetPath);
        finalIcon = `/api/portals/icons/${iconFilename}`;
      } catch (err) {
        console.warn('[ADMIN] Failed to process uploaded icon image:', err.message);
      }
    }

    let parsedLinks = [];
    if (Array.isArray(links)) {
      parsedLinks = links;
    } else if (typeof links === 'string' && links.trim()) {
      try {
        const parsed = JSON.parse(links);
        if (Array.isArray(parsed)) parsedLinks = parsed;
      } catch (e) {}
    }

    const portals = await readJsonFile(PORTALS_FILE, []);
    const cleanUrl = String(url).trim();
    const newPortal = {
      id: `portal-${uuidv4().substring(0, 8)}`,
      name: String(name).trim().substring(0, 100),
      subtitle: subtitle ? String(subtitle).trim().substring(0, 200) : '',
      description: description ? String(description).trim().substring(0, 5000) : '',
      url: cleanUrl,
      targetUrl: cleanUrl,
      category: category ? String(category).trim().substring(0, 50) : 'General',
      department: department ? String(department).trim().substring(0, 50) : 'All Employees',
      owner: owner ? String(owner).trim() : '',
      contactPerson: contactPerson ? String(contactPerson).trim() : '',
      supportEmail: supportEmail ? String(supportEmail).trim() : '',
      supportPhone: supportPhone ? String(supportPhone).trim() : '',
      instructions: instructions ? String(instructions).trim() : '',
      notes: notes ? String(notes).trim() : '',
      bannerImage: bannerImage ? String(bannerImage).trim() : '',
      icon: finalIcon,
      vaultEnabled: parseBool(vaultEnabled, true),
      openInNewTab: parseBool(openInNewTab, true),
      links: parsedLinks,
      displayOrder: parseInt(displayOrder, 10) || (portals.length + 1),
      isActive: parseBool(isActive, true),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    portals.push(newPortal);
    await writeJsonFileAtomic(PORTALS_FILE, portals);

    try {
      const mongoDb = require('../lib/mongo_db');
      await mongoDb.savePortal(newPortal);
    } catch (e) {}

    await logSecurityEvent({
      eventType: 'PORTAL_CREATED',
      severity: 'INFO',
      userId: req.user.id,
      resourceId: newPortal.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { portalName: newPortal.name }
    });

    res.status(201).json({ portal: newPortal });
  });

  const handlePortalUpdate = async (req, res) => {
    const portalId = req.params.id;
    const body = req.body || {};
    const {
      name,
      subtitle,
      description,
      url,
      category,
      department,
      owner,
      contactPerson,
      supportEmail,
      supportPhone,
      instructions,
      notes,
      bannerImage,
      icon,
      vaultEnabled,
      openInNewTab,
      links,
      displayOrder,
      isActive
    } = body;

    const portals = await readJsonFile(PORTALS_FILE, []);
    const portal = portals.find(p => p.id === portalId);
    if (!portal) {
      return res.status(404).json({ error: 'Portal not found' });
    }

    if (url) {
      try {
        const parsed = new URL(url);
        if (!['https:', 'http:'].includes(parsed.protocol)) {
          return res.status(400).json({ error: 'URL must use https:// or http:// protocol' });
        }
        portal.url = String(url).trim();
        portal.targetUrl = portal.url;
      } catch (e) {
        return res.status(400).json({ error: 'Invalid URL format' });
      }
    } else {
      portal.url = portal.url || portal.targetUrl || '';
      portal.targetUrl = portal.url;
    }

    if (name) portal.name = String(name).trim().substring(0, 100);
    if (subtitle !== undefined) portal.subtitle = String(subtitle).trim().substring(0, 200);
    if (description !== undefined) portal.description = String(description).trim().substring(0, 5000);
    if (category !== undefined) portal.category = String(category).trim().substring(0, 50);
    if (department !== undefined) portal.department = String(department).trim().substring(0, 50);
    if (owner !== undefined) portal.owner = String(owner).trim();
    if (contactPerson !== undefined) portal.contactPerson = String(contactPerson).trim();
    if (supportEmail !== undefined) portal.supportEmail = String(supportEmail).trim();
    if (supportPhone !== undefined) portal.supportPhone = String(supportPhone).trim();
    if (instructions !== undefined) portal.instructions = String(instructions).trim();
    if (notes !== undefined) portal.notes = String(notes).trim();
    if (bannerImage !== undefined) portal.bannerImage = String(bannerImage).trim();

    if (req.file && sharp) {
      try {
        const iconFilename = `icon-${uuidv4()}.png`;
        const targetPath = path.join(ICONS_DIR, iconFilename);
        await sharp(req.file.buffer)
          .resize(128, 128, { fit: 'inside', withoutEnlargement: true })
          .png({ compressionLevel: 9 })
          .toFile(targetPath);
        portal.icon = `/api/portals/icons/${iconFilename}`;
      } catch (err) {
        console.warn('[ADMIN] Failed to process uploaded icon image:', err.message);
      }
    } else if (icon !== undefined) {
      portal.icon = String(icon).trim();
    }

    if (vaultEnabled !== undefined) portal.vaultEnabled = parseBool(vaultEnabled, portal.vaultEnabled);
    if (openInNewTab !== undefined) portal.openInNewTab = parseBool(openInNewTab, portal.openInNewTab);

    if (Array.isArray(links)) {
      portal.links = links;
    } else if (typeof links === 'string' && links.trim()) {
      try {
        const parsed = JSON.parse(links);
        if (Array.isArray(parsed)) portal.links = parsed;
      } catch (e) {}
    }

    if (displayOrder !== undefined) portal.displayOrder = parseInt(displayOrder, 10) || portal.displayOrder;
    if (isActive !== undefined) portal.isActive = parseBool(isActive, portal.isActive);
    portal.updatedAt = new Date().toISOString();

    await writeJsonFileAtomic(PORTALS_FILE, portals);

    try {
      const mongoDb = require('../lib/mongo_db');
      await mongoDb.updatePortal(portal.id, portal);
    } catch (e) {}

    await logSecurityEvent({
      eventType: 'PORTAL_UPDATED',
      severity: 'INFO',
      userId: req.user.id,
      resourceId: portal.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { portalName: portal.name, isActive: portal.isActive }
    });

    res.json({ portal });
  };

  router.put('/portals/:id', uploadIconMiddleware, handlePortalUpdate);
  router.post('/portals/:id', uploadIconMiddleware, handlePortalUpdate);

  router.delete('/portals/:id', async (req, res) => {
    const portalId = req.params.id;
    const portals = await readJsonFile(PORTALS_FILE, []);
    const portalIndex = portals.findIndex(p => p.id === portalId);

    if (portalIndex === -1) {
      return res.status(404).json({ error: 'Portal not found' });
    }

    const deletedPortal = portals.splice(portalIndex, 1)[0];
    await writeJsonFileAtomic(PORTALS_FILE, portals);

    try {
      const mongoDb = require('../lib/mongo_db');
      await mongoDb.deletePortal(portalId);
    } catch (e) {}

    const permissions = await readJsonFile(PERMISSIONS_FILE, {});
    let modified = false;
    Object.keys(permissions).forEach(uId => {
      if (Array.isArray(permissions[uId]) && permissions[uId].includes(portalId)) {
        permissions[uId] = permissions[uId].filter(id => id !== portalId);
        modified = true;
      }
    });
    if (modified) {
      await writeJsonFileAtomic(PERMISSIONS_FILE, permissions);
    }

    await logSecurityEvent({
      eventType: 'PORTAL_DELETED',
      severity: 'WARN',
      userId: req.user.id,
      resourceId: portalId,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { portalName: deletedPortal.name }
    });

    res.json({ success: true, message: 'Portal successfully deleted' });
  });

  // ==========================================
  // 3. USER MANAGEMENT
  // ==========================================
  router.get('/users', async (req, res) => {
    const users = await readJsonFile(USERS_FILE, []);
    res.json({ users: users.map(sanitizeUser) });
  });

  router.post('/users', async (req, res) => {
    const { username, employeeId, displayName, department, role, email, password, mustChangePassword, canAccessCrushing, canAccessAttendance, canAccessTools, canAccessCentralPortal, canUploadProduction, assignedUnit, assignedStreams } = req.body;

    if (!username || !password || !displayName) {
      return res.status(400).json({ error: 'Username, display name, and password are required' });
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
      return res.status(400).json({ error: 'Invalid email address format' });
    }

    const pwdCheck = validatePasswordComplexity(password);
    if (!pwdCheck.valid) {
      return res.status(400).json({ error: pwdCheck.error });
    }

    const cleanUsername = username.trim().toLowerCase();
    const users = await readJsonFile(USERS_FILE, []);

    if (users.some(u => u.username.toLowerCase() === cleanUsername)) {
      return res.status(400).json({ error: 'Username already exists' });
    }

    const passwordHash = await argon2.hash(password, ARGON2_OPTIONS);
    const now = new Date().toISOString();

    const newUser = {
      id: `user-${uuidv4()}`,
      username: cleanUsername,
      employeeId: employeeId ? String(employeeId).trim() : '',
      displayName: String(displayName).trim().substring(0, 100),
      department: department ? String(department).trim().substring(0, 50) : 'General',
      email: email ? String(email).trim().toLowerCase() : null,
      role: ['superadmin', 'admin'].includes(role) ? role : 'user',
      canAccessCrushing: canAccessCrushing !== undefined ? Boolean(canAccessCrushing) : (cleanUsername === '2668' || role === 'superadmin'),
      canAccessAttendance: canAccessAttendance !== undefined ? Boolean(canAccessAttendance) : (cleanUsername === '2668' || role === 'admin' || role === 'superadmin'),
      canAccessTools: canAccessTools !== undefined ? Boolean(canAccessTools) : (cleanUsername === '2668' || role === 'superadmin'),
      canAccessCentralPortal: canAccessCentralPortal !== undefined ? Boolean(canAccessCentralPortal) : (cleanUsername === '2668' || role === 'admin' || role === 'superadmin'),
      canUploadProduction: canUploadProduction !== undefined ? Boolean(canUploadProduction) : (cleanUsername === '2668' || role === 'admin' || role === 'superadmin'),
      assignedUnit: assignedUnit ? String(assignedUnit).trim() : '',
      assignedStreams: Array.isArray(assignedStreams) ? assignedStreams.map(s => String(s).trim()).filter(Boolean) : [],
      passwordHash,
      isActive: true,
      mustChangePassword: mustChangePassword !== false,
      mfaEnabled: false,
      mfaSecretEncrypted: null,
      recoveryCodesHashed: [],
      failedLoginAttempts: 0,
      lockoutUntil: null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now
    };

    users.push(newUser);
    await writeJsonFileAtomic(USERS_FILE, users);
    if (deps.db && deps.db.saveUser) {
      await deps.db.saveUser(newUser).catch(() => {});
    }

    await logSecurityEvent({
      eventType: 'ACCOUNT_CREATED',
      severity: 'INFO',
      userId: req.user.id,
      targetUserId: newUser.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { username: newUser.username, role: newUser.role }
    });

    res.status(201).json({ user: sanitizeUser(newUser) });
  });

  router.put('/users/:id', async (req, res) => {
    const userId = req.params.id;
    const { displayName, employeeId, department, role, email, isActive, canAccessCrushing, canAccessAttendance, canAccessTools, canAccessCentralPortal, canUploadProduction, assignedUnit, assignedStreams } = req.body;

    const users = await readJsonFile(USERS_FILE, []);
    const user = users.find(u => u.id === userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.id === req.user.id && role && req.user.role === 'superadmin' && role !== 'superadmin') {
      return res.status(400).json({ error: 'You cannot revoke your own Super Administrator role' });
    }

    if (email !== undefined) {
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
        return res.status(400).json({ error: 'Invalid email address format' });
      }
      user.email = email && String(email).trim() ? String(email).trim().toLowerCase() : null;
    }

    if (displayName) user.displayName = String(displayName).trim().substring(0, 100);
    if (employeeId !== undefined) user.employeeId = String(employeeId).trim();
    if (department !== undefined) user.department = String(department).trim().substring(0, 50);
    if (role && ['superadmin', 'admin', 'user'].includes(role)) user.role = role;
    if (canAccessCrushing !== undefined) user.canAccessCrushing = Boolean(canAccessCrushing);
    if (canAccessAttendance !== undefined) user.canAccessAttendance = Boolean(canAccessAttendance);
    if (canAccessTools !== undefined) user.canAccessTools = Boolean(canAccessTools);
    if (canAccessCentralPortal !== undefined) user.canAccessCentralPortal = Boolean(canAccessCentralPortal);
    if (canUploadProduction !== undefined) user.canUploadProduction = Boolean(canUploadProduction);
    if (assignedUnit !== undefined) user.assignedUnit = String(assignedUnit || '').trim();
    if (assignedStreams !== undefined) {
      user.assignedStreams = Array.isArray(assignedStreams) ? assignedStreams.map(s => String(s).trim()).filter(Boolean) : [];
    }
    if (isActive !== undefined) {
      user.isActive = !!isActive;
      if (!user.isActive) {
        await destroyAllUserSessions(user.id);
      }
    }
    user.updatedAt = new Date().toISOString();

    await writeJsonFileAtomic(USERS_FILE, users);
    if (deps.db && deps.db.saveUser) {
      await deps.db.saveUser(user).catch(() => {});
    }

    await logSecurityEvent({
      eventType: 'ACCOUNT_UPDATED',
      severity: 'INFO',
      userId: req.user.id,
      targetUserId: user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { username: user.username, role: user.role, isActive: user.isActive }
    });

    res.json({ user: sanitizeUser(user) });
  });

  router.patch('/users/:id/status', async (req, res) => {
    const userId = req.params.id;
    const { isActive, unlock } = req.body;

    const users = await readJsonFile(USERS_FILE, []);
    const user = users.find(u => u.id === userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.id === req.user.id && isActive === false) {
      return res.status(400).json({ error: 'You cannot deactivate your own account' });
    }

    if (isActive !== undefined) {
      user.isActive = !!isActive;
      if (!user.isActive) {
        await destroyAllUserSessions(user.id);
      }
    }

    if (unlock) {
      user.lockoutUntil = null;
      user.failedLoginAttempts = 0;
    }

    user.updatedAt = new Date().toISOString();
    await writeJsonFileAtomic(USERS_FILE, users);

    await logSecurityEvent({
      eventType: 'ACCOUNT_STATUS_CHANGED',
      severity: 'WARN',
      userId: req.user.id,
      targetUserId: user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { username: user.username, isActive: user.isActive, unlocked: !!unlock }
    });

    res.json({ user: sanitizeUser(user) });
  });

  router.delete('/users/:id', async (req, res) => {
    const userId = req.params.id;

    if (userId === req.user.id) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }

    const users = await readJsonFile(USERS_FILE, []);
    const userIndex = users.findIndex(u => u.id === userId);
    if (userIndex === -1) {
      return res.status(404).json({ error: 'User not found' });
    }

    const deletedUser = users.splice(userIndex, 1)[0];
    await writeJsonFileAtomic(USERS_FILE, users);

    await destroyAllUserSessions(userId);

    const permissions = await readJsonFile(PERMISSIONS_FILE, {});
    delete permissions[userId];
    await writeJsonFileAtomic(PERMISSIONS_FILE, permissions);

    const credentials = await readJsonFile(CREDENTIALS_FILE, []);
    const filteredCreds = credentials.filter(c => c.userId !== userId);
    await writeJsonFileAtomic(CREDENTIALS_FILE, filteredCreds);

    const links = await readJsonFile(PERSONAL_LINKS_FILE, []);
    const filteredLinks = links.filter(l => l.userId !== userId);
    await writeJsonFileAtomic(PERSONAL_LINKS_FILE, filteredLinks);

    await logSecurityEvent({
      eventType: 'ACCOUNT_DELETED',
      severity: 'WARN',
      userId: req.user.id,
      targetUserId: userId,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { username: deletedUser.username }
    });

    res.json({ success: true, message: 'User account and associated data removed' });
  });

  router.post('/users/:id/reset-password', async (req, res) => {
    const userId = req.params.id;
    const { newPassword } = req.body;

    const pwdCheck = validatePasswordComplexity(newPassword);
    if (!pwdCheck.valid) {
      return res.status(400).json({ error: pwdCheck.error });
    }

    const users = await readJsonFile(USERS_FILE, []);
    const user = users.find(u => u.id === userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    user.passwordHash = await argon2.hash(newPassword, ARGON2_OPTIONS);
    user.mustChangePassword = true;
    user.updatedAt = new Date().toISOString();
    await writeJsonFileAtomic(USERS_FILE, users);

    await destroyAllUserSessions(user.id);

    await logSecurityEvent({
      eventType: 'PASSWORD_RESET_ADMIN',
      severity: 'WARN',
      userId: req.user.id,
      targetUserId: user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { username: user.username }
    });

    res.json({ success: true, message: 'Password has been reset. User must change it on next login.' });
  });

  router.post('/users/:id/reset-mfa', async (req, res) => {
    const userId = req.params.id;
    const users = await readJsonFile(USERS_FILE, []);
    const user = users.find(u => u.id === userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    user.mfaEnabled = false;
    user.mfaSecretEncrypted = null;
    user.recoveryCodesHashed = [];
    user.updatedAt = new Date().toISOString();
    await writeJsonFileAtomic(USERS_FILE, users);

    await logSecurityEvent({
      eventType: 'MFA_RESET_BY_ADMIN',
      severity: 'WARN',
      userId: req.user.id,
      targetUserId: user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { username: user.username }
    });

    res.json({ success: true, message: 'MFA has been disabled for this user' });
  });

  // ==========================================
  // 4. PERMISSIONS MATRIX
  // ==========================================
  router.get('/permissions', async (req, res) => {
    const permissions = await readJsonFile(PERMISSIONS_FILE, {});
    res.json({ permissions });
  });

  router.post('/permissions/bulk', async (req, res) => {
    const { updates } = req.body;
    if (!updates || typeof updates !== 'object') {
      return res.status(400).json({ error: 'Updates object is required' });
    }

    const permissions = await readJsonFile(PERMISSIONS_FILE, {});
    Object.keys(updates).forEach(userId => {
      if (Array.isArray(updates[userId])) {
        permissions[userId] = updates[userId];
      }
    });

    await writeJsonFileAtomic(PERMISSIONS_FILE, permissions);

    await logSecurityEvent({
      eventType: 'PERMISSIONS_BULK_UPDATED',
      severity: 'INFO',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { updatedUserCount: Object.keys(updates).length }
    });

    res.json({ success: true, permissions });
  });

  const handleUpdatePermissions = async (req, res) => {
    const userId = req.params.id;
    const { portalIds, canAccessCrushing, canAccessAttendance, canAccessTools, feedbackModuleAccess, vehicleRoles, gatepassRoles, helpdeskRoles, canAccessWorkplace, workplaceSections, canAccessCentralPortal, canUploadProduction, assignedUnit, assignedStreams } = req.body;

    if (!Array.isArray(portalIds)) {
      return res.status(400).json({ error: 'portalIds must be an array' });
    }

    const hasCrushing = canAccessCrushing !== undefined ? Boolean(canAccessCrushing) : false;
    const hasAttendance = canAccessAttendance !== undefined ? Boolean(canAccessAttendance) : false;
    const hasTools = canAccessTools !== undefined ? Boolean(canAccessTools) : false;
    const hasFeedbackModule = feedbackModuleAccess !== undefined ? Boolean(feedbackModuleAccess) : false;
    const cleanVehicleRoles = Array.isArray(vehicleRoles)
      ? vehicleRoles.map(r => String(r).trim()).filter(r => ['user', 'gma', 'vi'].includes(r))
      : undefined;
    const cleanGatepassRoles = Array.isArray(gatepassRoles)
      ? gatepassRoles.map(r => String(r).trim()).filter(r => ['security', 'department', 'reports'].includes(r))
      : undefined;
    const cleanHelpdeskRoles = Array.isArray(helpdeskRoles)
      ? helpdeskRoles.map(r => String(r).trim()).filter(r => ['requester', 'technician', 'coordinator'].includes(r))
      : undefined;
    const hasWorkplace = canAccessWorkplace !== undefined ? Boolean(canAccessWorkplace) : true;
    const cleanWorkplaceSections = Array.isArray(workplaceSections)
      ? workplaceSections.map(s => String(s).trim()).filter(Boolean)
      : undefined;
    const hasCentralPortal = canAccessCentralPortal !== undefined ? Boolean(canAccessCentralPortal) : false;
    const hasUploadProduction = canUploadProduction !== undefined ? Boolean(canUploadProduction) : false;
    const cleanStreams = Array.isArray(assignedStreams)
      ? assignedStreams.map(s => String(s).trim()).filter(Boolean)
      : undefined;

    // 1. Update Database directly if available
    if (deps.db && deps.db.setUserPermissions) {
      await deps.db.setUserPermissions(userId, portalIds, hasCrushing).catch(() => {});
    }
    if (deps.db && deps.db.updateUser) {
      const dbUpdates = {
        canAccessCrushing: hasCrushing,
        canAccessAttendance: hasAttendance,
        canAccessTools: hasTools,
        feedbackModuleAccess: hasFeedbackModule,
        ...(cleanVehicleRoles !== undefined ? { vehicleRoles: cleanVehicleRoles } : {}),
        ...(cleanGatepassRoles !== undefined ? { gatepassRoles: cleanGatepassRoles } : {}),
        ...(cleanHelpdeskRoles !== undefined ? { helpdeskRoles: cleanHelpdeskRoles } : {}),
        canAccessWorkplace: hasWorkplace,
        ...(cleanWorkplaceSections !== undefined ? { workplaceSections: cleanWorkplaceSections } : {}),
        canAccessCentralPortal: hasCentralPortal,
        canUploadProduction: hasUploadProduction
      };
      if (assignedUnit !== undefined) dbUpdates.assignedUnit = String(assignedUnit || '').trim();
      if (cleanStreams !== undefined) dbUpdates.assignedStreams = cleanStreams;
      await deps.db.updateUser(userId, dbUpdates).catch(() => {});
    }

    // 2. Update memory & JSON file fallbacks
    const permissions = await readJsonFile(PERMISSIONS_FILE, {});
    permissions[userId] = portalIds;
    await writeJsonFileAtomic(PERMISSIONS_FILE, permissions);

    const users = await readJsonFile(USERS_FILE, []);
    const targetUser = users.find(u => u.id === userId);
    if (targetUser) {
      targetUser.canAccessCrushing = hasCrushing;
      targetUser.canAccessAttendance = hasAttendance;
      targetUser.canAccessTools = hasTools;
      targetUser.feedbackModuleAccess = hasFeedbackModule;
      if (cleanVehicleRoles !== undefined) targetUser.vehicleRoles = cleanVehicleRoles;
      if (cleanGatepassRoles !== undefined) targetUser.gatepassRoles = cleanGatepassRoles;
      if (cleanHelpdeskRoles !== undefined) targetUser.helpdeskRoles = cleanHelpdeskRoles;
      targetUser.canAccessWorkplace = hasWorkplace;
      if (cleanWorkplaceSections !== undefined) targetUser.workplaceSections = cleanWorkplaceSections;
      targetUser.canAccessCentralPortal = hasCentralPortal;
      targetUser.canUploadProduction = hasUploadProduction;
      if (assignedUnit !== undefined) targetUser.assignedUnit = String(assignedUnit || '').trim();
      if (cleanStreams !== undefined) targetUser.assignedStreams = cleanStreams;
      targetUser.updatedAt = new Date().toISOString();
      await writeJsonFileAtomic(USERS_FILE, users);
    }

    await logSecurityEvent({
      eventType: 'PERMISSIONS_UPDATED',
      severity: 'INFO',
      userId: req.user.id,
      targetUserId: userId,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: {
        assignedPortalCount: portalIds.length,
        canAccessCrushing: hasCrushing,
        canAccessAttendance: hasAttendance,
        canAccessTools: hasTools,
        canAccessCentralPortal: hasCentralPortal,
        canUploadProduction: hasUploadProduction,
        assignedStreams: cleanStreams
      }
    });

    res.json({
      success: true,
      portalIds,
      canAccessCrushing: hasCrushing,
      canAccessAttendance: hasAttendance,
      canAccessTools: hasTools,
      feedbackModuleAccess: hasFeedbackModule,
      vehicleRoles: targetUser?.vehicleRoles || ['user'],
      gatepassRoles: targetUser?.gatepassRoles || [],
      canAccessWorkplace: hasWorkplace,
      workplaceSections: targetUser?.workplaceSections || null,
      canAccessCentralPortal: hasCentralPortal,
      canUploadProduction: hasUploadProduction,
      assignedUnit: targetUser?.assignedUnit || '',
      assignedStreams: targetUser?.assignedStreams || []
    });
  };

  const handleGetPermissions = async (req, res) => {
    const userId = req.params.id;
    let portalIds = [];
    let canAccessCrushing = false;
    let canAccessAttendance = false;
    let canAccessTools = false;
    let feedbackModuleAccess = false;
    let vehicleRoles = ['user'];
    let gatepassRoles = [];
    let canAccessWorkplace = true;
    let workplaceSections = null;
    let canAccessCentralPortal = false;
    let canUploadProduction = false;
    let assignedUnit = '';
    let assignedStreams = [];

    if (deps.db && deps.db.getUserPermissions) {
      try {
        const pDoc = await deps.db.getUserPermissions(userId);
        if (pDoc) {
          portalIds = pDoc.portalIds || [];
          canAccessCrushing = pDoc.canAccessCrushing === true;
        }
      } catch (e) {}
    }

    if (!portalIds.length) {
      const permissions = await readJsonFile(PERMISSIONS_FILE, {});
      const raw = permissions[userId];
      portalIds = Array.isArray(raw) ? raw : (raw?.portalIds || []);
    }

    let targetUser = null;
    if (deps.db && deps.db.getUserById) {
      try {
        targetUser = await deps.db.getUserById(userId);
      } catch (e) {}
    }

    try {
      if (!targetUser) {
        const users = await readJsonFile(USERS_FILE, []);
        targetUser = users.find(u => u.id === userId) || null;
      }
      if (targetUser && targetUser.canAccessCrushing !== undefined) {
        canAccessCrushing = Boolean(targetUser.canAccessCrushing);
      } else if (targetUser && targetUser.username === '2668') {
        canAccessCrushing = true;
      }

      if (targetUser && targetUser.canAccessAttendance !== undefined) {
        canAccessAttendance = Boolean(targetUser.canAccessAttendance);
      } else if (targetUser && (targetUser.username === '2668' || targetUser.role === 'admin' || targetUser.role === 'superadmin')) {
        canAccessAttendance = true;
      }

      if (targetUser && targetUser.canAccessTools !== undefined) {
        canAccessTools = Boolean(targetUser.canAccessTools);
      } else if (targetUser && (targetUser.username === '2668' || targetUser.role === 'superadmin')) {
        canAccessTools = true;
      }

      if (targetUser && targetUser.feedbackModuleAccess !== undefined) {
        feedbackModuleAccess = Boolean(targetUser.feedbackModuleAccess);
      } else if (targetUser && (targetUser.username === '2668' || targetUser.role === 'superadmin')) {
        feedbackModuleAccess = true;
      }

      if (targetUser && Array.isArray(targetUser.vehicleRoles)) {
        vehicleRoles = targetUser.vehicleRoles;
      } else if (targetUser && (targetUser.username === '2668' || targetUser.role === 'superadmin' || targetUser.role === 'admin')) {
        vehicleRoles = ['user', 'gma', 'vi'];
      }

      if (targetUser && Array.isArray(targetUser.gatepassRoles)) {
        gatepassRoles = targetUser.gatepassRoles;
      } else if (targetUser && (targetUser.username === '2668' || targetUser.role === 'superadmin' || targetUser.role === 'admin')) {
        gatepassRoles = ['security', 'department', 'reports'];
      }

      let helpdeskRoles = ['requester'];
      if (targetUser && Array.isArray(targetUser.helpdeskRoles)) {
        helpdeskRoles = targetUser.helpdeskRoles;
      } else if (targetUser && (targetUser.username === '2668' || targetUser.role === 'superadmin' || targetUser.role === 'admin')) {
        helpdeskRoles = ['requester', 'technician', 'coordinator'];
      }

      if (targetUser && targetUser.canAccessWorkplace !== undefined) {
        canAccessWorkplace = Boolean(targetUser.canAccessWorkplace);
      }
      if (targetUser && Array.isArray(targetUser.workplaceSections)) {
        workplaceSections = targetUser.workplaceSections;
      }

      if (targetUser && targetUser.canAccessCentralPortal !== undefined) {
        canAccessCentralPortal = Boolean(targetUser.canAccessCentralPortal);
      } else if (targetUser && (targetUser.username === '2668' || targetUser.role === 'admin' || targetUser.role === 'superadmin')) {
        canAccessCentralPortal = true;
      }

      if (targetUser && targetUser.canUploadProduction !== undefined) {
        canUploadProduction = Boolean(targetUser.canUploadProduction);
      } else if (targetUser && (targetUser.username === '2668' || targetUser.role === 'admin' || targetUser.role === 'superadmin')) {
        canUploadProduction = true;
      }

      assignedUnit = targetUser?.assignedUnit || '';
      assignedStreams = Array.isArray(targetUser?.assignedStreams) ? targetUser.assignedStreams : [];
    } catch (e) {}

    res.json({
      portalIds,
      canAccessCrushing,
      canAccessAttendance,
      canAccessTools,
      feedbackModuleAccess,
      vehicleRoles,
      gatepassRoles,
      helpdeskRoles,
      canAccessWorkplace,
      workplaceSections,
      canAccessCentralPortal,
      canUploadProduction,
      assignedUnit,
      assignedStreams
    });
  };

  router.get('/permissions/sample-xlsx', async (req, res) => {
    try {
      const [users, portals, permissions] = await Promise.all([
        readJsonFile(USERS_FILE, []),
        readJsonFile(PORTALS_FILE, []),
        readJsonFile(PERMISSIONS_FILE, {})
      ]);

      // Row 1: Guidance row showing Portal Names above numbered IDs
      const guideRow = [
        'Employee ID',
        'Employee Name',
        ...portals.map(p => p.name || p.id),
        'Crushing',
        'Tools',
        'Central Portal',
        'Prod Upload'
      ];

      // Row 2: Machine-readable header row with simple 1, 2, 3... IDs
      const headerRow = [
        'username',
        'displayName',
        ...portals.map((_p, idx) => String(idx + 1)),
        'canAccessCrushing',
        'canAccessTools',
        'canAccessCentralPortal',
        'canUploadProduction'
      ];

      const buildDataRow = (u) => {
        const assignedSet = new Set(
          (Array.isArray(permissions[u.id]) ? permissions[u.id] : []).map(String)
        );
        return [
          u.username,
          u.displayName || u.username,
          ...portals.map(p => (assignedSet.has(String(p.id)) ? 'T' : 'F')),
          u.canAccessCrushing === true ? 'T' : 'F',
          u.canAccessTools === true ? 'T' : 'F',
          u.canAccessCentralPortal === true ? 'T' : 'F',
          u.canUploadProduction === true ? 'T' : 'F'
        ];
      };

      const dataRows = users.map(buildDataRow);
      if (dataRows.length === 0) {
        dataRows.push([
          '2661',
          'Sample Employee',
          ...portals.map((_p, idx) => (idx === 0 ? 'T' : 'F')),
          'F',
          'F',
          'F',
          'F'
        ]);
      }

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet([guideRow, headerRow, ...dataRows]);
      ws['!cols'] = [
        { wch: 16 },
        { wch: 24 },
        ...portals.map(p => ({ wch: Math.max(12, String(p.name || '').length + 2) })),
        { wch: 18 },
        { wch: 16 },
        { wch: 22 },
        { wch: 20 }
      ];
      XLSX.utils.book_append_sheet(wb, ws, 'Permissions');

      const portalRefRows = portals.map((p, idx) => ({
        number_id: idx + 1,
        name: p.name,
        category: p.category || '',
        portal_id: p.id
      }));
      const refWs = XLSX.utils.json_to_sheet(portalRefRows);
      refWs['!cols'] = [{ wch: 12 }, { wch: 30 }, { wch: 22 }, { wch: 28 }];
      XLSX.utils.book_append_sheet(wb, refWs, 'Available_Portals');

      const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="permissions_sample.xlsx"');
      return res.send(buffer);
    } catch (err) {
      return res.status(500).json({ error: 'Failed to generate sample Excel file' });
    }
  });

  router.post('/permissions/import-xlsx', (req, res, next) => {
    xlsxUpload.single('file')(req, res, (err) => {
      if (err) return res.status(400).json({ error: err.message });
      next();
    });
  }, async (req, res) => {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'Please upload an Excel (.xlsx / .xls / .csv) file' });
    }

    try {
      const mode = String(req.body?.mode || 'replace').toLowerCase() === 'merge' ? 'merge' : 'replace';
      const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
      const sheetName = wb.SheetNames.includes('Permissions') ? 'Permissions' : wb.SheetNames[0];
      const sheet = wb.Sheets[sheetName];

      // Detect header row (Row 2 if Row 1 is the Portal Name guidance row, or Row 1 if no guidance row)
      const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      let headerRowIndex = 0;
      for (let r = 0; r < Math.min(5, aoa.length); r++) {
        const hasUsername = aoa[r].some(cell => String(cell).trim().toLowerCase() === 'username');
        if (hasUsername) {
          headerRowIndex = r;
          break;
        }
      }

      const rows = XLSX.utils.sheet_to_json(sheet, { range: headerRowIndex, defval: '' });

      if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ error: 'Uploaded spreadsheet is empty' });
      }

      const [users, portals, permissions] = await Promise.all([
        readJsonFile(USERS_FILE, []),
        readJsonFile(PORTALS_FILE, []),
        readJsonFile(PERMISSIONS_FILE, {})
      ]);

      const userByUsername = new Map(users.map(u => [String(u.username || '').trim().toLowerCase(), u]));
      const portalByIdLower = new Map(portals.map(p => [String(p.id).trim().toLowerCase(), String(p.id)]));
      const portalByNumber = new Map(portals.map((p, idx) => [String(idx + 1), String(p.id)]));
      const portalByNameOrId = new Map();
      portals.forEach(p => {
        if (p.name) portalByNameOrId.set(String(p.name).trim().toLowerCase(), String(p.id));
        if (p.id) portalByNameOrId.set(String(p.id).trim().toLowerCase(), String(p.id));
      });

      const parseExcelBool = (val) => {
        if (val === undefined || val === null || val === '') return undefined;
        const s = String(val).trim().toLowerCase();
        if (['t', 'true', '1', 'yes', 'y'].includes(s)) return true;
        if (['f', 'false', '0', 'no', 'n'].includes(s)) return false;
        return undefined;
      };

      const reservedCols = new Set([
        'username',
        'displayname',
        'portals',
        'canaccesscrushing',
        'canaccesstools',
        'canaccesscentralportal',
        'canuploadproduction'
      ]);

      let updatedCount = 0;
      let skippedCount = 0;
      const errors = [];
      const unmatchedPortals = new Set();

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rawUsername = String(row.username || row.Username || '').trim().replace(/^@/, '');
        if (!rawUsername) {
          skippedCount++;
          continue;
        }

        const targetUser = userByUsername.get(rawUsername.toLowerCase());
        if (!targetUser) {
          skippedCount++;
          errors.push(`Row ${headerRowIndex + i + 2}: User "${rawUsername}" not found`);
          continue;
        }

        // Collect portal IDs from numbered columns (1, 2, 3...), portal-id columns, or legacy "portals" column
        const parsedIds = [];
        Object.keys(row).forEach(colKey => {
          const normKey = String(colKey).trim().toLowerCase();
          if (reservedCols.has(normKey)) return;
          const matchedPortalId = portalByNumber.get(normKey) || portalByIdLower.get(normKey);
          if (matchedPortalId) {
            if (parseExcelBool(row[colKey]) === true) {
              parsedIds.push(matchedPortalId);
            }
          }
        });

        const rawPortals = String(row.portals ?? row.Portals ?? '').trim();
        if (rawPortals) {
          rawPortals
            .split(',')
            .map(s => s.trim())
            .filter(Boolean)
            .forEach(token => {
              const matchedId = portalByNameOrId.get(token.toLowerCase());
              if (!matchedId) unmatchedPortals.add(token);
              else parsedIds.push(matchedId);
            });
        }

        const existingIds = Array.isArray(permissions[targetUser.id]) ? permissions[targetUser.id].map(String) : [];
        const finalPortalIds = mode === 'merge'
          ? Array.from(new Set([...existingIds, ...parsedIds]))
          : Array.from(new Set(parsedIds));

        const hasCrushing = parseExcelBool(row.canAccessCrushing);
        const hasTools = parseExcelBool(row.canAccessTools);
        const hasCentralPortal = parseExcelBool(row.canAccessCentralPortal);
        const hasUploadProduction = parseExcelBool(row.canUploadProduction);

        const nextCrushing = hasCrushing !== undefined ? hasCrushing : Boolean(targetUser.canAccessCrushing);
        const nextTools = hasTools !== undefined ? hasTools : Boolean(targetUser.canAccessTools);
        const nextCentralPortal = hasCentralPortal !== undefined ? hasCentralPortal : Boolean(targetUser.canAccessCentralPortal);
        const nextUploadProduction = hasUploadProduction !== undefined ? hasUploadProduction : Boolean(targetUser.canUploadProduction);

        if (deps.db && deps.db.setUserPermissions) {
          await deps.db.setUserPermissions(targetUser.id, finalPortalIds, nextCrushing).catch(() => {});
        }
        if (deps.db && deps.db.updateUser) {
          await deps.db.updateUser(targetUser.id, {
            canAccessCrushing: nextCrushing,
            canAccessTools: nextTools,
            canAccessCentralPortal: nextCentralPortal,
            canUploadProduction: nextUploadProduction
          }).catch(() => {});
        }

        permissions[targetUser.id] = finalPortalIds;
        targetUser.canAccessCrushing = nextCrushing;
        targetUser.canAccessTools = nextTools;
        targetUser.canAccessCentralPortal = nextCentralPortal;
        targetUser.canUploadProduction = nextUploadProduction;
        targetUser.updatedAt = new Date().toISOString();
        updatedCount++;
      }

      await writeJsonFileAtomic(PERMISSIONS_FILE, permissions);
      await writeJsonFileAtomic(USERS_FILE, users);

      await logSecurityEvent({
        eventType: 'PERMISSIONS_BULK_XLSX_IMPORTED',
        severity: 'INFO',
        userId: req.user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS',
        details: {
          mode,
          updatedCount,
          skippedCount,
          unmatchedPortals: Array.from(unmatchedPortals)
        }
      });

      return res.json({
        success: true,
        updatedCount,
        skippedCount,
        unmatchedPortals: Array.from(unmatchedPortals),
        errors: errors.slice(0, 20)
      });
    } catch (err) {
      return res.status(500).json({ error: err.message || 'Failed to import Excel permissions' });
    }
  });

  router.put('/users/:id/permissions', handleUpdatePermissions);
  router.post('/users/:id/permissions', handleUpdatePermissions);
  router.put('/permissions/:id', handleUpdatePermissions);
  router.post('/permissions/:id', handleUpdatePermissions);

  router.get('/users/:id/permissions', handleGetPermissions);
  router.get('/permissions/:id', handleGetPermissions);

  // ==========================================
  // 5. SECURITY AUDIT LOGS
  // ==========================================
  const auditLogsHandler = async (req, res) => {
    const { limit = 50, severity, eventType, search, q, page = 1 } = req.query;
    const filterSearch = search || q;
    const filterSev = (severity && severity !== 'ALL') ? severity : null;
    let events = [];

    if (db && db.auditLogs) {
      const query = {};
      if (filterSev) query.severity = filterSev;
      if (eventType) query.eventType = eventType;
      events = await db.auditLogs.find(query).sort({ timestamp: -1 }).limit(parseInt(limit, 10) || 50).toArray();
    } else {
      const rawEvents = await readJsonFile(AUDIT_FILE, []);
      events = rawEvents;
      if (filterSev) events = events.filter(e => e.severity === filterSev);
      if (eventType) events = events.filter(e => e.eventType === eventType);
      if (filterSearch) {
        const queryStr = String(filterSearch).toLowerCase();
        events = events.filter(e => JSON.stringify(e).toLowerCase().includes(queryStr));
      }
      events = events.slice(-parseInt(limit, 10) || -50).reverse();
    }

    res.json({ events, totalPages: Math.ceil(events.length / (parseInt(limit, 10) || 50)) || 1 });
  };

  router.get('/security-events', auditLogsHandler);
  router.get('/audit', auditLogsHandler);

  // ==========================================
  // 6. USER PERSONAL LINKS OVERSIGHT
  // ==========================================
  router.get('/user-personal-links', async (req, res) => {
    const { search, department, hasLinks } = req.query;

    const users = await readJsonFile(USERS_FILE, []);
    const allLinks = await readJsonFile(PERSONAL_LINKS_FILE, []);

    const linkStatsByUser = {};
    allLinks.forEach(l => {
      if (!linkStatsByUser[l.userId]) {
        linkStatsByUser[l.userId] = { count: 0, latestDate: l.createdAt };
      }
      linkStatsByUser[l.userId].count++;
      if (new Date(l.createdAt) > new Date(linkStatsByUser[l.userId].latestDate)) {
        linkStatsByUser[l.userId].latestDate = l.createdAt;
      }
    });

    let userSummaries = users.map(u => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      employeeId: u.employeeId || '',
      department: u.department || 'General',
      role: u.role,
      isActive: u.isActive,
      linkCount: (linkStatsByUser[u.id] && linkStatsByUser[u.id].count) || 0,
      lastLinkAddedAt: (linkStatsByUser[u.id] && linkStatsByUser[u.id].latestDate) || null
    }));

    if (department) {
      const deptLower = String(department).toLowerCase().trim();
      userSummaries = userSummaries.filter(u => (u.department || '').toLowerCase().trim() === deptLower);
    }

    if (hasLinks === 'yes') {
      userSummaries = userSummaries.filter(u => u.linkCount > 0);
    } else if (hasLinks === 'no') {
      userSummaries = userSummaries.filter(u => u.linkCount === 0);
    }

    if (search && search.trim()) {
      const q = String(search).toLowerCase().trim();
      userSummaries = userSummaries.filter(u =>
        (u.displayName && u.displayName.toLowerCase().includes(q)) ||
        (u.username && u.username.toLowerCase().includes(q)) ||
        (u.employeeId && u.employeeId.toLowerCase().includes(q)) ||
        (u.department && u.department.toLowerCase().includes(q))
      );
    }

    res.json({
      users: userSummaries,
      totalUsers: userSummaries.length,
      totalLinks: allLinks.length
    });
  });

  router.get('/users/:userId/personal-links', async (req, res) => {
    const { userId } = req.params;
    const { search, category, sort = 'newest', page = 1, limit = 10 } = req.query;

    const users = await readJsonFile(USERS_FILE, []);
    const targetUser = users.find(u => u.id === userId);
    if (!targetUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    const allLinks = await readJsonFile(PERSONAL_LINKS_FILE, []);
    const userLinks = allLinks.filter(l => l.userId === userId);
    const categories = Array.from(new Set(userLinks.map(l => (l.category || '').trim()).filter(Boolean))).sort();

    let filtered = userLinks;

    if (category && category !== 'ALL') {
      const catLower = String(category).toLowerCase().trim();
      filtered = filtered.filter(l => (l.category || '').toLowerCase().trim() === catLower);
    }

    if (search && search.trim()) {
      const q = String(search).toLowerCase().trim();
      filtered = filtered.filter(l =>
        (l.title && l.title.toLowerCase().includes(q)) ||
        (l.url && l.url.toLowerCase().includes(q)) ||
        (l.description && l.description.toLowerCase().includes(q)) ||
        (l.category && l.category.toLowerCase().includes(q))
      );
    }

    if (sort === 'oldest') {
      filtered.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    } else if (sort === 'title') {
      filtered.sort((a, b) => a.title.localeCompare(b.title));
    } else {
      filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    const offset = (pageNum - 1) * limitNum;
    const paged = filtered.slice(offset, offset + limitNum);

    res.json({
      user: sanitizeUser(targetUser),
      links: paged,
      totalCount: filtered.length,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(filtered.length / limitNum) || 1,
      categories
    });
  });

  // --- New Redesigned Endpoint: All Users' Personal Links with Paginated Search ---
  router.get('/personal-links', async (req, res) => {
    const { page = 1, limit = 20, q } = req.query;
    const allLinks = await readJsonFile(PERSONAL_LINKS_FILE, []);
    const users = await readJsonFile(USERS_FILE, []);
    const userMap = {};
    users.forEach(u => { userMap[u.id] = sanitizeUser(u); });

    let filtered = allLinks.map(l => ({
      ...l,
      user: userMap[l.userId] || { username: 'unknown', displayName: 'Unknown User' }
    }));

    if (q && q.trim()) {
      const query = q.toLowerCase().trim();
      filtered = filtered.filter(l =>
        (l.title && l.title.toLowerCase().includes(query)) ||
        (l.url && l.url.toLowerCase().includes(query)) ||
        (l.user && l.user.displayName && l.user.displayName.toLowerCase().includes(query)) ||
        (l.user && l.user.username && l.user.username.toLowerCase().includes(query))
      );
    }

    filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;
    const paged = filtered.slice(offset, offset + limitNum);

    res.json({
      links: paged,
      totalCount: filtered.length,
      page: pageNum,
      totalPages: Math.ceil(filtered.length / limitNum) || 1
    });
  });

  // --- Admin Delete Personal Link ---
  router.delete('/personal-links/:id', async (req, res) => {
    const { id } = req.params;
    const allLinks = await readJsonFile(PERSONAL_LINKS_FILE, []);
    const index = allLinks.findIndex(l => l.id === id);

    if (index === -1) {
      return res.status(404).json({ error: 'Personal link not found' });
    }

    const [deletedLink] = allLinks.splice(index, 1);
    await writeJsonFileAtomic(PERSONAL_LINKS_FILE, allLinks);

    await logSecurityEvent({
      eventType: 'ADMIN_PERSONAL_LINK_DELETED',
      severity: 'WARN',
      userId: req.user.id,
      resourceId: id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { title: deletedLink.title, ownerUserId: deletedLink.userId }
    });

    res.json({ success: true, message: 'Personal link deleted by administrator' });
  });

  return router;
};
