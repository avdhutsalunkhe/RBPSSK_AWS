/**
 * MongoDB Data Access Layer for Centralized Enterprise Portal System
 * Provides full persistence for all portal entities, sessions, crushing data, and security audit logs.
 */

require('dotenv').config();
const { MongoClient } = require('mongodb');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const DB_NAME = process.env.MONGODB_DB_NAME || 'rbpssk_portal_db';
const MONGO_RETRY_MS = parseInt(process.env.MONGODB_RETRY_MS || '30000', 10);
let client = null;
let dbInstance = null;
let mongoUnavailableUntil = 0;
let lastMongoError = null;

function getClient() {
  if (!client) {
    client = new MongoClient(MONGODB_URI, {
      maxPoolSize: 20,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 1500,
      connectTimeoutMS: 1500
    });
  }
  return client;
}

function markMongoDown(err) {
  lastMongoError = err;
  mongoUnavailableUntil = Date.now() + MONGO_RETRY_MS;
  dbInstance = null;
}

async function getDb() {
  if (dbInstance) return dbInstance;
  if (Date.now() < mongoUnavailableUntil) {
    const err = lastMongoError || new Error('MongoDB temporarily unavailable (circuit open)');
    throw err;
  }
  try {
    const c = getClient();
    await c.connect();
    dbInstance = c.db(DB_NAME);
    mongoUnavailableUntil = 0;
    lastMongoError = null;
    return dbInstance;
  } catch (err) {
    markMongoDown(err);
    throw err;
  }
}

/**
 * Initialize MongoDB collections and indexes
 */
async function initDatabase() {
  try {
    const db = await getDb();

    // 1. Users
    const usersCol = db.collection('portal_users');
    await usersCol.createIndex({ id: 1 }, { unique: true });
    await usersCol.createIndex({ username: 1 }, { unique: true });
    await usersCol.createIndex({ employeeId: 1 });

    // 2. Portals
    const portalsCol = db.collection('portals');
    await portalsCol.createIndex({ id: 1 }, { unique: true });
    await portalsCol.createIndex({ category: 1 });

    // 3. Permissions
    const permsCol = db.collection('portal_permissions');
    await permsCol.createIndex({ userId: 1 }, { unique: true });

    // 4. Credentials
    const credsCol = db.collection('portal_credentials');
    await credsCol.createIndex({ id: 1 }, { unique: true });
    await credsCol.createIndex({ userId: 1, portalId: 1 });

    // 5. Personal Links
    const linksCol = db.collection('personal_links');
    await linksCol.createIndex({ id: 1 }, { unique: true });
    await linksCol.createIndex({ userId: 1, displayOrder: 1 });

    // 6. Crushing Seasons & Units
    const seasonsCol = db.collection('crushing_seasons');
    await seasonsCol.createIndex({ id: 1 }, { unique: true });

    const unitsCol = db.collection('crushing_units');
    await unitsCol.createIndex({ id: 1 }, { unique: true });
    await unitsCol.createIndex({ unitNumber: 1 });

    // 7. Crushing & Multi-Division Production Records (Shared Collection)
    const recordsCol = db.collection('crushing_records');
    await recordsCol.createIndex({ id: 1 }, { unique: true });
    await recordsCol.createIndex({ date: 1, unitNumber: 1 });
    await recordsCol.createIndex(
      { unit: 1, streamKey: 1, productionDate: 1 },
      { unique: true, partialFilterExpression: { streamKey: { $exists: true } } }
    );
    await recordsCol.createIndex({ productionDate: 1, season: 1 });

    // 8. Import Batches & Errors (Shared Collection)
    const batchesCol = db.collection('crushing_import_batches');
    await batchesCol.createIndex({ id: 1 }, { unique: true });
    await batchesCol.createIndex({ batchType: 1, createdAt: -1 });

    const errorsCol = db.collection('crushing_import_errors');
    await errorsCol.createIndex({ batchId: 1 });

    // 9. Sessions (with TTL index for automated expiration)
    const sessionsCol = db.collection('portal_sessions');
    await sessionsCol.createIndex({ id: 1 }, { unique: true });
    await sessionsCol.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });

    // 10. Audit Events
    const auditCol = db.collection('security_audit_events');
    await auditCol.createIndex({ id: 1 }, { unique: true });
    await auditCol.createIndex({ timestamp: -1 });

    // 11. Enterprise Tools
    const toolsCol = db.collection('tools');
    await toolsCol.createIndex({ id: 1 }, { unique: true });
    await toolsCol.createIndex({ category: 1 });

    // 12. Announcements (single-document config)
    const announcementsCol = db.collection('announcements');
    await announcementsCol.createIndex({ key: 1 }, { unique: true });

    // Ensure default crushing metadata exists
    await initDefaultCrushingMetadata(db);

    console.log(`[MONGODB] Connected and initialized collections in database: ${DB_NAME}`);
    return true;
  } catch (err) {
    console.error('[MONGODB] Initialization error:', err.message);
    throw err;
  }
}

