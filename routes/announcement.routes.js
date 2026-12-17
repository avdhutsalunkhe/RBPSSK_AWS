/**
 * Announcement Management API Routes
 * Controls the moving right-to-left marquee announcement ticker in the top navbar.
 * Uses MongoDB for persistent storage.
 */

const express = require('express');
const mongoDb = require('../lib/mongo_db');

module.exports = function createAnnouncementRoutes(deps) {
  const router = express.Router();
  const { requireAuth, requireSuperAdmin, logSecurityEvent } = deps;

  // 1. Public / Authenticated: Get Active Navbar Announcement
  router.get('/active', async (req, res) => {
    try {
      const data = await mongoDb.getAnnouncement();
      return res.json(data);
    } catch (err) {
      return res.json({ enabled: false, text: '' });
    }
  });

  // 2. Admin: Get Announcement Configuration
  router.get('/config', requireAuth, requireSuperAdmin, async (req, res) => {
    try {
      const data = await mongoDb.getAnnouncement();
      return res.json(data);
    } catch (err) {
      return res.status(500).json({ error: 'Failed to read announcement configuration' });
    }
  });

  // 3. Admin: Update Announcement
  router.put('/config', requireAuth, requireSuperAdmin, async (req, res) => {
    try {
      const { enabled, text, type, speed, link } = req.body;
      const cleanText = text !== undefined ? String(text).trim() : '';

      const updated = {
        enabled: Boolean(enabled),
        text: cleanText,
        type: ['info', 'warning', 'success', 'danger'].includes(type) ? type : 'info',
        speed: ['slow', 'normal', 'fast'].includes(speed) ? speed : 'normal',
        link: link ? String(link).trim() : '',
        updatedAt: new Date().toISOString(),
        updatedBy: req.user?.username || 'admin'
      };

      await mongoDb.saveAnnouncement(updated);

      if (typeof logSecurityEvent === 'function') {
        await logSecurityEvent({
          eventType: 'ANNOUNCEMENT_UPDATED',
          severity: 'INFO',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'SUCCESS',
          details: {
            enabled: updated.enabled,
            type: updated.type,
            textPreview: cleanText.slice(0, 50)
          }
        }).catch(() => {});
      }

      return res.json({ success: true, announcement: updated });
    } catch (err) {
      return res.status(500).json({ error: err.message || 'Failed to update announcement' });
    }
  });

  return router;
};
