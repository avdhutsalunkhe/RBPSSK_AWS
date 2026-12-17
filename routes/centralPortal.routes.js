/**
 * Central Portal API Routes
 * Multi-Division Production Analytics, T-1 Enforcement, Multi-Sheet Excel Upload,
 * Dry-Run Validation, Bulk Commit, and Admin Rollback.
 */

const express = require('express');
const path = require('path');
const multer = require('multer');
const centralDb = require('../lib/central_portal_db');

// Dedicated memoryStorage multer upload allowing .xlsx, .xls, and .csv (Max 20MB)
const centralFileUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!['.xlsx', '.xls', '.csv'].includes(ext)) {
      return cb(new Error('Invalid file type. Only .xlsx, .xls, and .csv files are allowed.'));
    }
    cb(null, true);
  }
});

module.exports = function createCentralPortalRoutes(deps) {
  const router = express.Router();
  const { requireAuth, logSecurityEvent } = deps;

  const isPortalAdmin = (user) =>
    user && (user.role === 'superadmin' || user.role === 'admin' || user.username === '2668');

  const isSuperAdmin = (user) =>
    user && (user.role === 'superadmin' || user.username === '2668');

  // Guard 1: Central Portal Read Access
  const requireCentralPortalAccess = (req, res, next) => {
    if (!req.session || !req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const hasAccess =
      isSuperAdmin(req.user) ||
      (req.user.role === 'admin' && req.user.canAccessCentralPortal !== false) ||
      req.user.canAccessCentralPortal === true;

    if (!hasAccess) {
      if (typeof logSecurityEvent === 'function') {
        logSecurityEvent({
          eventType: 'AUTHORIZATION_FAILURE',
          severity: 'WARN',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'FAILURE',
          details: { attemptedResource: 'central-portal', path: req.originalUrl }
        }).catch(() => {});
      }
      return res.status(403).json({ error: 'Access denied: Central Portal permission required.' });
    }
    next();
  };

  // Guard 2: Production Upload / Write Access
  const requireUploadAccess = (req, res, next) => {
    if (!req.session || !req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const hasWrite =
      isSuperAdmin(req.user) ||
      (req.user.role === 'admin' && req.user.canUploadProduction !== false) ||
      req.user.canUploadProduction === true;

    if (!hasWrite) {
      if (typeof logSecurityEvent === 'function') {
        logSecurityEvent({
          eventType: 'AUTHORIZATION_FAILURE',
          severity: 'WARN',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'FAILURE',
          details: { attemptedResource: 'central-portal-upload', path: req.originalUrl }
        }).catch(() => {});
      }
      return res.status(403).json({ error: 'Access denied: Production upload permission required.' });
    }
    next();
  };

  // Guard 3: Admin Only (Rollback)
  const requirePortalAdmin = (req, res, next) => {
    if (!req.session || !req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!isPortalAdmin(req.user)) {
      if (typeof logSecurityEvent === 'function') {
        logSecurityEvent({
          eventType: 'AUTHORIZATION_FAILURE',
          severity: 'WARN',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'FAILURE',
          details: { attemptedResource: 'central-portal-admin', path: req.originalUrl }
        }).catch(() => {});
      }
      return res.status(403).json({ error: 'Administrative privileges required for rollback.' });
    }
    next();
  };

  router.use(requireAuth, requireCentralPortalAccess);

  // 1. Metadata & Effective T-1 Info
  router.get('/meta', (req, res) => {
    const todayIST = centralDb.getTodayIST();
    const effectiveDate = centralDb.getEffectiveDateIST();
    const { season, seasonStartDate, seasonEndDate } = centralDb.deriveSeasonFromDate(effectiveDate);
    const scope = centralDb.getUserScope(req.user);
    const canUpload =
      isSuperAdmin(req.user) ||
      (req.user.role === 'admin' && req.user.canUploadProduction !== false) ||
      req.user.canUploadProduction === true;

    res.json({
      todayIST,
      effectiveDate,
      currentSeason: season,
      seasonStartDate,
      seasonEndDate,
      lockedUnits: centralDb.LOCKED_UNITS,
      divisions: centralDb.DIVISIONS,
      streams: centralDb.STREAM_DEFINITIONS,
      allowedStreams: scope.assignedStreams || centralDb.STREAM_KEYS,
      assignedStreams: scope.assignedStreams || [],
      canUpload,
      isAdmin: isPortalAdmin(req.user),
      assignedUnit: scope.assignedUnit || ''
    });
  });

  // 2. Aggregated Division Summary (On-Date T-1 & To-Date Season Cumulative)
  router.get('/summary', async (req, res) => {
    try {
      const { date, unit, season } = req.query;
      const summary = await centralDb.getSummary({
        date: date || null,
        unit: unit || 'ALL',
        season: season || null,
        user: req.user
      });
      res.json(summary);
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message || 'Failed to compute Central Portal summary' });
    }
  });

  // 3. Paginated Records Table
  router.get('/records', async (req, res) => {
    try {
      const { streamKey, division, unit, from, to, page, limit } = req.query;
      const result = await centralDb.getPaginatedRecords({
        streamKey,
        division,
        unit,
        from,
        to,
        page,
        limit,
        user: req.user
      });
      res.json(result);
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message || 'Failed to fetch production records' });
    }
  });

  // 4. Manual Single Record Upsert (respects T-1 & assignedUnit)
  router.post('/records', requireUploadAccess, async (req, res) => {
    try {
      const record = await centralDb.upsertManualRecord(req.body, req.user);
      if (typeof logSecurityEvent === 'function') {
        await logSecurityEvent({
          eventType: 'CENTRAL_PORTAL_RECORD_SAVED',
          severity: 'INFO',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'SUCCESS',
          details: { unit: record.unit, streamKey: record.streamKey, productionDate: record.productionDate, quantity: record.quantity }
        }).catch(() => {});
      }
      res.status(201).json({ success: true, record });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message || 'Failed to save production record' });
    }
  });

  // 5. Download Multi-Sheet Excel Template
  router.get('/template', (req, res) => {
    try {
      const buffer = centralDb.generateTemplateWorkbookBuffer(req.user);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="RBPSSK_Central_Portal_Template.xlsx"');
      res.send(buffer);
    } catch (err) {
      res.status(500).json({ error: 'Failed to generate Excel template' });
    }
  });

  // 6. Bulk Upload Dry-Run Preview (Zero DB writes)
  router.post('/upload/preview', requireUploadAccess, (req, res) => {
    centralFileUpload.single('file')(req, res, async (uploadErr) => {
      if (uploadErr) {
        return res.status(400).json({ error: uploadErr.message });
      }
      if (!req.file || !req.file.buffer) {
        return res.status(400).json({ error: 'Please upload a valid .xlsx, .xls, or .csv file.' });
      }
      try {
        const preview = await centralDb.parseAndValidateUpload({
          buffer: req.file.buffer,
          fileName: req.file.originalname || 'upload.xlsx',
          user: req.user
        });
        res.json(preview);
      } catch (err) {
        res.status(400).json({ error: err.message || 'Dry-run validation failed' });
      }
    });
  });

  // 7. Bulk Upload Commit
  router.post('/upload/commit', requireUploadAccess, async (req, res) => {
    try {
      const { previewToken, importValidOnly } = req.body || {};
      if (!previewToken) {
        return res.status(400).json({ error: 'previewToken is required. Run upload preview first.' });
      }
      const batch = await centralDb.commitUploadBatch({
        previewToken,
        importValidOnly: Boolean(importValidOnly),
        user: req.user
      });

      if (typeof logSecurityEvent === 'function') {
        await logSecurityEvent({
          eventType: 'CENTRAL_PORTAL_BULK_IMPORT',
          severity: 'INFO',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'SUCCESS',
          details: {
            batchId: batch.id,
            fileName: batch.fileName,
            insertedCount: batch.insertedCount,
            updatedCount: batch.updatedCount,
            affectedStreams: batch.affectedStreams
          }
        }).catch(() => {});
      }

      res.json({ success: true, batch });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Failed to commit upload batch' });
    }
  });

  // 8. List Upload Batches
  router.get('/batches', async (req, res) => {
    try {
      const batches = await centralDb.fetchBatches(req.user);
      res.json({ batches });
    } catch (err) {
      res.status(500).json({ error: 'Failed to load upload history batches' });
    }
  });

  // 9. Admin Rollback Batch
  router.post('/batches/:batchId/rollback', requirePortalAdmin, async (req, res) => {
    try {
      const result = await centralDb.rollbackBatch(req.params.batchId, req.user);
      if (typeof logSecurityEvent === 'function') {
        await logSecurityEvent({
          eventType: 'CENTRAL_PORTAL_BATCH_ROLLBACK',
          severity: 'WARN',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'SUCCESS',
          details: { batchId: req.params.batchId, revertedCount: result.revertedCount }
        }).catch(() => {});
      }
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(err.status || 400).json({ error: err.message || 'Failed to rollback batch' });
    }
  });

  return router;
};
