/**
 * Automated & Manual Data Backup Service
 * Manages daily 6:00 PM backups, next-day pruning, manual backups, downloads, and restores.
 */

const fs = require('fs');
const path = require('path');
const { ZipArchive } = require('archiver');

const BACKUPS_DIR = path.join(__dirname, '..', 'backups');
const DATA_DIR = path.join(__dirname, '..', 'data');
const mongoDb = require('./mongo_db');

// Track last automated run date to avoid duplicate execution in the same 6 PM minute
let lastAutoBackupDate = null;
let schedulerInterval = null;

function formatBytes(bytes, decimals = 2) {
  if (!+bytes) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

function ensureBackupsDir() {
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
}

/**
 * Create a ZIP archive backup from MongoDB data
 * @param {string} type 'auto' | 'manual'
 * @returns {Promise<{ filename: string, fullPath: string, sizeBytes: number }>}
 */
async function createBackup(type = 'manual') {
  ensureBackupsDir();

  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const h = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');

  const filename = `backup_${type}_${y}-${m}-${d}_${h}-${min}-${s}.zip`;
  const targetZipPath = path.join(BACKUPS_DIR, filename);

  let dumpData = {};
  try {
    const db = await mongoDb.getDb();
    const [users, portals, perms, creds, links, seasons, units, records, batches, audit] = await Promise.all([
      db.collection('portal_users').find({}).toArray(),
      db.collection('portals').find({}).toArray(),
      db.collection('portal_permissions').find({}).toArray(),
      db.collection('portal_credentials').find({}).toArray(),
      db.collection('personal_links').find({}).toArray(),
      db.collection('crushing_seasons').find({}).toArray(),
      db.collection('crushing_units').find({}).toArray(),
      db.collection('crushing_records').find({}).toArray(),
      db.collection('crushing_import_batches').find({}).toArray(),
      db.collection('security_audit_events').find({}).sort({ timestamp: -1 }).limit(1000).toArray()
    ]);
    dumpData = { users, portals, perms, creds, links, seasons, units, records, batches, audit };
  } catch (err) {
    console.warn('[BACKUP] Warning querying MongoDB for backup:', err.message);
  }

  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(targetZipPath);
    const archive = new ZipArchive({
      zlib: { level: 9 } // Maximum compression
    });

    output.on('close', () => {
      const stats = fs.statSync(targetZipPath);
      console.log(`[BACKUP] Created ${type} backup: ${filename} (${formatBytes(stats.size)})`);
      resolve({
        filename,
        fullPath: targetZipPath,
        sizeBytes: stats.size,
        sizeFormatted: formatBytes(stats.size),
        createdAt: now.toISOString(),
        type
      });
    });

    archive.on('error', (err) => {
      console.error('[BACKUP] Archiving error:', err);
      reject(err);
    });

    archive.pipe(output);

    // Archive MongoDB collections as JSON snapshot inside zip
    archive.append(JSON.stringify(dumpData.users || [], null, 2), { name: 'users.json' });
    archive.append(JSON.stringify(dumpData.portals || [], null, 2), { name: 'portals.json' });
    archive.append(JSON.stringify(dumpData.perms || [], null, 2), { name: 'permissions.json' });
    archive.append(JSON.stringify(dumpData.creds || [], null, 2), { name: 'credentials.json' });
    archive.append(JSON.stringify(dumpData.links || [], null, 2), { name: 'personal_links.json' });
    archive.append(JSON.stringify({
      crushing_seasons: dumpData.seasons || [],
      crushing_units: dumpData.units || [],
      crushing_records: dumpData.records || [],
      crushing_import_batches: dumpData.batches || []
    }, null, 2), { name: 'crushing_data.json' });
    archive.append(JSON.stringify(dumpData.audit || [], null, 2), { name: 'security_audit_events.json' });

    archive.finalize();
  });
}

/**
 * Prune previous day automated backups:
 * "take backup at every 6 pm and delete next day and take new backup"
 * Keeps today's latest automated backup and deletes older automated backups from previous days.
 */