async function initDefaultCrushingMetadata(db) {
  const seasonsCol = db.collection('crushing_seasons');
  const countSeasons = await seasonsCol.countDocuments();
  if (countSeasons === 0) {
    await seasonsCol.insertMany([
      { id: 'season-2025-2026', name: '2025-2026', startDate: '2025-10-01', endDate: '2026-04-30', isCurrent: true, targetCrushingTons: 1500000 },
      { id: 'season-2024-2025', name: '2024-2025', startDate: '2024-10-01', endDate: '2025-04-30', isCurrent: false, targetCrushingTons: 1400000 }
    ]);
  }

  const unitsCol = db.collection('crushing_units');
  const countUnits = await unitsCol.countDocuments();
  if (countUnits === 0) {
    await unitsCol.insertMany([
      { id: 'unit-1', unitNumber: 1, name: 'Unit 1 (Primary Mill)', capacityTonsPerDay: 5000, isActive: true },
      { id: 'unit-2', unitNumber: 2, name: 'Unit 2 (Expansion Mill)', capacityTonsPerDay: 3500, isActive: true }
    ]);
  }
}

// ==========================================
// USER REPOSITORY
// ==========================================
function sanitizeMongoDoc(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return rest;
}

async function getUsers() {
  const db = await getDb();
  const docs = await db.collection('portal_users').find({}).toArray();
  return docs.map(sanitizeMongoDoc);
}

async function getUserById(id) {
  const db = await getDb();
  const doc = await db.collection('portal_users').findOne({ id });
  return sanitizeMongoDoc(doc);
}

async function getUserByUsername(username) {
  const db = await getDb();
  const doc = await db.collection('portal_users').findOne({ username });
  return sanitizeMongoDoc(doc);
}

