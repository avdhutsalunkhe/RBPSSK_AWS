const express = require('express');
const path = require('path');
const fs = require('fs');

/**
 * Modular System Backups & Restores Router (Admin only)
 */
module.exports = function createBackupsRoutes(deps) {
  const router = express.Router();
  const {
    backupService,
    crushingDb,
    requireAdmin,
    logSecurityEvent
  } = deps;

  router.use(requireAdmin);

  // List all backups and automated schedule status
  router.get('/', async (req, res) => {
    try {
      const backups = await backupService.listBackups();
      const schedule = backupService.getNextScheduledBackupInfo();
      res.json({ backups, schedule });
    } catch (err) {
      console.error('[API_BACKUPS] Error listing backups:', err);
      res.status(500).json({ error: 'Failed to retrieve backups' });
    }
  });

  // Create manual backup
  router.post('/create', async (req, res) => {
    try {
      const backup = await backupService.createBackup('manual');
      logSecurityEvent({
        eventType: 'DATA_BACKUP_CREATED',
        severity: 'INFO',
        userId: req.user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS',
        details: { filename: backup.filename, size: backup.sizeFormatted }
      });
      res.json({ success: true, backup });
    } catch (err) {
      console.error('[API_BACKUPS] Error creating backup:', err);
      res.status(500).json({ error: 'Failed to create backup: ' + err.message });
    }
  });

  // Download backup archive
  router.get('/:filename/download', async (req, res) => {
    try {
      const safeName = path.basename(req.params.filename);
      const filePath = path.join(__dirname, '..', 'backups', safeName);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ error: 'Backup file not found' });
      }
      res.download(filePath, safeName);
    } catch (err) {
      console.error('[API_BACKUPS] Error downloading backup:', err);
      res.status(500).json({ error: 'Failed to download backup' });
    }
  });

  // Delete a backup
  router.delete('/:filename', async (req, res) => {
    try {
      const result = await backupService.deleteBackup(req.params.filename);
      logSecurityEvent({
        eventType: 'DATA_BACKUP_DELETED',
        severity: 'WARN',
        userId: req.user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS',
        details: { filename: req.params.filename }
      });
      res.json(result);
    } catch (err) {
      console.error('[API_BACKUPS] Error deleting backup:', err);
      res.status(500).json({ error: 'Failed to delete backup: ' + err.message });
    }
  });

  // Restore data from backup
  router.post('/:filename/restore', async (req, res) => {
    try {
      const result = await backupService.restoreBackup(req.params.filename);
      logSecurityEvent({
        eventType: 'DATA_BACKUP_RESTORED',
        severity: 'CRITICAL',
        userId: req.user.id,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        result: 'SUCCESS',
        details: { filename: req.params.filename }
      });
      // Invalidate cached crushing data so live queries pick up restored files
      await crushingDb.loadData();
      res.json(result);
    } catch (err) {
      console.error('[API_BACKUPS] Error restoring backup:', err);
      res.status(500).json({ error: 'Failed to restore backup: ' + err.message });
    }
  });

  return router;
};