async function prunePreviousDayBackups() {
  ensureBackupsDir();
  try {
    const files = await fs.promises.readdir(BACKUPS_DIR);
    const todayStr = new Date().toISOString().slice(0, 10); // 'YYYY-MM-DD'

    // Look for automated backup zip files or older backup folders
    const autoZips = [];

    for (const f of files) {
      const fullPath = path.join(BACKUPS_DIR, f);
      const stat = await fs.promises.stat(fullPath);

      if (f.startsWith('backup_auto_') && f.endsWith('.zip')) {
        // e.g. backup_auto_2026-10-29_18-00-00.zip
        const match = f.match(/backup_auto_(\d{4}-\d{2}-\d{2})/);
        const fileDate = match ? match[1] : null;

        autoZips.push({
          filename: f,
          fullPath,
          fileDate,
          mtime: stat.mtimeMs
        });
      }
    }

    // Sort newest first
    autoZips.sort((a, b) => b.mtime - a.mtime);

    let prunedCount = 0;
    // Delete any automated backups from previous days (anything older than today, or beyond the newest 1)
    for (let i = 0; i < autoZips.length; i++) {
      const item = autoZips[i];
      // If there's a newer backup, and this backup is from a previous day (or index > 0)
      if (i > 0 && item.fileDate && item.fileDate < todayStr) {
        try {
          await fs.promises.unlink(item.fullPath);
          prunedCount++;
          console.log(`[BACKUP_RETENTION] Pruned previous day automated backup: ${item.filename}`);
        } catch (e) {
          console.error(`[BACKUP_RETENTION] Error removing old backup ${item.filename}:`, e.message);
        }
      }
    }

    return { prunedCount };
  } catch (err) {
    console.error('[BACKUP_RETENTION] Error during pruning:', err.message);
    return { prunedCount: 0 };
  }
}

/**
 * List all backups with file metadata
 */
async function listBackups() {
  ensureBackupsDir();
  const entries = await fs.promises.readdir(BACKUPS_DIR);
  const backups = [];

  for (const entry of entries) {
    const fullPath = path.join(BACKUPS_DIR, entry);
    try {
      const stat = await fs.promises.stat(fullPath);
      const isZip = entry.endsWith('.zip');
      const isDir = stat.isDirectory();

      if (!isZip && !isDir) continue;

      let type = 'manual';
      if (entry.includes('auto')) {
        type = 'auto';
      }

      backups.push({
        filename: entry,
        isDirectory: isDir,
        sizeBytes: stat.size,
        sizeFormatted: formatBytes(stat.size),
        createdAt: stat.mtime.toISOString(),
        mtimeMs: stat.mtimeMs,
        type
      });
    } catch (e) {
      // skip unreadable
    }
  }

  // Sort newest first
  backups.sort((a, b) => b.mtimeMs - a.mtimeMs);
  if (backups.length > 0) {
    backups[0].isLatest = true;
  }

  return backups;
}

/**
 * Delete a specific backup file
 */
async function deleteBackup(filename) {
  // Prevent path traversal
  const safeName = path.basename(filename);
  const targetPath = path.join(BACKUPS_DIR, safeName);

  if (!fs.existsSync(targetPath)) {
    throw new Error('Backup file does not exist');
  }

  const stat = await fs.promises.stat(targetPath);
  if (stat.isDirectory()) {
    await fs.promises.rm(targetPath, { recursive: true, force: true });
  } else {
    await fs.promises.unlink(targetPath);
  }

  return { success: true, deleted: safeName };
}

/**
 * Restore data from backup ZIP
 */
