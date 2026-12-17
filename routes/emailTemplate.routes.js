const express = require('express');
const emailTemplateService = require('../lib/email_template_service');

/**
 * Modular Router for Admin Email Template Builder & Portal Announcement Dispatch
 */
module.exports = function createEmailTemplateRoutes(deps) {
  const router = express.Router();
  const { requireAdmin, logSecurityEvent, db } = deps;

  // Enforce requireAdmin on all template builder routes
  router.use(requireAdmin);

  // 1. Get all saved templates
  router.get('/templates', async (req, res) => {
    try {
      const templates = await emailTemplateService.getTemplates();
      res.json({ templates });
    } catch (err) {
      console.error('[EMAIL_BUILDER_API] Error fetching templates:', err);
      res.status(500).json({ error: 'Failed to retrieve email templates' });
    }
  });

  // 2. Get template by ID
  router.get('/templates/:id', async (req, res) => {
    try {
      const template = await emailTemplateService.getTemplateById(req.params.id);
      if (!template) {
        return res.status(404).json({ error: 'Template not found' });
      }
      res.json({ template });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve template' });
    }
  });

  // 3. Save new template
  router.post('/templates', async (req, res) => {
    try {
      const created = await emailTemplateService.createTemplate(req.body, req.user?.username || 'admin');
      
      if (logSecurityEvent) {
        await logSecurityEvent({
          eventType: 'EMAIL_TEMPLATE_CREATED',
          severity: 'INFO',
          userId: req.user?.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'SUCCESS',
          details: { templateId: created.id, name: created.name }
        });
      }

      res.status(201).json({ success: true, template: created });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Failed to create template' });
    }
  });

  // 4. Update existing template
  router.put('/templates/:id', async (req, res) => {
    try {
      const updated = await emailTemplateService.updateTemplate(
        req.params.id,
        req.body,
        req.user?.username || 'admin'
      );

      if (logSecurityEvent) {
        await logSecurityEvent({
          eventType: 'EMAIL_TEMPLATE_UPDATED',
          severity: 'INFO',
          userId: req.user?.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'SUCCESS',
          details: { templateId: req.params.id }
        });
      }

      res.json({ success: true, template: updated });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Failed to update template' });
    }
  });

  // 5. Delete template
  router.delete('/templates/:id', async (req, res) => {
    try {
      const success = await emailTemplateService.deleteTemplate(req.params.id);
      if (!success) {
        return res.status(404).json({ error: 'Template not found or already deleted' });
      }
      res.json({ success: true, message: 'Template deleted successfully' });
    } catch (err) {
      res.status(500).json({ error: 'Failed to delete template' });
    }
  });

  // 6. Generate Live HTML Preview
  router.post('/preview', (req, res) => {
    try {
      const html = emailTemplateService.generateAnnouncementEmailHtml({
        ...req.body,
        recipientName: req.body.sampleRecipientName || 'Avdhut Salunkhe'
      });
      res.json({ html });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Failed to generate preview' });
    }
  });

  // 7. Send Test Email
  router.post('/test-email', async (req, res) => {
    try {
      const { testEmail, templateData } = req.body;
      if (!testEmail || !emailTemplateService.isValidEmail(testEmail)) {
        return res.status(400).json({ error: 'Please provide a valid test email address' });
      }

      const result = await emailTemplateService.sendTestEmail({
        testEmail,
        templateData,
        initiatedBy: req.user?.username || 'admin'
      });

      res.json(result);
    } catch (err) {
      console.error('[EMAIL_BUILDER_API] Test send error:', err);
      res.status(500).json({ error: err.message || 'Failed to dispatch test email' });
    }
  });

  // 8. Send Announcement Email to Recipients
  router.post('/send', async (req, res) => {
    try {
      const { templateData, recipients } = req.body;
      if (!Array.isArray(recipients) || recipients.length === 0) {
        return res.status(400).json({ error: 'Recipient list cannot be empty' });
      }

      const results = await emailTemplateService.sendAnnouncementEmail({
        templateData,
        recipients,
        initiatedBy: req.user?.username || 'admin'
      });

      if (logSecurityEvent) {
        await logSecurityEvent({
          eventType: 'PORTAL_ANNOUNCEMENT_DISPATCHED',
          severity: 'INFO',
          userId: req.user?.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'SUCCESS',
          details: {
            portalName: templateData?.portalName,
            totalRecipients: recipients.length,
            sentCount: results.sentCount,
            failedCount: results.failedCount
          }
        });
      }

      res.json({
        success: true,
        message: `Dispatched announcement to ${results.sentCount} of ${results.total} recipients`,
        results
      });
    } catch (err) {
      console.error('[EMAIL_BUILDER_API] Dispatch error:', err);
      res.status(500).json({ error: err.message || 'Failed to send announcement' });
    }
  });

  // 9. Get Portal Users with valid emails for recipient picker
  router.get('/recipients', async (req, res) => {
    try {
      let users = [];
      // Always consult local users.json for latest admin edits and emails
      const fs = require('fs');
      const path = require('path');
      const usersFile = path.join(__dirname, '..', 'data', 'users.json');
      if (fs.existsSync(usersFile)) {
        try {
          const raw = JSON.parse(fs.readFileSync(usersFile, 'utf8'));
          users = (Array.isArray(raw) ? raw : []).filter(u => u.isActive !== false);
        } catch (e) {}
      }

      if (!users || users.length === 0) {
        try {
          const mongoDb = require('../lib/mongo_db');
          const mdb = await mongoDb.getDb();
          users = await mdb.collection('portal_users').find({ isActive: true }).toArray();
        } catch (dbErr) {}
      }

      const formatted = (users || []).map(u => ({
        id: u.id,
        name: u.displayName || u.username,
        email: u.email || `${u.username}@rbpssk.com`,
        hasRegisteredEmail: Boolean(u.email),
        department: u.department || 'General',
        role: u.role || 'user',
        canAccessCrushing: Boolean(u.canAccessCrushing || u.username === '2668' || u.role === 'superadmin'),
        canAccessAttendance: Boolean(u.canAccessAttendance || u.username === '2668' || u.role === 'admin' || u.role === 'superadmin')
      }));

      res.json({ recipients: formatted });
    } catch (err) {
      console.warn('[EMAIL_BUILDER_API] Error fetching recipients:', err.message);
      res.json({ recipients: [] });
    }
  });

  // 10. Get Portals list for quick-fill
  router.get('/portals', async (req, res) => {
    try {
      let portals = [];
      try {
        const mongoDb = require('../lib/mongo_db');
        const mdb = await mongoDb.getDb();
        portals = await mdb.collection('portals').find({}).toArray();
      } catch (dbErr) {
        // Fallback to local data/portals.json if MongoDB is not running
        const fs = require('fs');
        const path = require('path');
        const portalsFile = path.join(__dirname, '..', 'data', 'portals.json');
        if (fs.existsSync(portalsFile)) {
          const raw = JSON.parse(fs.readFileSync(portalsFile, 'utf8'));
          portals = Array.isArray(raw) ? raw : [];
        }
      }

      res.json({
        portals: (portals || []).map(p => ({
          id: p.id,
          name: p.name,
          url: p.url,
          category: p.category,
          description: p.description
        }))
      });
    } catch (err) {
      console.warn('[EMAIL_BUILDER_API] Error fetching portals:', err.message);
      res.json({ portals: [] });
    }
  });

  return router;
};