async function saveUser(user) {
  const db = await getDb();
  const doc = {
    id: user.id,
    username: user.username,
    employeeId: user.employeeId || '',
    displayName: user.displayName || user.username,
    department: user.department || 'General',
    email: user.email ? String(user.email).trim().toLowerCase() : null,
    role: user.role || 'user',
    passwordHash: user.passwordHash,
    altPasswordHash: user.altPasswordHash || null,
    resetPasswordToken: user.resetPasswordToken || null,
    resetPasswordExpires: user.resetPasswordExpires || null,
    isActive: user.isActive !== false,
    canAccessCrushing: user.canAccessCrushing !== undefined ? Boolean(user.canAccessCrushing) : (user.username === '2668'),
    canAccessAttendance: user.canAccessAttendance !== undefined ? Boolean(user.canAccessAttendance) : (user.username === '2668' || user.role === 'admin' || user.role === 'superadmin'),
    canAccessTools: user.canAccessTools !== undefined ? Boolean(user.canAccessTools) : (user.username === '2668' || user.role === 'superadmin'),
    canAccessCentralPortal: user.canAccessCentralPortal !== undefined ? Boolean(user.canAccessCentralPortal) : (user.username === '2668' || user.role === 'admin' || user.role === 'superadmin'),
    canUploadProduction: user.canUploadProduction !== undefined ? Boolean(user.canUploadProduction) : (user.username === '2668' || user.role === 'admin' || user.role === 'superadmin'),
    assignedUnit: user.assignedUnit || '',
    assignedStreams: Array.isArray(user.assignedStreams) ? user.assignedStreams : [],
    mustChangePassword: !!user.mustChangePassword,
    mfaEnabled: !!user.mfaEnabled,
    mfaSecretEncrypted: user.mfaSecretEncrypted || null,
    recoveryCodesHashed: Array.isArray(user.recoveryCodesHashed) ? user.recoveryCodesHashed : [],
    failedLoginAttempts: user.failedLoginAttempts || 0,
    lockoutUntil: user.lockoutUntil || null,
    lastLoginAt: user.lastLoginAt || null,
    createdAt: user.createdAt || new Date().toISOString(),
    updatedAt: user.updatedAt || new Date().toISOString()
  };

  await db.collection('portal_users').updateOne(
    { id: user.id },
    { $set: doc },
    { upsert: true }
  );
  return getUserById(user.id);
}

async function updateUser(id, updates) {
  const db = await getDb();
  const clean = { ...updates, updatedAt: new Date().toISOString() };
  delete clean._id;
  delete clean.id;

  await db.collection('portal_users').updateOne(
    { id },
    { $set: clean }
  );
  return getUserById(id);
}

async function deleteUser(id) {
  const db = await getDb();
  const res = await db.collection('portal_users').deleteOne({ id });
  await db.collection('portal_permissions').deleteOne({ userId: id });
  await db.collection('portal_credentials').deleteMany({ userId: id });
  await db.collection('personal_links').deleteMany({ userId: id });
  return res.deletedCount > 0;
}

// ==========================================
// PORTAL REPOSITORY
// ==========================================
function mapPortalDoc(doc) {
  if (!doc) return null;
  const p = sanitizeMongoDoc(doc);
  p.url = p.url || p.targetUrl || '';
  p.targetUrl = p.targetUrl || p.url || '';
  return p;
}

async function getPortals() {
  const db = await getDb();
  const docs = await db.collection('portals').find({}).sort({ displayOrder: 1, name: 1 }).toArray();
  return docs.map(mapPortalDoc);
}

async function getPortalById(id) {
  const db = await getDb();
  const doc = await db.collection('portals').findOne({ id });
  return mapPortalDoc(doc);
}

async function savePortal(p) {
  const db = await getDb();
  const finalUrl = p.url || p.targetUrl || '';
  const doc = {
    id: p.id,
    name: p.name,
    category: p.category || 'General',
    url: finalUrl,
    targetUrl: finalUrl,
    description: p.description || '',
    subtitle: p.subtitle || '',
    bannerImage: p.bannerImage || '',
    owner: p.owner || '',
    contactPerson: p.contactPerson || '',
    supportEmail: p.supportEmail || '',
    supportPhone: p.supportPhone || '',
    instructions: p.instructions || '',
    notes: p.notes || '',
    vaultEnabled: p.vaultEnabled !== false,
    openInNewTab: p.openInNewTab !== false,
    links: Array.isArray(p.links) ? p.links : [],
    department: p.department || '',
    icon: p.icon || 'globe',
    displayOrder: p.displayOrder || 0,
    requiresAuth: p.requiresAuth !== false,
    isActive: p.isActive !== false,
    createdAt: p.createdAt || new Date().toISOString(),
    updatedAt: p.updatedAt || new Date().toISOString()
  };

  await db.collection('portals').updateOne(
    { id: p.id },
    { $set: doc },
    { upsert: true }
  );
  return getPortalById(p.id);
}

