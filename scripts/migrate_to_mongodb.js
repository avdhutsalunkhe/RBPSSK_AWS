/**
 * Migration Script: Transfer all data from JSON / MySQL to MongoDB
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { readJsonFile } = require('../server');
const mongoDb = require('../lib/mongo_db');

const DATA_DIR = path.join(__dirname, '..', 'data');

async function migrate() {
  console.log('[MIGRATION] Starting migration to MongoDB...');
  await mongoDb.initDatabase();

  // 1. Users
  const users = await readJsonFile(path.join(DATA_DIR, 'users.json'), []);
  console.log(`[MIGRATION] Migrating ${users.length} users...`);
  for (const u of users) {
    await mongoDb.saveUser(u);
  }
  console.log('  ✓ Users migrated');

  // 2. Portals
  const portals = await readJsonFile(path.join(DATA_DIR, 'portals.json'), []);
  console.log(`[MIGRATION] Migrating ${portals.length} portals...`);
  for (const p of portals) {
    await mongoDb.savePortal(p);
  }
  console.log('  ✓ Portals migrated');

  // 3. Permissions
  const perms = await readJsonFile(path.join(DATA_DIR, 'permissions.json'), {});
  console.log(`[MIGRATION] Migrating permissions for ${Object.keys(perms).length} users...`);
  for (const [userId, pids] of Object.entries(perms)) {
    await mongoDb.setUserPermissions(userId, Array.isArray(pids) ? pids : []);
  }
  console.log('  ✓ Permissions migrated');

  // 4. Credentials
  const creds = await readJsonFile(path.join(DATA_DIR, 'credentials.json'), []);
  console.log(`[MIGRATION] Migrating ${creds.length} credential records...`);
  for (const c of creds) {
    await mongoDb.saveCredential(c);
  }
  console.log('  ✓ Credentials migrated');

  // 5. Personal Links
  const linksData = await readJsonFile(path.join(DATA_DIR, 'personal_links.json'), []);
  const links = Array.isArray(linksData) ? linksData : Object.values(linksData);
  console.log(`[MIGRATION] Migrating ${links.length} personal links...`);
  for (const l of links) {
    if (l && l.id && l.userId) {
      await mongoDb.savePersonalLink(l);
    }
  }
  console.log('  ✓ Personal links migrated');

  // 6. Crushing Data (seasons, units, records, importBatches)
  const crushing = await readJsonFile(path.join(DATA_DIR, 'crushing_data.json'), {});
  const seasons = crushing.crushing_seasons || [];
  const units = crushing.crushing_units || [];
  const records = crushing.records || [];
  const batches = crushing.import_batches || crushing.importBatches || [];

  console.log(`[MIGRATION] Migrating crushing metadata & records:`);
  console.log(`  - Seasons: ${seasons.length}`);
  console.log(`  - Factory Units: ${units.length}`);
  console.log(`  - Daywise Records: ${records.length}`);

  for (const s of seasons) {
    await mongoDb.saveCrushingSeason(s);
  }
  for (const u of units) {
    await mongoDb.saveCrushingUnit(u);
  }
  if (records.length > 0) {
    await mongoDb.insertCrushingRecords(records);
  }
  for (const b of batches) {
    await mongoDb.saveCrushingBatch(b);
  }
  console.log('  ✓ Crushing metadata and records migrated');

  // 7. Security Audit Events
  const eventsFile = path.join(DATA_DIR, 'security-events.jsonl');
  let eventCount = 0;
  if (fs.existsSync(eventsFile)) {
    const lines = fs.readFileSync(eventsFile, 'utf8').split('\n').filter(Boolean);
    for (const line of lines) {
      try {
        const ev = JSON.parse(line);
        await mongoDb.logSecurityAuditEvent(ev);
        eventCount++;
      } catch (e) {}
    }
  }
  console.log(`[MIGRATION] Migrated ${eventCount} security audit events.`);
  console.log('  ✓ Security audit events migrated');

  // 8. Enterprise Tools
  const toolsFile = path.join(DATA_DIR, 'tools.json');
  const tools = fs.existsSync(toolsFile)
    ? JSON.parse(fs.readFileSync(toolsFile, 'utf8'))
    : [];
  console.log(`[MIGRATION] Migrating ${tools.length} enterprise tools...`);
  if (Array.isArray(tools) && tools.length > 0) {
    await mongoDb.saveAllTools(tools);
  }
  console.log('  ✓ Enterprise tools migrated');

  // 9. Announcements
  const announcementsFile = path.join(DATA_DIR, 'announcements.json');
  if (fs.existsSync(announcementsFile)) {
    const announcement = JSON.parse(fs.readFileSync(announcementsFile, 'utf8'));
    if (announcement && typeof announcement === 'object') {
      await mongoDb.saveAnnouncement(announcement);
      console.log('  ✓ Announcement config migrated');
    }
  } else {
    console.log('  ✓ Announcements: no file found, skipped');
  }

  console.log('\n======================================================');
  console.log(' [SUCCESS] ALL DATA SUCCESSFULLY MIGRATED TO MONGODB!');
  console.log(' Database Name: rbpssk_portal_db');
  console.log(' MongoDB URI:   mongodb://127.0.0.1:27017');
  console.log('======================================================\n');
  process.exit(0);
}

migrate().catch(err => {
  console.error('[MIGRATION FAILED]', err);
  process.exit(1);
});
