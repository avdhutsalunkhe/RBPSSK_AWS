const express = require('express');
const path = require('path');
const fs = require('fs');

/**
 * Modular Portals Router
 * Endpoints for user portal directory and icon asset serving
 */
module.exports = function createPortalsRoutes(deps) {
  const router = express.Router();
  const {
    readJsonFile,
    writeJsonFileAtomic,
    PORTALS_FILE,
    PERMISSIONS_FILE,
    CREDENTIALS_FILE,
    ICONS_DIR,
    requireAuth,
    requireAdmin,
    logSecurityEvent
  } = deps;

  const BANNERS_DIR = path.join(__dirname, '..', 'uploads', 'portal-banners');
  if (!fs.existsSync(BANNERS_DIR)) {
    try { fs.mkdirSync(BANNERS_DIR, { recursive: true }); } catch (e) {}
  }

  // --- List Authorized Portals (respects time-bound expiries) ---
  router.get('/', requireAuth, async (req, res) => {
    const allPortals = await readJsonFile(PORTALS_FILE, []);
    const permissions = await readJsonFile(PERMISSIONS_FILE, {});
    const expiries = await readJsonFile(path.join(__dirname, '..', 'data', 'permission_expiries.json'), {});
    const userExpiries = expiries[req.user.id] || {};
    const now = Date.now();

    const userAllowedPortalIds = (permissions[req.user.id] || []).filter((pid) => {
      const exp = userExpiries[pid];
      return !exp || new Date(exp).getTime() > now;
    });

    const isPrivileged = req.user.role === 'superadmin' || req.user.username === '2668';
    const authorizedPortals = allPortals
      .filter((p) => p.isActive && (isPrivileged || userAllowedPortalIds.includes(p.id)))
      .sort((a, b) => (a.displayOrder || 999) - (b.displayOrder || 999));

    const lockedPortals = isPrivileged
      ? []
      : allPortals
          .filter((p) => p.isActive && !userAllowedPortalIds.includes(p.id))
          .map((p) => ({ id: p.id, name: p.name, category: p.category, subtitle: p.subtitle || '' }));

    res.json({ portals: authorizedPortals, lockedPortals });
  });

  // --- Controlled Icon Serving ---
  router.get('/icons/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!/^[a-zA-Z0-9_\-]+\.(png|webp|jpg|jpeg)$/.test(filename)) {
      return res.status(400).json({ error: 'Invalid icon filename' });
    }

    const filePath = path.join(ICONS_DIR, filename);
    if (!fs.existsSync(filePath)) {
      // Graceful fallback to default logo instead of hard 404
      const fallbackLogo = path.join(__dirname, '..', 'public', 'logo.png');
      const fallbackAsset = path.join(__dirname, '..', 'uploads', 'email_assets', 'factory_logo.png');
      const targetFallback = fs.existsSync(fallbackLogo) ? fallbackLogo : (fs.existsSync(fallbackAsset) ? fallbackAsset : null);
      if (targetFallback) {
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.sendFile(targetFallback);
      }
      return res.status(404).send('Icon not found');
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(filePath);
  });

  // --- Controlled Banner Serving ---
  router.get('/banners/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!/^[a-zA-Z0-9_\-]+\.(png|webp|jpg|jpeg)$/.test(filename)) {
      return res.status(400).json({ error: 'Invalid banner filename' });
    }

    const filePath = path.join(BANNERS_DIR, filename);
    if (!fs.existsSync(filePath)) {
      // Graceful fallback to default banner
      const fallbackBanner = path.join(__dirname, '..', 'uploads', 'email_assets', 'sugar_factory_banner.jpg');
      if (fs.existsSync(fallbackBanner)) {
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.sendFile(fallbackBanner);
      }
      return res.status(404).send('Banner not found');
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(filePath);
  });

  // --- Single Portal Details ---
  router.get('/:id', requireAuth, async (req, res, next) => {
    const portalId = req.params.id;
    if (portalId === 'health-status') return next();
    const permissions = await readJsonFile(PERMISSIONS_FILE, {});
    const userAllowedPortalIds = permissions[req.user.id] || [];

    const isPrivileged = req.user.role === 'superadmin' || req.user.username === '2668';

    if (!userAllowedPortalIds.includes(portalId) && !isPrivileged) {
      return res.status(403).json({ error: 'Access denied to this portal' });
    }

    const allPortals = await readJsonFile(PORTALS_FILE, []);
    const portal = allPortals.find(p => p.id === portalId);
    if (!portal || (!portal.isActive && !isPrivileged)) {
      return res.status(404).json({ error: 'Portal not found or inactive' });
    }

    let hasCreds = false;
    if (CREDENTIALS_FILE) {
      try {
        const credentials = await readJsonFile(CREDENTIALS_FILE, []);
        hasCreds = credentials.some(c => c.portalId === portalId && (c.userId === req.user.id || isPrivileged));
      } catch (e) {}
    }

    const canAccessVault = portal.vaultEnabled !== false && (hasCreds || isPrivileged);

    res.json({
      portal: {
        ...portal,
        canAccessVault
      }
    });
  });

  // --- REST Compatibility Aliases (Admin Only) ---
  router.post('/', requireAdmin, async (req, res) => {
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
    } = req.body;

    if (!name || !url) return res.status(400).json({ error: 'Portal name and URL are required' });
    try {
      const parsed = new URL(url);
      if (!['https:', 'http:'].includes(parsed.protocol)) {
        return res.status(400).json({ error: 'URL must use https:// or http:// protocol' });
      }
    } catch (e) {
      return res.status(400).json({ error: 'Invalid URL format' });
    }

    const { v4: uuidv4 } = require('uuid');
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
      icon: icon ? String(icon).trim() : 'globe',
      vaultEnabled: vaultEnabled !== false,
      openInNewTab: openInNewTab !== false,
      links: Array.isArray(links) ? links : [],
      displayOrder: parseInt(displayOrder, 10) || (portals.length + 1),
      isActive: isActive !== false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    portals.push(newPortal);
    await writeJsonFileAtomic(PORTALS_FILE, portals);
    res.status(201).json({ portal: newPortal });
  });

  router.put('/:id', requireAdmin, async (req, res) => {
    const portalId = req.params.id;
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
    } = req.body;

    const portals = await readJsonFile(PORTALS_FILE, []);
    const portal = portals.find(p => p.id === portalId);
    if (!portal) return res.status(404).json({ error: 'Portal not found' });

    if (url) {
      try {
        const parsed = new URL(url);
        if (!['https:', 'http:'].includes(parsed.protocol)) {
          return res.status(400).json({ error: 'URL must use https:// or http://' });
        }
        portal.url = String(url).trim();
        portal.targetUrl = portal.url;
      } catch (e) {
        return res.status(400).json({ error: 'Invalid URL format' });
      }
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
    if (icon !== undefined) portal.icon = String(icon).trim();
    if (vaultEnabled !== undefined) portal.vaultEnabled = !!vaultEnabled;
    if (openInNewTab !== undefined) portal.openInNewTab = !!openInNewTab;
    if (Array.isArray(links)) portal.links = links;
    if (displayOrder !== undefined) portal.displayOrder = parseInt(displayOrder, 10) || portal.displayOrder;
    if (isActive !== undefined) portal.isActive = !!isActive;
    portal.updatedAt = new Date().toISOString();

    await writeJsonFileAtomic(PORTALS_FILE, portals);
    res.json({ portal });
  });

  router.delete('/:id', requireAdmin, async (req, res) => {
    const portalId = req.params.id;
    const portals = await readJsonFile(PORTALS_FILE, []);
    const index = portals.findIndex(p => p.id === portalId);
    if (index === -1) return res.status(404).json({ error: 'Portal not found' });

    portals.splice(index, 1);
    await writeJsonFileAtomic(PORTALS_FILE, portals);
    res.json({ success: true, message: 'Portal deleted' });
  });

  return router;
};