async function updatePortal(id, updates) {
  const db = await getDb();
  const clean = { ...updates, updatedAt: new Date().toISOString() };
  if (clean.url || clean.targetUrl) {
    clean.url = clean.url || clean.targetUrl;
    clean.targetUrl = clean.url;
  }
  delete clean._id;
  delete clean.id;

  await db.collection('portals').updateOne(
    { id },
    { $set: clean }
  );
  return getPortalById(id);
}

async function deletePortal(id) {
  const db = await getDb();
  const res = await db.collection('portals').deleteOne({ id });
  await db.collection('portal_credentials').deleteMany({ portalId: id });
  return res.deletedCount > 0;
}

// ==========================================
// PERMISSIONS REPOSITORY
// ==========================================
async function getAllPermissions() {
  const db = await getDb();
  const docs = await db.collection('portal_permissions').find({}).toArray();
  const res = {};
  for (const d of docs) {
    res[d.userId] = d.portalIds || [];
  }
  return res;
}

async function getUserPermissions(userId) {
  const db = await getDb();
  const doc = await db.collection('portal_permissions').findOne({ userId });
  return {
    portalIds: doc ? (doc.portalIds || []) : [],
    canAccessCrushing: doc ? (doc.canAccessCrushing === true) : false
  };
}

async function setUserPermissions(userId, portalIds, canAccessCrushing) {
  const db = await getDb();
  const uniqueIds = Array.from(new Set(portalIds || []));
  const updateDoc = {
    userId,
    portalIds: uniqueIds,
    updatedAt: new Date().toISOString()
  };
  if (canAccessCrushing !== undefined) {
    updateDoc.canAccessCrushing = Boolean(canAccessCrushing);
  }
  await db.collection('portal_permissions').updateOne(
    { userId },
    { $set: updateDoc },
    { upsert: true }
  );
  if (canAccessCrushing !== undefined) {
    await db.collection('portal_users').updateOne(
      { id: userId },
      { $set: { canAccessCrushing: Boolean(canAccessCrushing), updatedAt: new Date().toISOString() } }
    );
  }
  return { portalIds: uniqueIds, canAccessCrushing: updateDoc.canAccessCrushing };
}

// ==========================================
// CREDENTIALS VAULT REPOSITORY
// ==========================================
async function getAllCredentials() {
  const db = await getDb();
  const docs = await db.collection('portal_credentials').find({}).toArray();
  return docs.map(sanitizeMongoDoc);
}

async function getCredentialsForUser(userId) {
  const db = await getDb();
  const docs = await db.collection('portal_credentials').find({ userId }).toArray();
  return docs.map(sanitizeMongoDoc);
}

async function getCredentialById(id) {
  const db = await getDb();
  const doc = await db.collection('portal_credentials').findOne({ id });
  return sanitizeMongoDoc(doc);
}

async function saveCredential(cred) {
  const db = await getDb();
  const doc = {
    id: cred.id,
    userId: cred.userId,
    portalId: cred.portalId || '',
    portalUsername: cred.portalUsername || '',
    encryptedPassword: cred.encryptedPassword || null,
    notes: cred.notes || '',
    createdAt: cred.createdAt || new Date().toISOString(),
    updatedAt: cred.updatedAt || new Date().toISOString()
  };

  await db.collection('portal_credentials').updateOne(
    { id: cred.id },
    { $set: doc },
    { upsert: true }
  );
  return getCredentialById(cred.id);
}

async function deleteCredential(id) {
  const db = await getDb();
  const res = await db.collection('portal_credentials').deleteOne({ id });
  return res.deletedCount > 0;
}

// ==========================================
// PERSONAL LINKS REPOSITORY
// ==========================================
async function getPersonalLinks(userId) {
  const db = await getDb();
  const docs = await db.collection('personal_links')
    .find({ userId })
    .sort({ displayOrder: 1, createdAt: -1 })
    .toArray();
  return docs.map(sanitizeMongoDoc);
}

