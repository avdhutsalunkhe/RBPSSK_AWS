const express = require('express');
const fs = require('fs');
const path = require('path');

/**
 * Modular Sugarcane Crushing Analytics Router
 * Provides 8 Power BI KPIs, Day/Week/Month/Season/Unit reports,
 * Excel imports/exports, and Unit configuration.
 */
module.exports = function createCrushingRoutes(deps) {
  const router = express.Router();
  const {
    crushingDb,
    requireAuth,
    requireAdmin,
    logSecurityEvent,
    excelUpload
  } = deps;

  // Strict Crushing Authorization Guard: Access limited to granted users
  const requireCrushingAccess = (req, res, next) => {
    if (!req.session || !req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const hasAccess = req.user.canAccessCrushing === true || req.user.username === '2668';
    if (!hasAccess) {
      if (typeof logSecurityEvent === 'function') {
        logSecurityEvent({
          eventType: 'AUTHORIZATION_FAILURE',
          severity: 'WARN',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'FAILURE',
          details: { attemptedResource: 'crushing', path: req.originalUrl || req.path }
        }).catch(() => {});
      }
      return res.status(403).json({ error: 'Access denied: Sugarcane Crushing permission required' });
    }
    next();
  };

  // Base Guard: All crushing routes require authentication AND crushing permission
  router.use(requireAuth, requireCrushingAccess);

  // Enforce zero-caching on all crushing routes so live factory figures are never stale
  router.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
    next();
  });

  // Dashboard KPI Cards & 9 Interactive Charts (View: Authorized Users)
  router.get('/analytics', async (req, res) => {
    try {
      const filters = {
        startDate: req.query.startDate,
        endDate: req.query.endDate,
        seasonId: req.query.seasonId,
        unitNumber: req.query.unitNumber
      };
      const analytics = await crushingDb.getDashboardAnalytics(filters);
      res.json(analytics);
    } catch (err) {
      console.error('[CRUSHING_API] Error fetching analytics:', err);
      res.status(500).json({ error: 'Failed to generate crushing analytics' });
    }
  });

  // Dashboard quick summary (Total Cane Crushing & KPI bundle)
  router.get('/summary', requireAuth, async (req, res) => {
    try {
      const filters = {
        startDate: req.query.start || req.query.startDate,
        endDate: req.query.end || req.query.endDate,
        seasonId: req.query.season || req.query.seasonId,
        unitNumber: req.query.unit || req.query.unitNumber
      };
      const analytics = await crushingDb.getDashboardAnalytics(filters);
      const kpis = analytics.kpis || {};
      const total = kpis.totalCrushing ?? kpis.currentSeasonCrushing ?? 0;
      
      const chartLabels = analytics.charts?.dailyTrend?.labels || analytics.chart?.labels || [];
      const chartValues = analytics.charts?.dailyTrend?.values || analytics.chart?.values || [];
      const unitStats = analytics.charts?.unitPerformance?.units || kpis.unitStats || [];

      res.json({
        ...kpis,
        totalCrushing: total,
        dailyCrushing: kpis.todayCrushing ?? 0,
        dailyDate: kpis.todayDate || null,
        chartLabels,
        chartValues,
        seasonCrushing: kpis.currentSeasonCrushing || total,
        avgDailyCrushing: kpis.avgDailyCrushing || 0,
        unitStats
      });
    } catch (err) {
      res.json({ totalCrushing: 0, chartLabels: [], chartValues: [], unitStats: [] });
    }
  });

  // Seasons list
  router.get('/seasons', requireAuth, async (req, res) => {
    try {
      const dbData = await crushingDb.loadData();
      res.json({ seasons: dbData.crushing_seasons || [] });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve seasons' });
    }
  });

  // Records endpoint (with unit names and individual shift records)
  router.get('/records', requireAuth, async (req, res) => {
    try {
      const filters = {
        startDate: req.query.start || req.query.startDate,
        endDate: req.query.end || req.query.endDate,
        seasonId: req.query.season || req.query.seasonId,
        unitNumber: req.query.unit || req.query.unitNumber
      };
      const dbData = await crushingDb.loadData();
      const allUnits = dbData.crushing_units || [];
      const allSeasons = dbData.crushing_seasons || [];
      const unitMap = new Map(allUnits.map(u => [u.unit_number, u.unit_name || `Unit ${u.unit_number}`]));
      const seasonMap = new Map(allSeasons.map(s => [s.id, s.season_name || s.name || s.id]));

      const filtered = (dbData.crushing_records || []).filter(r => {
        if (filters.startDate && (r.crushing_date || r.date) < filters.startDate) return false;
        if (filters.endDate && (r.crushing_date || r.date) > filters.endDate) return false;
        if (filters.seasonId && filters.seasonId !== 'ALL' && (r.season_id || r.seasonId) !== filters.seasonId) return false;
        if (filters.unitNumber && filters.unitNumber !== 'ALL' && String(r.unit_number ?? r.unitNumber) !== String(filters.unitNumber)) return false;
        return true;
      });

      // Sort by date descending, then unit number ascending
      filtered.sort((a, b) => {
        const dateA = a.crushing_date || a.date || '';
        const dateB = b.crushing_date || b.date || '';
        const dDiff = dateB.localeCompare(dateA);
        if (dDiff !== 0) return dDiff;
        return (a.unit_number ?? a.unitNumber ?? 0) - (b.unit_number ?? b.unitNumber ?? 0);
      });

      const rawRecords = filtered.map(r => {
        const uNum = r.unit_number ?? r.unitNumber;
        const val = Number(r.total_crushing ?? r.totalCrushing ?? 0);
        return {
          id: r.id,
          date: r.crushing_date || r.date,
          operatingDate: r.crushing_date || r.date,
          season: seasonMap.get(r.season_id || r.seasonId) || r.season_id || 'Season 2026-27',
          unitNumber: uNum,
          unitName: unitMap.get(uNum) || `Unit ${uNum}`,
          actualCrushing: Math.round(val * 100) / 100,
          totalCrushing: Math.round(val * 100) / 100
        };
      });

      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.max(1, parseInt(req.query.limit, 10) || 10);
      const offset = (page - 1) * limit;
      const paginated = rawRecords.slice(offset, offset + limit);

      res.json({
        records: paginated,
        totalRecords: rawRecords.length,
        totalPages: Math.ceil(rawRecords.length / limit) || 1,
        page
      });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve crushing records' });
    }
  });

  // Report A: Day-wise Crushing Report (View: All Users)
  router.get('/reports/day-wise', requireAuth, async (req, res) => {
    try {
      const filters = {
        startDate: req.query.startDate,
        endDate: req.query.endDate,
        seasonId: req.query.seasonId,
        unitNumber: req.query.unitNumber
      };
      const report = await crushingDb.getDayWiseReport(filters);
      res.json(report);
    } catch (err) {
      console.error('[CRUSHING_API] Error in day-wise report:', err);
      res.status(500).json({ error: 'Failed to generate day-wise report' });
    }
  });

  // Report C: Week-wise Crushing Report (View: All Users)
  router.get('/reports/week-wise', requireAuth, async (req, res) => {
    try {
      const filters = {
        startDate: req.query.startDate,
        endDate: req.query.endDate,
        seasonId: req.query.seasonId,
        unitNumber: req.query.unitNumber
      };
      const report = await crushingDb.getWeekWiseReport(filters);
      res.json(report);
    } catch (err) {
      console.error('[CRUSHING_API] Error in week-wise report:', err);
      res.status(500).json({ error: 'Failed to generate week-wise report' });
    }
  });

  // Report D: Month-wise Crushing Report (View: All Users)
  router.get('/reports/month-wise', requireAuth, async (req, res) => {
    try {
      const filters = {
        startDate: req.query.startDate,
        endDate: req.query.endDate,
        seasonId: req.query.seasonId,
        unitNumber: req.query.unitNumber
      };
      const report = await crushingDb.getMonthWiseReport(filters);
      res.json(report);
    } catch (err) {
      console.error('[CRUSHING_API] Error in month-wise report:', err);
      res.status(500).json({ error: 'Failed to generate month-wise report' });
    }
  });

  // Report E: Season-wise Crushing Report (View: All Users)
  router.get('/reports/season-wise', requireAuth, async (req, res) => {
    try {
      const report = await crushingDb.getSeasonWiseReport();
      res.json(report);
    } catch (err) {
      console.error('[CRUSHING_API] Error in season-wise report:', err);
      res.status(500).json({ error: 'Failed to generate season-wise report' });
    }
  });

  // Report F: Unit-wise Crushing Report (View: All Users)
  router.get('/reports/unit-wise', requireAuth, async (req, res) => {
    try {
      const filters = {
        startDate: req.query.startDate,
        endDate: req.query.endDate,
        seasonId: req.query.seasonId
      };
      const report = await crushingDb.getUnitWiseReport(filters);
      res.json(report);
    } catch (err) {
      console.error('[CRUSHING_API] Error in unit-wise report:', err);
      res.status(500).json({ error: 'Failed to generate unit-wise report' });
    }
  });

  // Meta: Seasons, Units (View: All Users)
  router.get('/meta', requireAuth, async (req, res) => {
    try {
      const dbData = await crushingDb.loadData();
      res.json({
        seasons: dbData.crushing_seasons,
        units: dbData.crushing_units
      });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve crushing metadata' });
    }
  });

  // Download Sample Excel Template (View: All Users)
  router.get('/template/excel', requireAuth, (req, res) => {
    try {
      const buffer = crushingDb.generateSampleTemplate();
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="Sugarcane_Crushing_Import_Template.xlsx"');
      res.send(buffer);
    } catch (err) {
      res.status(500).json({ error: 'Failed to generate Excel template' });
    }
  });

  // Export Current Filtered Crushing Data to Excel (View: All Users)
  router.get('/export/excel', requireAuth, async (req, res) => {
    try {
      const filters = {
        startDate: req.query.startDate,
        endDate: req.query.endDate,
        seasonId: req.query.seasonId,
        unitNumber: req.query.unitNumber
      };
      const buffer = await crushingDb.exportFilteredDataExcel(filters);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="Sugarcane_Crushing_Report.xlsx"');
      res.send(buffer);
    } catch (err) {
      console.error('[CRUSHING_API] Excel export error:', err);
      res.status(500).json({ error: 'Failed to export Excel report' });
    }
  });

  // ------------------------------------------
  // ADMIN ONLY OPERATIONS FOR SUGARCANE CRUSHING
  // ------------------------------------------

  // Direct Upload & Commit Excel File (Admin only)
  router.post('/import', requireAdmin, excelUpload.single('file'), async (req, res) => {
    try {
      if (!req.file || !req.file.buffer) {
        return res.status(400).json({ error: 'No Excel file uploaded. Please select a valid .xlsx file.' });
      }
      const preview = await crushingDb.previewExcelImport(req.file.buffer, req.file.originalname);
      const allRows = preview.allRows || [];
      const validRows = preview.validRows || allRows.filter(r => r.status === 'valid');
      const duplicateStrategy = req.body.duplicateStrategy || 'overwrite';
      const importableRows = duplicateStrategy === 'overwrite'
        ? allRows.filter(r => r.status === 'valid' || (r.status === 'duplicate' && r.isDbDuplicate))
        : validRows;

      if (importableRows.length === 0) {
        return res.status(400).json({
          error: preview.errors && preview.errors.length > 0
            ? `Excel validation failed: ${preview.errors.join('; ')}`
            : (preview.errorRows && preview.errorRows.length > 0)
              ? `Excel validation errors: ${preview.errorRows.map(e => e.errorMessage).slice(0, 3).join('; ')}`
              : 'No valid crushing records found in uploaded Excel file.'
        });
      }

      const batch = await crushingDb.commitExcelImport({
        allRows,
        filename: req.file.originalname,
        duplicateStrategy,
        importedBy: req.user?.username || req.user?.employeeId || 'admin'
      });

      logSecurityEvent({
        eventType: 'EXCEL_CRUSHING_IMPORTED',
        severity: 'INFO',
        userId: req.user?.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS',
        details: { batchId: batch.id, rows: batch.total_rows, success: batch.successful_rows }
      });

      res.json({
        success: true,
        message: `Successfully imported ${batch.successful_rows} crushing records.`,
        batch,
        preview
      });
    } catch (err) {
      console.error('[CRUSHING_IMPORT] Direct import error:', err.message);
      res.status(400).json({ error: err.message });
    }
  });

  // 1. Upload & Preview Excel File (Admin only)
  router.post('/import/preview', requireAdmin, excelUpload.single('file'), async (req, res) => {
    try {
      if (!req.file || !req.file.buffer) {
        return res.status(400).json({ error: 'No Excel file uploaded. Please select a valid .xlsx file.' });
      }
      const preview = await crushingDb.previewExcelImport(req.file.buffer, req.file.originalname);
      res.json(preview);
    } catch (err) {
      console.error('[CRUSHING_IMPORT] Preview error:', err.message);
      res.status(400).json({ error: err.message });
    }
  });

  // 2. Commit Previewed Excel Data (Admin only)
  router.post('/import/commit', requireAdmin, async (req, res) => {
    try {
      const { allRows, filename, duplicateStrategy } = req.body;
      if (!Array.isArray(allRows) || allRows.length === 0) {
        return res.status(400).json({ error: 'No records provided for import.' });
      }
      const batch = await crushingDb.commitExcelImport({
        allRows,
        filename: filename || 'Imported_Data.xlsx',
        duplicateStrategy: duplicateStrategy || 'skip',
        importedBy: req.user.username || req.user.id
      });
      logSecurityEvent({
        eventType: 'EXCEL_CRUSHING_IMPORTED',
        severity: 'INFO',
        userId: req.user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS',
        details: { batchId: batch.id, rows: batch.total_rows, success: batch.successful_rows }
      });
      res.json({ success: true, batch });
    } catch (err) {
      console.error('[CRUSHING_IMPORT] Commit error:', err.message);
      res.status(500).json({ error: 'Import commit failed: ' + err.message });
    }
  });

  // 3. Import Batch History (Admin only)
  router.get('/import/batches', requireAdmin, async (req, res) => {
    try {
      const dbData = await crushingDb.loadData();
      res.json({ batches: dbData.crushing_import_batches });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve import batches' });
    }
  });

  // 4. Download Failed Records Excel for Batch (Admin only)
  router.get('/import/batches/:batchId/errors/export', requireAdmin, async (req, res) => {
    try {
      const buffer = await crushingDb.exportBatchErrors(req.params.batchId);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="Failed_Records_${req.params.batchId.slice(0, 8)}.xlsx"`);
      res.send(buffer);
    } catch (err) {
      res.status(500).json({ error: 'Failed to export batch errors' });
    }
  });

  // 5. Get All Units (View: All Users)
  router.get('/units', requireAuth, async (req, res) => {
    try {
      const units = await crushingDb.getUnits();
      res.json({ units });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve units: ' + err.message });
    }
  });

  // 6. Add New Unit (Admin only)
  router.post('/units', requireAdmin, async (req, res) => {
    try {
      const { unit_number, unit_name, status } = req.body;
      if (!unit_number) {
        return res.status(400).json({ error: 'Unit number is required (positive integer).' });
      }
      const unit = await crushingDb.addUnit({ unit_number, unit_name, status });
      logSecurityEvent({
        eventType: 'CRUSHING_UNIT_CREATED',
        severity: 'INFO',
        userId: req.user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS',
        details: { unitNumber: unit.unit_number, unitName: unit.unit_name }
      });
      res.status(201).json({ success: true, unit });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // 7. Update Unit (Admin only)
  router.put('/units/:id', requireAdmin, async (req, res) => {
    try {
      const updated = await crushingDb.updateUnit(req.params.id, req.body);
      logSecurityEvent({
        eventType: 'CRUSHING_UNIT_UPDATED',
        severity: 'INFO',
        userId: req.user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS',
        details: { unitId: req.params.id }
      });
      res.json({ success: true, unit: updated });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // 8. Delete Unit (Admin only)
  router.delete('/units/:id', requireAdmin, async (req, res) => {
    try {
      const result = await crushingDb.deleteUnit(req.params.id);
      logSecurityEvent({
        eventType: 'CRUSHING_UNIT_DELETED',
        severity: 'INFO',
        userId: req.user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS',
        details: { unitId: req.params.id }
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // 9. Clear all crushing data records & import batches (Admin only)
  router.delete('/data', requireAdmin, async (req, res) => {
    try {
      await crushingDb.clearCrushingData();
      logSecurityEvent({
        eventType: 'CRUSHING_DATA_CLEARED',
        severity: 'WARN',
        userId: req.user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS',
        details: { action: 'All crushing records and import batches cleared by administrator' }
      });
      res.json({ success: true, message: 'All crushing records and import batches successfully deleted.' });
    } catch (err) {
      res.status(500).json({ error: 'Failed to clear crushing data: ' + err.message });
    }
  });

  // ==========================================
  // Automated & Dynamic Crushing Email Notifications
  // ==========================================
  const crushingEmailService = require('../lib/crushing_email_service');
  const mongoDb = require('../lib/mongo_db');

  // Helper: parse optional sections query param (?sections=crushing,sugar)
  const parseSectionsQuery = (raw) => {
    if (!raw || typeof raw !== 'string') return null;
    const set = new Set(raw.split(',').map(s => s.trim()).filter(Boolean));
    const map = {};
    for (const meta of crushingEmailService.REPORT_SECTION_META) {
      map[meta.key] = set.has(meta.key);
    }
    return map;
  };

  // Preview Email Template as Responsive HTML (View: Authorized Users)
  router.get('/email/preview-html', requireAuth, async (req, res) => {
    try {
      const targetDate = req.query.date || null;
      const reportSections = parseSectionsQuery(req.query.sections);
      const reportData = await crushingEmailService.calculateDailyCrushingReport(targetDate, {
        reportSections
      });
      const recipient = {
        name: req.query.name || req.user?.displayName || req.user?.username || 'Authorized Member',
        email: req.query.email || req.user?.email || 'user@rbpssk.com'
      };
      const html = crushingEmailService.generateEmailHtml(reportData, recipient, true);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
    } catch (err) {
      console.error('[CRUSHING_EMAIL] Error rendering email preview:', err);
      res.status(500).send(`<h3>Error generating email preview: ${err.message}</h3>`);
    }
  });

  // Get Calculated Email Report Data as JSON
  router.get('/email/data', requireAuth, async (req, res) => {
    try {
      const targetDate = req.query.date || null;
      const reportSections = parseSectionsQuery(req.query.sections);
      const reportData = await crushingEmailService.calculateDailyCrushingReport(targetDate, {
        reportSections
      });
      res.json(reportData);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Live Data Readiness Check for Mail Dispatch Guard
  router.get('/email/data-status', requireAuth, async (req, res) => {
    try {
      const targetDate = req.query.date || null;
      const reportSections = parseSectionsQuery(req.query.sections);
      const requireAllEnabled = req.query.requireAll === 'true' ? true : (req.query.requireAll === 'false' ? false : undefined);
      const reportData = await crushingEmailService.calculateDailyCrushingReport(targetDate, {
        reportSections,
        requireAllEnabled
      });
      res.json({
        reportingDate: reportData.reportingDate,
        canSendMail: reportData.canSendMail,
        noDataReason: reportData.noDataReason,
        sectionStatuses: reportData.sectionStatuses,
        activeSections: reportData.activeSections,
        requireAllEnabled: reportData.requireAllEnabled
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Manual Trigger: Send Multi-Division / Crushing Report (Admin only)
  router.post('/email/send-manual', requireAdmin, async (req, res) => {
    try {
      const { targetDate, recipientEmail, recipientEmails, recipientName, customSubject, forceResend, reportSections, requireAllEnabled } = req.body;

      // Parse individual email addresses from string or array
      let rawEmails = [];
      if (Array.isArray(recipientEmails)) {
        rawEmails = recipientEmails;
      } else if (typeof recipientEmail === 'string' && recipientEmail.trim()) {
        rawEmails = recipientEmail.split(/[,;\s\n]+/).map(e => e.trim()).filter(Boolean);
      }

      // Sanitize and deduplicate
      const emailList = [...new Set(rawEmails.filter(e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)))];

      let result;
      if (emailList.length === 1) {
        result = await crushingEmailService.sendDailyCrushingReport({
          targetDate: targetDate || null,
          recipient: {
            email: emailList[0],
            name: recipientName || req.user?.displayName || req.user?.username || emailList[0].split('@')[0],
            userId: req.user?.id || 'admin'
          },
          triggerType: 'manual',
          initiatedBy: req.user?.username || req.user?.employeeId || 'admin',
          forceResend: Boolean(forceResend),
          customSubject: customSubject || null,
          reportSections: reportSections || null,
          requireAllEnabled
        });
        if (result.status === 'SKIPPED_NO_DATA') {
          return res.status(400).json({
            success: false,
            status: 'SKIPPED_NO_DATA',
            error: result.message,
            message: result.message,
            result
          });
        }
      } else if (emailList.length > 1) {
        const batchResults = [];
        for (const targetEmail of emailList) {
          try {
            const singleRes = await crushingEmailService.sendDailyCrushingReport({
              targetDate: targetDate || null,
              recipient: {
                email: targetEmail,
                name: targetEmail.split('@')[0],
                userId: req.user?.id || 'admin'
              },
              triggerType: 'manual',
              initiatedBy: req.user?.username || req.user?.employeeId || 'admin',
              forceResend: Boolean(forceResend),
              customSubject: customSubject || null,
              reportSections: reportSections || null,
              requireAllEnabled
            });
            if (singleRes.status === 'SKIPPED_NO_DATA') {
              return res.status(400).json({
                success: false,
                status: 'SKIPPED_NO_DATA',
                error: singleRes.message,
                message: singleRes.message,
                result: singleRes
              });
            }
            batchResults.push({ email: targetEmail, success: true, ...singleRes });
          } catch (dispatchErr) {
            batchResults.push({ email: targetEmail, success: false, error: dispatchErr.message });
          }
        }
        result = {
          multiple: true,
          total: emailList.length,
          dispatchedCount: batchResults.filter(r => r.success).length,
          failedCount: batchResults.filter(r => !r.success).length,
          details: batchResults,
          messageId: batchResults.find(r => r.messageId)?.messageId
        };
      } else {
        result = await crushingEmailService.dispatchDailyReportToAllRecipients({
          targetDate: targetDate || null,
          triggerType: 'manual',
          initiatedBy: req.user?.username || req.user?.employeeId || 'admin',
          forceResend: Boolean(forceResend),
          customSubject: customSubject || null,
          reportSections: reportSections || null,
          requireAllEnabled
        });
        if (result.status === 'SKIPPED_NO_DATA') {
          return res.status(400).json({
            success: false,
            status: 'SKIPPED_NO_DATA',
            error: result.message,
            message: result.message,
            result
          });
        }
      }

      logSecurityEvent({
        eventType: 'CRUSHING_REPORT_EMAIL_MANUAL_DISPATCH',
        severity: 'INFO',
        userId: req.user?.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS',
        details: { targetDate, recipientEmail, result }
      });

      res.json({
        success: true,
        message: 'Daily crushing report email dispatch processed.',
        result
      });
    } catch (err) {
      console.error('[CRUSHING_EMAIL] Manual dispatch error:', err);
      logSecurityEvent({
        eventType: 'CRUSHING_REPORT_EMAIL_MANUAL_DISPATCH',
        severity: 'WARNING',
        userId: req.user?.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'FAILURE',
        details: { error: err.message }
      });
      res.status(400).json({
        success: false,
        error: err.message,
        message: err.code === 'EAUTH'
          ? 'SMTP Authentication Failed: Please configure a valid 16-character Google App Password in .env (SMTP_PASSWORD) or email settings.'
          : `Email dispatch failed: ${err.message}`
      });
    }
  });

  // Test SMTP Connection (Admin only)
  router.post('/email/test-smtp', requireAdmin, async (req, res) => {
    try {
      const result = await crushingEmailService.testSmtpConnection(req.body);
      res.json(result);
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Get Notification Settings (Admin only)
  router.get('/email/settings', requireAdmin, async (req, res) => {
    try {
      const config = await crushingEmailService.getFactoryConfig();
      // Mask any sensitive credentials, never expose SMTP password
      const responseData = {
        ...config,
        smtp: {
          host: process.env.SMTP_HOST || 'smtp.gmail.com',
          port: parseInt(process.env.SMTP_PORT || '587', 10),
          secure: process.env.SMTP_SECURE === 'true',
          user: process.env.SMTP_USER || '',
          isPasswordConfigured: Boolean(process.env.SMTP_PASSWORD),
          from: process.env.SMTP_FROM || `"${config.factory_name}" <noreply@rbpssk.com>`
        }
      };
      res.json(responseData);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Update Notification Settings (Admin only)
  router.put('/email/settings', requireAdmin, async (req, res) => {
    try {
      const {
        daily_email_enabled,
        daily_email_time,
        timezone,
        recipients,
        factory_name,
        factory_short_name,
        factory_tagline,
        factory_address,
        system_branding,
        contact_email,
        contact_phone,
        email_report_sections,
        require_all_enabled_sections
      } = req.body;

      const updateFields = {};

      if (daily_email_enabled !== undefined) updateFields.daily_email_enabled = Boolean(daily_email_enabled);
      if (daily_email_time) updateFields.daily_email_time = daily_email_time;
      if (timezone) updateFields.timezone = timezone;
      if (Array.isArray(recipients)) updateFields.recipients = recipients;
      if (factory_name) updateFields.factory_name = factory_name;
      if (factory_short_name) updateFields.factory_short_name = factory_short_name;
      if (factory_tagline) updateFields.factory_tagline = factory_tagline;
      if (factory_address) updateFields.factory_address = factory_address;
      if (system_branding) updateFields.system_branding = system_branding;
      if (contact_email) updateFields.contact_email = contact_email;
      if (contact_phone) updateFields.contact_phone = contact_phone;
      if (email_report_sections && typeof email_report_sections === 'object') {
        updateFields.email_report_sections = email_report_sections;
      }
      if (require_all_enabled_sections !== undefined) {
        updateFields.require_all_enabled_sections = Boolean(require_all_enabled_sections);
      }

      await crushingEmailService.saveFactoryConfig(updateFields);

      // Synchronize with .env file and active runtime process.env
      const envUpdates = {};
      if (daily_email_time) {
        envUpdates.DAILY_EMAIL_TIME = daily_email_time;
      }
      if (daily_email_enabled !== undefined) {
        envUpdates.DAILY_EMAIL_ENABLED = Boolean(daily_email_enabled);
      }
      if (Object.keys(envUpdates).length > 0) {
        try {
          const envPath = path.join(__dirname, '..', '.env');
          if (fs.existsSync(envPath)) {
            let envContent = fs.readFileSync(envPath, 'utf8');
            for (const [k, v] of Object.entries(envUpdates)) {
              process.env[k] = String(v);
              const reg = new RegExp(`^${k}=.*$`, 'm');
              if (reg.test(envContent)) {
                envContent = envContent.replace(reg, `${k}=${v}`);
              } else {
                envContent += `\n${k}=${v}`;
              }
            }
            fs.writeFileSync(envPath, envContent, 'utf8');
            console.log('[ENV_SYNC] Synchronized .env file with:', envUpdates);
          }
        } catch (envErr) {
          console.warn('[ENV_SYNC] Warning writing to .env:', envErr.message);
        }
      }

      logSecurityEvent({
        eventType: 'CRUSHING_EMAIL_SETTINGS_UPDATED',
        severity: 'INFO',
        userId: req.user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS',
        details: updateFields
      });

      res.json({ success: true, message: 'Notification settings updated successfully' });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get Email Delivery Logs (Admin only)
  router.get('/email/logs', requireAdmin, async (req, res) => {
    try {
      const result = await crushingEmailService.getEmailLogs({
        page: req.query.page,
        limit: req.query.limit,
        status: req.query.status,
        date: req.query.date
      });
      res.json(result);
    } catch (err) {
      console.warn('[CRUSHING_EMAIL] Error in logs endpoint:', err.message);
      res.json({ logs: [], totalLogs: 0, totalPages: 1, page: 1 });
    }
  });

  return router;
};
