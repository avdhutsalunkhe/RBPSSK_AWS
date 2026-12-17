const express = require('express');
const path = require('path');
const fs = require('fs');

/**
 * Modular Browser Extension Router
 * Endpoints for status checks, credential autofill matching, and download packaging
 */
module.exports = function createExtensionRoutes(deps) {
  const router = express.Router();
  const {
    readJsonFile,
    PORTALS_FILE,
    PERMISSIONS_FILE,
    CREDENTIALS_FILE,
    decryptSecret,
    sanitizeUser,
    requireAuth,
    vaultLimiter,
    logSecurityEvent
  } = deps;

  // Status endpoint
  router.get('/status', async (req, res) => {
    if (!req.session || !req.user) {
      return res.json({ authenticated: false });
    }
    return res.json({
      authenticated: true,
      user: sanitizeUser(req.user)
    });
  });

  // Match credentials for autofill
  router.post('/match-credentials', requireAuth, vaultLimiter, async (req, res) => {
    const { url: targetUrl, portalId } = req.body;
    if (!targetUrl && !portalId) {
      return res.status(400).json({ error: 'Target URL or portalId is required' });
    }

    const permissions = await readJsonFile(PERMISSIONS_FILE, {});
    const userAllowedPortalIds = permissions[req.user.id] || [];
    const allPortals = await readJsonFile(PORTALS_FILE, []);

    const accessiblePortals = allPortals.filter(p =>
      p.isActive && (req.user.role === 'admin' || req.user.role === 'superadmin' || userAllowedPortalIds.includes(p.id))
    );

    let matchedPortal = null;

    if (portalId) {
      matchedPortal = accessiblePortals.find(p => p.id === portalId);
    }

    if (!matchedPortal && targetUrl) {
      let parsedTarget;
      try {
        parsedTarget = new URL(targetUrl);
      } catch (e) {
        return res.status(400).json({ error: 'Invalid target URL format' });
      }

      let bestScore = 0;
      for (const portal of accessiblePortals) {
        try {
          const pUrl = new URL(portal.url);
          const pHost = pUrl.hostname.toLowerCase();
          const tHost = parsedTarget.hostname.toLowerCase();
          const port1 = pUrl.port || (pUrl.protocol === 'https:' ? '443' : '80');
          const port2 = parsedTarget.port || (parsedTarget.protocol === 'https:' ? '443' : '80');

          const hostMatch = (pHost === tHost) || tHost.endsWith('.' + pHost) || pHost.endsWith('.' + tHost);

          if (hostMatch && port1 === port2) {
            let score = (pHost === tHost) ? 3 : 1;
            if (pUrl.pathname !== '/' && parsedTarget.pathname.startsWith(pUrl.pathname)) {
              score += 3;
            } else if (pUrl.pathname === parsedTarget.pathname) {
              score += 4;
            }
            if (score > bestScore) {
              bestScore = score;
              matchedPortal = portal;
            }
          }
        } catch (err) {}
      }
    }

    if (!matchedPortal) {
      return res.json({ matched: false, reason: 'No matching portal found for this URL' });
    }

    const credentials = await readJsonFile(CREDENTIALS_FILE, []);
    const record = credentials.find(c => c.portalId === matchedPortal.id && c.userId === req.user.id);

    if (!record || !record.encryptedPassword) {
      return res.json({
        matched: true,
        hasCredentials: false,
        portal: {
          id: matchedPortal.id,
          name: matchedPortal.name,
          url: matchedPortal.url
        }
      });
    }

    try {
      const plaintextPassword = decryptSecret(record.encryptedPassword);
      const resolvedUsername = record.username || record.portalUsername || req.user.username || '';

      let parsedTargetHost = '';
      try {
        if (targetUrl) parsedTargetHost = new URL(targetUrl).host;
      } catch (e) {}

      await logSecurityEvent({
        eventType: 'EXTENSION_AUTOFILL_DELIVERED',
        severity: 'INFO',
        userId: req.user.id,
        resourceId: matchedPortal.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS',
        details: { portalName: matchedPortal.name, targetHost: parsedTargetHost || matchedPortal.name }
      });

      return res.json({
        matched: true,
        hasCredentials: true,
        portal: {
          id: matchedPortal.id,
          name: matchedPortal.name,
          url: matchedPortal.url
        },
        username: resolvedUsername,
        password: plaintextPassword
      });
    } catch (err) {
      return res.status(500).json({ error: 'Failed to decrypt credentials' });
    }
  });

  return router;
};