async function getPersonalLinkById(id, userId) {
  const db = await getDb();
  const query = { id };
  if (userId) query.userId = userId;
  const doc = await db.collection('personal_links').findOne(query);
  return sanitizeMongoDoc(doc);
}

async function savePersonalLink(link) {
  const db = await getDb();
  const doc = {
    id: link.id,
    userId: link.userId,
    title: link.title,
    url: link.url,
    description: link.description || '',
    category: link.category || 'General',
    tags: Array.isArray(link.tags) ? link.tags : [],
    icon: link.icon || '',
    displayOrder: link.displayOrder || 0,
    createdAt: link.createdAt || new Date().toISOString(),
    updatedAt: link.updatedAt || new Date().toISOString()
  };

  await db.collection('personal_links').updateOne(
    { id: link.id },
    { $set: doc },
    { upsert: true }
  );
  return getPersonalLinkById(link.id);
}

async function deletePersonalLink(id, userId) {
  const db = await getDb();
  const query = { id };
  if (userId) query.userId = userId;
  const res = await db.collection('personal_links').deleteOne(query);
  return res.deletedCount > 0;
}

async function getAllPersonalLinksAdmin() {
  const db = await getDb();
  const docs = await db.collection('personal_links')
    .find({})
    .sort({ userId: 1, displayOrder: 1 })
    .toArray();
  return docs.map(sanitizeMongoDoc);
}

// ==========================================
// CRUSHING DATA ENGINE
// ==========================================
async function getCrushingFullState() {
  const db = await getDb();
  const seasons = (await db.collection('crushing_seasons').find({}).toArray()).map(sanitizeMongoDoc);
  const units = (await db.collection('crushing_units').find({}).sort({ unit_number: 1, unitNumber: 1 }).toArray()).map(sanitizeMongoDoc);
  const records = (await db.collection('crushing_records').find({ streamKey: { $exists: false }, recordType: { $ne: 'central_portal' } }).sort({ crushing_date: 1, date: 1, unit_number: 1, unitNumber: 1 }).toArray()).map(sanitizeMongoDoc);
  const batches = (await db.collection('crushing_import_batches').find({ batchType: { $ne: 'central_portal' } }).sort({ imported_at: -1, uploadedAt: -1 }).toArray()).map(sanitizeMongoDoc);
  const errors = (await db.collection('crushing_import_errors').find({}).sort({ created_at: -1 }).toArray()).map(sanitizeMongoDoc);

  return {
    crushing_seasons: seasons.map(s => ({
      id: s.id,
      season_name: s.season_name || s.name,
      start_date: s.start_date || s.startDate,
      end_date: s.end_date || s.endDate,
      status: s.status || (s.isCurrent ? 'active' : 'completed'),
      target_crushing_tons: parseFloat(s.target_crushing_tons !== undefined ? s.target_crushing_tons : (s.targetCrushingTons || 0)) || 0,
      created_at: s.created_at || s.createdAt || new Date().toISOString()
    })),
    crushing_units: units.map(u => ({
      id: u.id,
      unit_number: u.unit_number !== undefined ? u.unit_number : u.unitNumber,
      unit_name: u.unit_name || u.name,
      capacity_tcd: parseFloat(u.capacity_tcd !== undefined ? u.capacity_tcd : (u.capacityTonsPerDay || 0)) || 0,
      status: u.status || (u.isActive !== false ? 'active' : 'inactive')
    })),
    crushing_records: records.map(r => ({
      id: r.id,
      crushing_date: r.crushing_date || r.date,
      unit_number: r.unit_number !== undefined ? r.unit_number : r.unitNumber,
      total_crushing: parseFloat(r.total_crushing !== undefined ? r.total_crushing : r.totalCrushing) || 0,
      season_id: r.season_id || r.seasonId,
      import_batch_id: r.import_batch_id || r.importBatchId,
      created_at: r.created_at || r.createdAt || new Date().toISOString(),
      updated_at: r.updated_at || r.updatedAt || new Date().toISOString()
    })),
    crushing_import_batches: batches.map(b => ({
      id: b.id,
      file_name: b.file_name || b.fileName,
      total_rows: b.total_rows || b.totalRows || 0,
      successful_rows: b.successful_rows || b.importedCount || 0,
      failed_rows: b.failed_rows || b.failedCount || 0,
      duplicate_rows: b.duplicate_rows || b.duplicateCount || 0,
      imported_at: b.imported_at || b.uploadedAt || new Date().toISOString(),
      imported_by: b.imported_by || b.uploadedBy || 'Admin'
    })),
    crushing_import_errors: errors.map(e => ({
      id: e.id,
      batch_id: e.batch_id || e.batchId,
      row_number: e.row_number || e.rowNumber,
      raw_data: e.raw_data || e.rawData,
      error_message: e.error_message || e.errorMessage,
      created_at: e.created_at || new Date().toISOString()
    })),
    // Aliases for compatibility
    seasons: seasons,
    units: units,
    records: records,
    importBatches: batches
  };
}