async function restoreBackup(filename) {
  const safeName = path.basename(filename);
  const zipPath = path.join(BACKUPS_DIR, safeName);

  if (!fs.existsSync(zipPath)) {
    throw new Error('Backup file not found');
  }

  // Use unzipper or node stream extraction
  // Take a safety backup of existing data first
  await createBackup('pre_restore_safety');

  // Node child_process or powershell Expand-Archive on Windows
  const { execFile } = require('child_process');
  return new Promise((resolve, reject) => {
    const tempExtractDir = path.join(BACKUPS_DIR, `restore_temp_${Date.now()}`);
    fs.mkdirSync(tempExtractDir, { recursive: true });

    // Extract using PowerShell Expand-Archive (built-in on Windows)
    const psCommand = `Expand-Archive -Path "${zipPath}" -DestinationPath "${tempExtractDir}" -Force`;
    execFile('powershell.exe', ['-NoProfile', '-Command', psCommand], async (error, stdout, stderr) => {
      if (error) {
        console.error('[RESTORE] Extraction error:', stderr || error.message);
        try { fs.rmSync(tempExtractDir, { recursive: true, force: true }); } catch (e) {}
        return reject(new Error('Failed to extract backup archive'));
      }

      try {
        // Find extracted data folder
        let sourceDataDir = path.join(tempExtractDir, 'data');
        if (!fs.existsSync(sourceDataDir)) {
          sourceDataDir = tempExtractDir;
        }

        // Restore collections into MongoDB
        const filesToRestore = await fs.promises.readdir(sourceDataDir);
        for (const f of filesToRestore) {
          const src = path.join(sourceDataDir, f);
          const stat = await fs.promises.stat(src);
          if (!stat.isFile() || !f.endsWith('.json')) continue;
          try {
            const content = JSON.parse(await fs.promises.readFile(src, 'utf8'));
            if (f === 'users.json' && Array.isArray(content)) {
              for (const u of content) await mongoDb.saveUser(u);
            } else if (f === 'portals.json' && Array.isArray(content)) {
              for (const p of content) await mongoDb.savePortal(p);
            } else if (f === 'permissions.json') {
              if (Array.isArray(content)) {
                for (const p of content) {
                  if (p.userId) await mongoDb.setUserPermissions(p.userId, p.portalIds || []);
                }
              } else if (typeof content === 'object') {
                for (const [uid, pids] of Object.entries(content)) {
                  if (Array.isArray(pids)) await mongoDb.setUserPermissions(uid, pids);
                }
              }
            } else if (f === 'credentials.json' && Array.isArray(content)) {
              for (const c of content) await mongoDb.saveCredential(c);
            } else if (f === 'personal_links.json' && Array.isArray(content)) {
              for (const l of content) await mongoDb.savePersonalLink(l);
            } else if (f === 'crushing_data.json' && typeof content === 'object') {
              if (content.crushing_seasons) {
                for (const s of content.crushing_seasons) await mongoDb.saveCrushingSeason(s);
              }
              if (content.crushing_units) {
                for (const u of content.crushing_units) await mongoDb.saveCrushingUnit(u);
              }
              if (content.crushing_records && content.crushing_records.length > 0) {
                await mongoDb.insertCrushingRecords(content.crushing_records);
              }
              if (content.crushing_import_batches) {
                for (const b of content.crushing_import_batches) await mongoDb.saveCrushingBatch(b);
              }
            }
          } catch (itemErr) {
            console.warn(`[RESTORE] Warning restoring ${f}:`, itemErr.message);
          }
        }

        // Cleanup temp
        fs.rmSync(tempExtractDir, { recursive: true, force: true });
        console.log(`[RESTORE] Successfully restored data from ${safeName}`);
        resolve({ success: true, restoredFrom: safeName });
      } catch (copyErr) {
        try { fs.rmSync(tempExtractDir, { recursive: true, force: true }); } catch (e) {}
        reject(copyErr);
      }
    });
  });
}

/**
 * Calculate the next scheduled automated backup (Next 6:00 PM)
 */
function getNextScheduledBackupInfo() {
  const now = new Date();
  const scheduledToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18, 0, 0, 0);

  let nextRun = scheduledToday;
  if (now.getTime() >= scheduledToday.getTime()) {
    // If it's already past 18:00 today, next run is tomorrow at 18:00
    nextRun = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 18, 0, 0, 0);
  }

  const msRemaining = nextRun.getTime() - now.getTime();
  const hoursRemaining = Math.floor(msRemaining / (1000 * 60 * 60));
  const minutesRemaining = Math.floor((msRemaining % (1000 * 60 * 60)) / (1000 * 60));

  return {
    scheduleTime: '06:00 PM (18:00 Local Time)',
    frequency: 'Daily',
    retentionPolicy: 'Prunes previous day backup after taking new backup',
    nextRunDate: nextRun.toISOString(),
    nextRunFormatted: nextRun.toLocaleString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }),
    countdownText: `${hoursRemaining}h ${minutesRemaining}m remaining`
  };
}

/**
 * Start Automated 6:00 PM Backup Scheduler (Disabled: data stored in database)
 */
function startBackupScheduler() {
  console.log('[BACKUP_SCHEDULER] Automated daily file backup scheduler is disabled (data stored in database).');
}

module.exports = {
  createBackup,
  prunePreviousDayBackups,
  listBackups,
  deleteBackup,
  restoreBackup,
  getNextScheduledBackupInfo,
  startBackupScheduler
};
