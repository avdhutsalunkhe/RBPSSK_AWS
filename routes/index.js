const express = require('express');
const createAuthRoutes = require('./auth.routes');
const createPortalsRoutes = require('./portals.routes');
const createVaultRoutes = require('./vault.routes');
const createPersonalLinksRoutes = require('./personalLinks.routes');
const createAdminRoutes = require('./admin.routes');
const createBackupsRoutes = require('./backups.routes');
const createExtensionRoutes = require('./extension.routes');
const createEmailTemplateRoutes = require('./emailTemplate.routes');
// const createAttendanceRoutes = require('./attendance.routes');
const createAnnouncementRoutes = require('./announcement.routes');
const createToolsRoutes = require('./tools.routes');
const createFeaturesRoutes = require('./features.routes');
const createWorkplaceRoutes = require('./workplace.routes');
const createFeedbackModule = require('./feedback.routes');
const createVehicleRoutes = require('./vehicle.routes');
const createGatepassRoutes = require('./gatepass.routes');

/**
 * Main Centralized API Router Aggregator
 * Mounts all domain routers and wires cross-cutting concerns
 */
module.exports = function createApiRouter(deps) {
  const router = express.Router();

  // Authentication & Sessions
  router.use('/auth', createAuthRoutes(deps));

  // Portal Directory & Icons
  router.use('/portals', createPortalsRoutes(deps));

  // Credential Vault (Supports both /credentials and /vault)
  const vaultRouter = createVaultRoutes(deps);
  router.use('/credentials', vaultRouter);
  router.use('/vault', vaultRouter);

  // User Personal Links
  router.use('/personal-links', createPersonalLinksRoutes(deps));

  // Admin Email Template Builder & Portal Announcement Dispatch
  const emailBuilderRouter = createEmailTemplateRoutes(deps);
  router.use('/admin/email-builder', emailBuilderRouter);
  router.use('/email-builder', emailBuilderRouter);

  // Full Administrator Control Center
  router.use('/admin', createAdminRoutes(deps));

  // System Database Backups (Accessible via /backups and /admin/backups)
  const backupsRouter = createBackupsRoutes(deps);
  router.use('/backups', backupsRouter);
  router.use('/admin/backups', backupsRouter);

  // Biometric Attendance & Personal Calendar Module (commented out)
  // router.use('/attendance', createAttendanceRoutes(deps));

  // Top Navbar Moving Announcement Ticker
  router.use('/announcements', createAnnouncementRoutes(deps));

  // Enterprise Tools Gateway (http://192.168.1.91:8051/)
  router.use('/tools', createToolsRoutes(deps));

  // Extended Enterprise Features (Preferences, Health, Notifications, SSO, Bulk Users, System Health)
  router.use('/', createFeaturesRoutes(deps));

  // Workplace Operations Hub (Tickets, Circulars, Directory, Assets, Holidays, Meetings, Vehicles)
  router.use('/workplace', createWorkplaceRoutes(deps));

  // Dynamic QR-Based Feedback & Reporting Module
  const feedbackModule = createFeedbackModule(deps);
  router.use('/public/feedback', feedbackModule.publicRouter);
  router.use('/feedback', feedbackModule.protectedRouter);

  // 3-Module Vehicle Management & Dispatch System
  router.use('/vehicles', createVehicleRoutes(deps));

  // 3-Module Gatepass & Visitor Management System
  router.use('/gatepass', createGatepassRoutes(deps));

  // Chrome Browser Extension Autofill
  router.use('/extension', createExtensionRoutes(deps));

  // Security Sessions Endpoint (/api/security/sessions)
  const { requireAuth, getUserActiveSessions, getSession, destroySession, SESSION_COOKIE_NAME, logSecurityEvent } = deps;
  const securityRouter = express.Router();

  securityRouter.get('/sessions', requireAuth, async (req, res) => {
    const activeSessions = await getUserActiveSessions(req.user.id);
    const formatted = activeSessions.map(s => ({
      ...s,
      isCurrent: s.id === req.session.id
    }));
    res.json({ sessions: formatted });
  });

  securityRouter.delete('/sessions/:id', requireAuth, async (req, res) => {
    const targetId = req.params.id;
    const sess = await getSession(targetId);

    if (!sess) {
      return res.status(404).json({ error: 'Session not found' });
    }

    if (sess.userId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Unauthorized to revoke this session' });
    }

    await destroySession(targetId);

    if (targetId === req.session.id) {
      res.clearCookie(SESSION_COOKIE_NAME);
    }

    await logSecurityEvent({
      eventType: 'SESSION_REVOKED',
      severity: 'INFO',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { revokedSessionId: targetId.substring(0, 8) + '...' }
    });

    res.json({ success: true, message: 'Session revoked' });
  });

  router.use('/security', securityRouter);

  return router;
};