async function insertCrushingRecords(records) {
  if (!Array.isArray(records) || records.length === 0) return 0;
  const db = await getDb();
  let count = 0;
  for (const r of records) {
    const doc = {
      id: r.id,
      crushing_date: r.crushing_date || r.date,
      date: r.crushing_date || r.date,
      unit_number: r.unit_number !== undefined ? r.unit_number : r.unitNumber,
      unitNumber: r.unit_number !== undefined ? r.unit_number : r.unitNumber,
      total_crushing: parseFloat(r.total_crushing !== undefined ? r.total_crushing : r.totalCrushing) || 0,
      totalCrushing: parseFloat(r.total_crushing !== undefined ? r.total_crushing : r.totalCrushing) || 0,
      season_id: r.season_id || r.seasonId || 'season-2026-27',
      seasonId: r.season_id || r.seasonId || 'season-2026-27',
      import_batch_id: r.import_batch_id || r.importBatchId || null,
      importBatchId: r.import_batch_id || r.importBatchId || null,
      created_at: r.created_at || new Date().toISOString(),
      updated_at: r.updated_at || new Date().toISOString()
    };
    await db.collection('crushing_records').updateOne(
      { id: r.id },
      { $set: doc },
      { upsert: true }
    );
    count++;
  }
  return count;
}


async function saveCrushingBatch(batch, errors = []) {
  const db = await getDb();
  const doc = {
    id: batch.id,
    file_name: batch.file_name || batch.fileName,
    fileName: batch.file_name || batch.fileName,
    uploaded_at: batch.imported_at || batch.uploadedAt || new Date().toISOString(),
    uploadedAt: batch.imported_at || batch.uploadedAt || new Date().toISOString(),
    imported_at: batch.imported_at || batch.uploadedAt || new Date().toISOString(),
    uploaded_by: batch.imported_by || batch.uploadedBy || 'Admin',
    imported_by: batch.imported_by || batch.uploadedBy || 'Admin',
    total_rows: batch.total_rows || batch.totalRows || 0,
    totalRows: batch.total_rows || batch.totalRows || 0,
    successful_rows: batch.successful_rows || batch.importedCount || 0,
    importedCount: batch.successful_rows || batch.importedCount || 0,
    failed_rows: batch.failed_rows || batch.failedCount || 0,
    failedCount: batch.failed_rows || batch.failedCount || 0,
    duplicate_rows: batch.duplicate_rows || batch.duplicateCount || 0,
    duplicateCount: batch.duplicate_rows || batch.duplicateCount || 0
  };

  await db.collection('crushing_import_batches').updateOne(
    { id: batch.id },
    { $set: doc },
    { upsert: true }
  );

  const errorList = Array.isArray(batch.errors) && batch.errors.length > 0 ? batch.errors : (Array.isArray(errors) ? errors : []);
  if (errorList.length > 0) {
    const errorDocs = errorList.map(err => ({
      batchId: batch.id,
      batch_id: batch.id,
      rowNumber: err.row_number || err.rowNumber || err.row || 0,
      row_number: err.row_number || err.rowNumber || err.row || 0,
      raw_data: err.raw_data || err.rawData || {},
      errorMessage: err.error_message || err.errorMessage || err.error || 'Validation failed',
      error_message: err.error_message || err.errorMessage || err.error || 'Validation failed',
      created_at: new Date().toISOString()
    }));
    await db.collection('crushing_import_errors').insertMany(errorDocs);
  }
  return doc;
}


async function saveCrushingSeason(season) {
  const db = await getDb();
  await db.collection('crushing_seasons').updateOne(
    { id: season.id },
    { $set: season },
    { upsert: true }
  );
  return season;
}

async function saveCrushingUnit(unit) {
  const db = await getDb();
  await db.collection('crushing_units').updateOne(
    { id: unit.id },
    { $set: unit },
    { upsert: true }
  );
  return unit;
}

async function deleteCrushingUnit(id) {
  const db = await getDb();
  const res = await db.collection('crushing_units').deleteOne({ id });
  return res.deletedCount > 0;
}


async function clearCrushingTestData() {
  const db = await getDb();
  await db.collection('crushing_records').deleteMany({ streamKey: { $exists: false }, recordType: { $ne: 'central_portal' } });
  await db.collection('crushing_import_batches').deleteMany({ batchType: { $ne: 'central_portal' } });
  await db.collection('crushing_import_errors').deleteMany({});
  return true;
}

async function deleteCrushingBatch(batchId) {
  if (!batchId) return 0;
  const db = await getDb();
  const delRecs = await db.collection('crushing_records').deleteMany({
    $or: [{ import_batch_id: batchId }, { importBatchId: batchId }]
  });
  await db.collection('crushing_import_batches').deleteOne({ id: batchId });
  await db.collection('crushing_import_errors').deleteMany({
    $or: [{ batch_id: batchId }, { batchId: batchId }]
  });
  return delRecs.deletedCount;
}


// ==========================================
// SESSION MANAGEMENT STORE
// ==========================================
async function getSession(sessionId) {
  const db = await getDb();
  const doc = await db.collection('portal_sessions').findOne({ id: sessionId });
  return sanitizeMongoDoc(doc);
}

async function saveSession(sessionData) {
  const db = await getDb();
  const expiresAt = sessionData.absoluteExpiresAt
    ? new Date(sessionData.absoluteExpiresAt)
    : new Date(Date.now() + 8 * 3600 * 1000);

  const doc = {
    ...sessionData,
    expiresAt
  };

  await db.collection('portal_sessions').updateOne(
    { id: sessionData.id },
    { $set: doc },
    { upsert: true }
  );
  return doc;
}

async function destroySession(sessionId) {
  const db = await getDb();
  const res = await db.collection('portal_sessions').deleteOne({ id: sessionId });
  return res.deletedCount > 0;
}

async function destroyAllUserSessions(userId) {
  const db = await getDb();
  const res = await db.collection('portal_sessions').deleteMany({ userId });
  return res.deletedCount > 0;
}

async function pruneExpiredSessions() {
  const db = await getDb();
  const now = new Date();
  await db.collection('portal_sessions').deleteMany({
    $or: [
      { expiresAt: { $lt: now } },
      { idleExpiresAt: { $lt: Date.now() } }
    ]
  });
}

// ==========================================
// SECURITY AUDIT LOGGING
// ==========================================
async function logSecurityAuditEvent(event) {
  try {
    const db = await getDb();
    const doc = {
      id: event.id,
      timestamp: event.timestamp || new Date().toISOString(),
      eventType: event.eventType,
      severity: event.severity || 'INFO',
      userId: event.userId || null,
      ip: event.ip || null,
      userAgent: event.userAgent || null,
      correlationId: event.correlationId || null,
      resourceId: event.resourceId || null,
      result: event.result || 'SUCCESS',
      details: event.details || {},
      prevHash: event.prevHash || null,
      entryHash: event.entryHash || null
    };

    await db.collection('security_audit_events').insertOne(doc);
    return doc;
  } catch (err) {
    console.error('[MONGODB AUDIT LOG ERROR]', err.message);
  }
}

async function getSecurityAuditEvents(limit = 100, offset = 0) {
  const db = await getDb();
  const docs = await db.collection('security_audit_events')
    .find({})
    .sort({ timestamp: -1 })
    .skip(offset)
    .limit(limit)
    .toArray();
  return docs.map(sanitizeMongoDoc);
}

// ==========================================
// TOOLS
// ==========================================

async function getTools() {
  const db = await getDb();
  const docs = await db.collection('tools').find({}).sort({ createdAt: -1 }).toArray();
  return docs.map(sanitizeMongoDoc);
}

async function getToolById(id) {
  const db = await getDb();
  const doc = await db.collection('tools').findOne({ id });
  return doc ? sanitizeMongoDoc(doc) : null;
}

async function saveTool(tool) {
  const db = await getDb();
  await db.collection('tools').updateOne(
    { id: tool.id },
    { $set: { ...tool } },
    { upsert: true }
  );
  return tool;
}

async function deleteTool(id) {
  const db = await getDb();
  const res = await db.collection('tools').deleteOne({ id });
  return res.deletedCount > 0;
}

async function saveAllTools(tools) {
  const db = await getDb();
  if (!Array.isArray(tools) || tools.length === 0) return;
  for (const tool of tools) {
    await db.collection('tools').updateOne(
      { id: tool.id },
      { $set: { ...tool } },
      { upsert: true }
    );
  }
}

// ==========================================
// ANNOUNCEMENTS (single config document)
// ==========================================

const ANNOUNCEMENT_KEY = 'navbar_announcement';

async function getAnnouncement() {
  const db = await getDb();
  const doc = await db.collection('announcements').findOne({ key: ANNOUNCEMENT_KEY });
  if (!doc) return { enabled: false, text: '', type: 'info', speed: 'normal', link: '' };
  return sanitizeMongoDoc(doc);
}

async function saveAnnouncement(data) {
  const db = await getDb();
  const doc = { key: ANNOUNCEMENT_KEY, ...data };
  await db.collection('announcements').updateOne(
    { key: ANNOUNCEMENT_KEY },
    { $set: doc },
    { upsert: true }
  );
  return sanitizeMongoDoc(doc);
}

module.exports = {
  getClient,
  getDb,
  initDatabase,
  // Users
  getUsers,
  getUserById,
  getUserByUsername,
  saveUser,
  updateUser,
  deleteUser,
  // Portals
  getPortals,
  getPortalById,
  savePortal,
  updatePortal,
  deletePortal,
  // Permissions
  getAllPermissions,
  getUserPermissions,
  setUserPermissions,
  // Credentials
  getAllCredentials,
  getCredentialsForUser,
  getCredentialById,
  saveCredential,
  deleteCredential,
  // Personal Links
  getPersonalLinks,
  getPersonalLinkById,
  savePersonalLink,
  deletePersonalLink,
  getAllPersonalLinksAdmin,
  // Crushing
  getCrushingFullState,
  insertCrushingRecords,
  saveCrushingBatch,
  saveCrushingSeason,
  saveCrushingUnit,
  deleteCrushingUnit,
  clearCrushingTestData,
  deleteCrushingBatch,
  // Sessions
  getSession,
  saveSession,
  destroySession,
  destroyAllUserSessions,
  pruneExpiredSessions,
  // Audit
  logSecurityAuditEvent,
  getSecurityAuditEvents,
  // Tools
  getTools,
  getToolById,
  saveTool,
  deleteTool,
  saveAllTools,
  // Announcements
  getAnnouncement,
  saveAnnouncement
};
