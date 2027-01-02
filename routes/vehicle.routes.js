const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const PDFDocument = require('pdfkit');
const nodemailer = require('nodemailer');
const { ObjectId } = require('mongodb');

/**
 * 3-Module Vehicle Management & Dispatch System
 * - Module 1 (user): Submit multi-location requests & view own requests
 * - Module 2 (gma): Forward requirements to VI, review VI reply, final Approve/Reject
 * - Module 3 (vi): Vehicle Master, Driver Master, VI Yes/No reply, Start/End Trip with Meter + Photos, Maintenance
 */
module.exports = function createVehicleRoutes(deps) {
  const router = express.Router();
  const {
    DATA_DIR,
    crypto,
    requireAuth,
    logSecurityEvent,
    readJsonFile,
    writeJsonFileAtomic,
    db
  } = deps;

  const VEHICLE_UPLOADS_DIR = path.join(__dirname, '..', 'uploads', 'vehicles');
  const FONT_PATH = path.join(__dirname, '..', 'assets', 'fonts', 'NotoSansDevanagari.ttf');
  const FALLBACK_DIR = path.join(DATA_DIR, 'vehicles');
  const OLD_WP_VEHICLES = path.join(DATA_DIR, 'wp_vehicles.json');

  const MASTERS_FILE = path.join(FALLBACK_DIR, 'masters.json');
  const DRIVERS_FILE = path.join(FALLBACK_DIR, 'drivers.json');
  const REQUESTS_FILE = path.join(FALLBACK_DIR, 'requests.json');
  const MAINT_FILE = path.join(FALLBACK_DIR, 'maintenance.json');

  for (const dir of [VEHICLE_UPLOADS_DIR, FALLBACK_DIR]) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }

  let indexesEnsured = false;
  let oldDataMigrated = false;

  async function getMongo() {
    if (!db || !db.getDb) return null;
    try {
      const mongoDb = await db.getDb();
      if (mongoDb && !indexesEnsured) {
        indexesEnsured = true;
        await Promise.all([
          mongoDb.collection('vehicle_masters').createIndex({ vehicleNo: 1 }, { unique: true }).catch(() => {}),
          mongoDb.collection('driver_masters').createIndex({ phoneNumber: 1 }).catch(() => {}),
          mongoDb.collection('vehicle_requests').createIndex({ requestCode: 1 }, { unique: true }).catch(() => {}),
          mongoDb.collection('vehicle_requests').createIndex({ status: 1, createdAt: -1 }).catch(() => {}),
          mongoDb.collection('vehicle_requests').createIndex({ 'requester.userId': 1 }).catch(() => {}),
          mongoDb.collection('vehicle_maintenance').createIndex({ vehicleId: 1, serviceDate: -1 }).catch(() => {}),
        ]);
      }
      return mongoDb;
    } catch {
      return null;
    }
  }

  // Migrate legacy wp_vehicles.json records once if vehicle_requests is empty
  async function migrateLegacyVehiclesIfNeeded() {
    if (oldDataMigrated) return;
    oldDataMigrated = true;
    try {
      if (!fs.existsSync(OLD_WP_VEHICLES)) return;
      const oldList = await readJsonFile(OLD_WP_VEHICLES, []);
      if (!Array.isArray(oldList) || oldList.length === 0) return;

      const mongoDb = await getMongo();
      if (mongoDb) {
        const existingCount = await mongoDb.collection('vehicle_requests').countDocuments();
        if (existingCount > 0) return;

        const mapped = oldList.map((v, idx) => ({
          requestCode: v.id || `VEH-LEGACY-${String(idx + 1).padStart(4, '0')}`,
          status: v.status === 'APPROVED' ? 'APPROVED' : v.status === 'REJECTED' ? 'REJECTED' : 'PENDING_GMA',
          requester: {
            userId: v.userId || '',
            name: v.requesterName || 'Employee',
            position: v.department || 'General',
            work: v.purpose || '',
            passengerCount: Number(v.passengers) || 1
          },
          locations: v.destination ? [String(v.destination)] : ['Not Specified'],
          requiredDate: v.date || '',
          requiredTime: '09:00',
          gmaReview: {
            forwardedToViAt: null,
            forwardedBy: null,
            finalDecision: v.status === 'APPROVED' ? 'APPROVED' : v.status === 'REJECTED' ? 'REJECTED' : null,
            decidedBy: null,
            decidedAt: null,
            remarks: ''
          },
          viResponse: { availability: null, respondedBy: null, respondedAt: null, remarks: '' },
          dispatch: {
            vehicleId: null,
            vehicleNo: v.assignedVehicle || '',
            vehicleModel: '',
            sittingCapacity: null,
            driverId: null,
            driverName: v.driverName || '',
            driverPhone: '',
            outTime: null,
            inTime: null,
            startMeterReading: null,
            startMeterPhoto: null,
            endMeterReading: null,
            endMeterPhoto: null,
            totalDistanceKm: null
          },
          createdAt: v.createdAt ? new Date(v.createdAt) : new Date(),
          updatedAt: new Date()
        }));
        if (mapped.length > 0) {
          await mongoDb.collection('vehicle_requests').insertMany(mapped).catch(() => {});
        }
      }
    } catch {}
  }

  function getUserVehicleRoles(user) {
    if (!user) return [];
    if (user.role === 'superadmin' || user.username === '2668') return ['user', 'gma', 'vi'];
    if (Array.isArray(user.vehicleRoles)) return user.vehicleRoles;
    if (user.role === 'admin') return ['user', 'gma', 'vi'];
    return ['user'];
  }

  function requireVehicleRole(requiredRole) {
    return (req, res, next) => {
      const roles = getUserVehicleRoles(req.user);
      if (!roles.includes(requiredRole)) {
        return res.status(403).json({ error: `Vehicle ${requiredRole.toUpperCase()} access required.` });
      }
      next();
    };
  }

  function requireSecurityOrVi(req, res, next) {
    if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
    const roles = getUserVehicleRoles(req.user);
    if (roles.includes('vi') || req.user.role === 'admin' || req.user.role === 'superadmin' || req.user.username === '2668') {
      return next();
    }
    return res.status(403).json({ error: 'Admin or Vehicle In-Charge access required.' });
  }

  function toIdStr(val) {
    return val ? String(val) : '';
  }

  function idQuery(id) {
    if (ObjectId.isValid(id)) return { $or: [{ _id: new ObjectId(id) }, { _id: id }] };
    return { _id: id };
  }

  const photoUpload = multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => cb(null, VEHICLE_UPLOADS_DIR),
      filename: (req, file, cb) => {
        const ext = path.extname(file.originalname || '.jpg').toLowerCase() || '.jpg';
        cb(null, `veh-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`);
      }
    }),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
      if (!allowed.includes(file.mimetype?.toLowerCase())) {
        return cb(new Error('Only JPG, PNG, and WebP photos up to 5MB are allowed.'));
      }
      cb(null, true);
    }
  });

  // Serve uploaded odometer / bill photos (cross-origin allowed for external Meter UI)
  router.get('/photos/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename || '');
    const fullPath = path.join(VEHICLE_UPLOADS_DIR, safeName);
    if (!fs.existsSync(fullPath)) return res.status(404).json({ error: 'Photo not found' });
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.sendFile(path.resolve(fullPath));
  });

  // ==========================================
  // SECURITY GATE: VEHICLE METER READING (NO LOGIN REQUIRED)
  // ==========================================
  router.get('/requests/security-queue', async (req, res) => {
    await migrateLegacyVehiclesIfNeeded();
    const mongoDb = await getMongo();
    const statuses = ['APPROVED', 'IN_PROGRESS', 'COMPLETED'];
    let list = [];
    if (mongoDb) {
      list = await mongoDb.collection('vehicle_requests')
        .find({ status: { $in: statuses } })
        .sort({ updatedAt: -1, createdAt: -1 })
        .toArray();
    } else {
      const all = await readJsonFile(REQUESTS_FILE, []);
      list = all.filter((r) => statuses.includes(r.status));
    }
    res.json({ requests: list.map((r) => ({ ...r, _id: toIdStr(r._id) })) });
  });

  const handleStartTrip = async (req, res) => {
    const { vehicleId, driverId, startMeterReading, outTime } = req.body || {};
    const meterNum = Number(startMeterReading);
    if (startMeterReading === undefined || startMeterReading === '' || Number.isNaN(meterNum) || meterNum < 0) {
      return res.status(400).json({ error: 'Valid Start Meter Reading is required.' });
    }

    const mongoDb = await getMongo();
    const now = new Date();
    let vehicleDoc = null;
    let driverDoc = null;
    const actorName = req.user?.displayName || req.user?.username || 'Security Gate';

    if (mongoDb) {
      const existing = await mongoDb.collection('vehicle_requests').findOne(idQuery(req.params.id));
      if (!existing) return res.status(404).json({ error: 'Request not found' });
      if (existing.status !== 'APPROVED') return res.status(400).json({ error: 'Trip must be APPROVED before starting journey.' });

      const resolvedVehicleId = vehicleId || existing.dispatch?.vehicleId || null;
      const resolvedDriverId = driverId || existing.dispatch?.driverId || null;

      if (resolvedVehicleId) {
        vehicleDoc = await mongoDb.collection('vehicle_masters').findOne(idQuery(resolvedVehicleId));
      }
      if (!vehicleDoc && existing.dispatch?.vehicleNo) {
        vehicleDoc = await mongoDb.collection('vehicle_masters').findOne({ vehicleNo: existing.dispatch.vehicleNo });
      }
      if (!vehicleDoc && !existing.dispatch?.vehicleNo) {
        return res.status(400).json({ error: 'Vehicle must be assigned before starting journey.' });
      }
      if (resolvedDriverId) {
        driverDoc = await mongoDb.collection('driver_masters').findOne(idQuery(resolvedDriverId));
      }

      const photoUrl = req.file ? `/api/vehicles/photos/${req.file.filename}` : null;

      await mongoDb.collection('vehicle_requests').updateOne(idQuery(req.params.id), {
        $set: {
          status: 'IN_PROGRESS',
          'dispatch.vehicleId': vehicleDoc ? toIdStr(vehicleDoc._id) : (existing.dispatch?.vehicleId || null),
          'dispatch.vehicleNo': vehicleDoc ? vehicleDoc.vehicleNo : existing.dispatch.vehicleNo,
          'dispatch.vehicleModel': vehicleDoc ? vehicleDoc.typeModel : (existing.dispatch?.vehicleModel || ''),
          'dispatch.sittingCapacity': vehicleDoc ? vehicleDoc.sittingCapacity : (existing.dispatch?.sittingCapacity || null),
          'dispatch.driverId': driverDoc ? toIdStr(driverDoc._id) : (existing.dispatch?.driverId || null),
          'dispatch.driverName': driverDoc ? driverDoc.driverName : (existing.dispatch?.driverName || ''),
          'dispatch.driverPhone': driverDoc ? driverDoc.phoneNumber : (existing.dispatch?.driverPhone || ''),
          'dispatch.outTime': outTime || now.toISOString(),
          'dispatch.startMeterReading': meterNum,
          'dispatch.startMeterPhoto': photoUrl,
          'dispatch.startMeterLoggedBy': actorName,
          updatedAt: now
        }
      });

      if (vehicleDoc) {
        await mongoDb.collection('vehicle_masters').updateOne(idQuery(vehicleDoc._id), { $set: { status: 'ON_TRIP', updatedAt: now } });
      }
      if (driverDoc) {
        await mongoDb.collection('driver_masters').updateOne(idQuery(driverDoc._id), { $set: { status: 'ON_TRIP', updatedAt: now } });
      }
    }

    await logSecurityEvent({
      eventType: 'VEHICLE_TRIP_STARTED',
      severity: 'INFO',
      userId: req.user?.id || 'security-gate',
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { requestId: req.params.id, vehicleNo: vehicleDoc?.vehicleNo, startMeterReading: meterNum, loggedBy: actorName }
    }).catch(() => {});

    if (global.broadcastVehicleMeterUpdate) global.broadcastVehicleMeterUpdate('TRIP_STARTED').catch(() => {});
    res.json({ success: true, status: 'IN_PROGRESS' });
  };

  router.patch('/requests/:id/start-trip', photoUpload.single('startMeterPhoto'), handleStartTrip);
  router.post('/requests/:id/start-trip', photoUpload.single('startMeterPhoto'), handleStartTrip);
  router.put('/requests/:id/start-trip', photoUpload.single('startMeterPhoto'), handleStartTrip);

  const handleEndTrip = async (req, res) => {
    const { endMeterReading, inTime, dieselLiters, dieselAmount, dieselSlipNo } = req.body || {};
    const endMeter = Number(endMeterReading);
    if (endMeterReading === undefined || endMeterReading === '' || Number.isNaN(endMeter) || endMeter < 0) {
      return res.status(400).json({ error: 'Valid End Meter Reading is required.' });
    }

    const parsedDieselLiters = dieselLiters !== undefined && dieselLiters !== '' ? Number(dieselLiters) : null;
    if (parsedDieselLiters !== null && (Number.isNaN(parsedDieselLiters) || parsedDieselLiters < 0)) {
      return res.status(400).json({ error: 'Diesel liters must be a valid non-negative number.' });
    }
    const parsedDieselAmount = dieselAmount !== undefined && dieselAmount !== '' ? Number(dieselAmount) : null;

    const mongoDb = await getMongo();
    const now = new Date();
    let totalDistanceKm = 0;
    let mileageKmPerLiter = null;
    const actorName = req.user?.displayName || req.user?.username || 'Security Gate';

    if (mongoDb) {
      const existing = await mongoDb.collection('vehicle_requests').findOne(idQuery(req.params.id));
      if (!existing) return res.status(404).json({ error: 'Request not found' });
      if (existing.status !== 'IN_PROGRESS') return res.status(400).json({ error: 'Trip must be IN_PROGRESS to complete.' });

      const startMeter = Number(existing.dispatch?.startMeterReading || 0);
      if (endMeter < startMeter) {
        return res.status(400).json({ error: `End meter (${endMeter}) cannot be less than Start meter (${startMeter}).` });
      }
      totalDistanceKm = Number((endMeter - startMeter).toFixed(2));
      const endFile = req.files?.endMeterPhoto?.[0] || req.file || null;
      const dieselFile = req.files?.dieselPhoto?.[0] || null;
      const photoUrl = endFile ? `/api/vehicles/photos/${endFile.filename}` : null;
      const dieselPhotoUrl = dieselFile ? `/api/vehicles/photos/${dieselFile.filename}` : (existing.dispatch?.dieselPhoto || null);

      const effectiveDiesel = parsedDieselLiters !== null ? parsedDieselLiters : (existing.dispatch?.dieselLiters ?? null);
      if (effectiveDiesel && effectiveDiesel > 0 && totalDistanceKm > 0) {
        mileageKmPerLiter = Number((totalDistanceKm / effectiveDiesel).toFixed(2));
      }

      const updateFields = {
        status: 'COMPLETED',
        'dispatch.inTime': inTime || now.toISOString(),
        'dispatch.endMeterReading': endMeter,
        'dispatch.endMeterPhoto': photoUrl,
        'dispatch.endMeterLoggedBy': actorName,
        'dispatch.totalDistanceKm': totalDistanceKm,
        'dispatch.mileageKmPerLiter': mileageKmPerLiter,
        updatedAt: now
      };
      if (parsedDieselLiters !== null) updateFields['dispatch.dieselLiters'] = parsedDieselLiters;
      if (parsedDieselAmount !== null && !Number.isNaN(parsedDieselAmount)) updateFields['dispatch.dieselAmount'] = parsedDieselAmount;
      if (dieselSlipNo !== undefined && String(dieselSlipNo).trim()) updateFields['dispatch.dieselSlipNo'] = String(dieselSlipNo).trim();
      if (dieselPhotoUrl) updateFields['dispatch.dieselPhoto'] = dieselPhotoUrl;

      await mongoDb.collection('vehicle_requests').updateOne(idQuery(req.params.id), { $set: updateFields });

      if (existing.dispatch?.vehicleId) {
        await mongoDb.collection('vehicle_masters').updateOne(idQuery(existing.dispatch.vehicleId), { $set: { status: 'AVAILABLE', updatedAt: now } });
      }
      if (existing.dispatch?.driverId) {
        await mongoDb.collection('driver_masters').updateOne(idQuery(existing.dispatch.driverId), { $set: { status: 'AVAILABLE', updatedAt: now } });
      }
    }

    await logSecurityEvent({
      eventType: 'VEHICLE_TRIP_COMPLETED',
      severity: 'INFO',
      userId: req.user?.id || 'security-gate',
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { requestId: req.params.id, endMeterReading: endMeter, totalDistanceKm, dieselLiters: parsedDieselLiters, loggedBy: actorName }
    }).catch(() => {});

    if (global.broadcastVehicleMeterUpdate) global.broadcastVehicleMeterUpdate('TRIP_COMPLETED').catch(() => {});
    res.json({ success: true, status: 'COMPLETED', totalDistanceKm, dieselLiters: parsedDieselLiters, mileageKmPerLiter });
  };

  const endTripUpload = photoUpload.fields([{ name: 'endMeterPhoto', maxCount: 1 }, { name: 'dieselPhoto', maxCount: 1 }]);
  router.patch('/requests/:id/end-trip', endTripUpload, handleEndTrip);
  router.post('/requests/:id/end-trip', endTripUpload, handleEndTrip);
  router.put('/requests/:id/end-trip', endTripUpload, handleEndTrip);

  // Log or update diesel consumption for a trip (IN_PROGRESS or COMPLETED, no login required)
  const handleDiesel = async (req, res) => {
    const { dieselLiters, dieselAmount, dieselSlipNo } = req.body || {};
    const liters = Number(dieselLiters);
    if (dieselLiters === undefined || dieselLiters === '' || Number.isNaN(liters) || liters < 0) {
      return res.status(400).json({ error: 'Valid dieselLiters (>= 0) is required.' });
    }
    const amount = dieselAmount !== undefined && dieselAmount !== '' ? Number(dieselAmount) : null;
    if (amount !== null && (Number.isNaN(amount) || amount < 0)) {
      return res.status(400).json({ error: 'dieselAmount must be a non-negative number.' });
    }

    const mongoDb = await getMongo();
    if (!mongoDb) return res.status(503).json({ error: 'Database unavailable' });

    const existing = await mongoDb.collection('vehicle_requests').findOne(idQuery(req.params.id));
    if (!existing) return res.status(404).json({ error: 'Request not found' });

    const totalDistanceKm = Number(existing.dispatch?.totalDistanceKm || 0);
    const mileageKmPerLiter = liters > 0 && totalDistanceKm > 0
      ? Number((totalDistanceKm / liters).toFixed(2))
      : null;

    const updateFields = {
      'dispatch.dieselLiters': liters,
      'dispatch.mileageKmPerLiter': mileageKmPerLiter,
      updatedAt: new Date()
    };
    if (amount !== null) updateFields['dispatch.dieselAmount'] = amount;
    if (dieselSlipNo !== undefined) updateFields['dispatch.dieselSlipNo'] = String(dieselSlipNo || '').trim() || null;
    if (req.file) updateFields['dispatch.dieselPhoto'] = `/api/vehicles/photos/${req.file.filename}`;

    await mongoDb.collection('vehicle_requests').updateOne(idQuery(req.params.id), { $set: updateFields });

    if (global.broadcastVehicleMeterUpdate) global.broadcastVehicleMeterUpdate('DIESEL_UPDATED').catch(() => {});
    res.json({
      success: true,
      dieselLiters: liters,
      dieselAmount: amount,
      dieselSlipNo: updateFields['dispatch.dieselSlipNo'] ?? existing.dispatch?.dieselSlipNo ?? null,
      dieselPhoto: updateFields['dispatch.dieselPhoto'] ?? existing.dispatch?.dieselPhoto ?? null,
      mileageKmPerLiter
    });
  };

  router.patch('/requests/:id/diesel', photoUpload.single('dieselPhoto'), handleDiesel);
  router.post('/requests/:id/diesel', photoUpload.single('dieselPhoto'), handleDiesel);
  router.put('/requests/:id/diesel', photoUpload.single('dieselPhoto'), handleDiesel);

  // Public / Cross-Origin Fleet Registry (Vehicle Policy & PUC + Driver License & Policy)
  router.get('/public-fleet', async (req, res) => {
    const mongoDb = await getMongo();
    const vehicles = mongoDb
      ? await mongoDb.collection('vehicle_masters').find({}).sort({ vehicleNo: 1 }).toArray()
      : await readJsonFile(MASTERS_FILE, []);
    const drivers = mongoDb
      ? await mongoDb.collection('driver_masters').find({}).sort({ driverName: 1 }).toArray()
      : await readJsonFile(DRIVERS_FILE, []);
    const todayStr = new Date().toISOString().slice(0, 10);
    const isExpired = (d) => Boolean(d && String(d).slice(0, 10) < todayStr);

    res.json({
      vehicles: vehicles.map((v) => ({
        ...v,
        _id: toIdStr(v._id),
        policyExpired: isExpired(v.policyExpiryDate),
        pucExpired: isExpired(v.pucExpiryDate)
      })),
      drivers: drivers.map((d) => ({
        ...d,
        _id: toIdStr(d._id),
        licenseExpired: isExpired(d.licenseExpiryDate),
        policyExpired: isExpired(d.policyExpiryDate)
      }))
    });
  });

  async function getSmtpTransporter() {
    let host = process.env.SMTP_HOST || 'smtp.gmail.com';
    let port = parseInt(process.env.SMTP_PORT || '587', 10);
    let secure = process.env.SMTP_SECURE === 'true' || port === 465;
    let user = process.env.SMTP_USER || '';
    let pass = process.env.SMTP_PASSWORD || process.env.SMTP_PASS || '';
    let from = process.env.SMTP_FROM || process.env.EMAIL_FROM || '"RBPSSK Vehicle Portal" <noreply@rbpssk.in>';
    try {
      const mongoDb = await getMongo();
      const cfg = mongoDb ? await mongoDb.collection('factory_settings').findOne({ id: 'factory_config' }) : null;
      if (cfg?.smtp) {
        if (cfg.smtp.host) host = cfg.smtp.host;
        if (cfg.smtp.port) port = parseInt(cfg.smtp.port, 10);
        if (cfg.smtp.secure !== undefined) secure = cfg.smtp.secure;
        if (cfg.smtp.user) user = cfg.smtp.user;
        if (cfg.smtp.password) pass = cfg.smtp.password;
        if (cfg.smtp.from) from = cfg.smtp.from;
      }
    } catch {}
    if (!user || !pass) return null;
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      auth: { user, pass }
    });
    return { transporter, from };
  }

  async function sendVehicleEmail({ to, subject, html }) {
    try {
      const recipients = (Array.isArray(to) ? to : [to])
        .map((e) => String(e || '').trim())
        .filter((e) => e.includes('@'));
      if (!recipients.length) return;
      const smtp = await getSmtpTransporter();
      if (!smtp) return;
      await smtp.transporter.sendMail({
        from: smtp.from,
        to: recipients.join(', '),
        subject,
        html
      });
    } catch (err) {
      console.warn('[VEHICLE_SMTP_WARN]', err.message);
    }
  }

  async function getRoleEmails(roleKey) {
    const emails = new Set();
    try {
      const mongoDb = await getMongo();
      if (mongoDb) {
        const users = await mongoDb.collection('portal_users')
          .find({ isActive: { $ne: false }, vehicleRoles: roleKey, email: { $type: 'string' } })
          .project({ email: 1 })
          .toArray();
        users.forEach((u) => { if (u.email && u.email.includes('@')) emails.add(u.email.trim()); });
      }
    } catch {}
    if (roleKey === 'gma' && process.env.GMA_EMAIL) emails.add(process.env.GMA_EMAIL.trim());
    if (roleKey === 'vi' && process.env.VI_EMAIL) emails.add(process.env.VI_EMAIL.trim());
    return Array.from(emails);
  }

  router.use(requireAuth);

  // ==========================================
  // MODULE 1: USER BOOKING
  // ==========================================
  router.post('/requests', requireVehicleRole('user'), async (req, res) => {
    await migrateLegacyVehiclesIfNeeded();
    const {
      name,
      position,
      work,
      passengerCount,
      pickupLocation = '',
      locations,
      requiredDate,
      endDate = '',
      requiredTime,
      requiredStartTime,
      requiredEndTime,
      useAccountEmail = true,
      notifyEmail = ''
    } = req.body || {};
    const cleanLocations = Array.isArray(locations)
      ? locations.map((l) => String(l || '').trim()).filter(Boolean)
      : [String(locations || '').trim()].filter(Boolean);

    if (!cleanLocations.length || !requiredDate) {
      return res.status(400).json({ error: 'At least one location and required date are mandatory.' });
    }

    const startTimeVal = String(requiredStartTime || requiredTime || '09:00').trim();
    const endTimeVal = String(requiredEndTime || '').trim();
    const endDateVal = String(endDate || requiredDate).trim();
    const resolvedNotifyEmail = useAccountEmail !== false && req.user.email
      ? String(req.user.email).trim()
      : String(notifyEmail || req.user.email || '').trim();

    const mongoDb = await getMongo();
    const year = new Date().getFullYear();
    let seq = Math.floor(1000 + Math.random() * 9000);
    if (mongoDb) {
      seq = (await mongoDb.collection('vehicle_requests').countDocuments()) + 1;
    }
    const requestCode = `VEH-${year}-${String(seq).padStart(4, '0')}`;

    const doc = {
      requestCode,
      status: 'PENDING_GMA',
      requester: {
        userId: req.user.id,
        name: String(name || req.user.displayName || req.user.username).trim(),
        position: String(position || req.user.department || 'Staff').trim(),
        work: String(work || '').trim(),
        passengerCount: Math.max(1, Number(passengerCount) || 1),
        useAccountEmail: Boolean(useAccountEmail !== false),
        notifyEmail: resolvedNotifyEmail || null
      },
      pickupLocation: String(pickupLocation || '').trim() || null,
      locations: cleanLocations,
      requiredDate: String(requiredDate).trim(),
      endDate: endDateVal,
      requiredTime: startTimeVal,
      requiredStartTime: startTimeVal,
      requiredEndTime: endTimeVal,
      gmaReview: {
        forwardedToViAt: null,
        forwardedBy: null,
        finalDecision: null,
        decidedBy: null,
        decidedAt: null,
        remarks: ''
      },
      viResponse: {
        availability: null,
        respondedBy: null,
        respondedAt: null,
        remarks: ''
      },
      dispatch: {
        vehicleId: null,
        vehicleNo: '',
        vehicleModel: '',
        sittingCapacity: null,
        driverId: null,
        driverName: '',
        driverPhone: '',
        outTime: null,
        inTime: null,
        startMeterReading: null,
        startMeterPhoto: null,
        endMeterReading: null,
        endMeterPhoto: null,
        totalDistanceKm: null,
        dieselLiters: null,
        dieselAmount: null,
        dieselSlipNo: null,
        dieselPhoto: null,
        mileageKmPerLiter: null
      },
      createdAt: new Date(),
      updatedAt: new Date()
    };

    if (mongoDb) {
      const ins = await mongoDb.collection('vehicle_requests').insertOne(doc);
      doc._id = ins.insertedId;
    } else {
      doc._id = `vr-${crypto.randomBytes(6).toString('hex')}`;
      const list = await readJsonFile(REQUESTS_FILE, []);
      list.unshift(doc);
      await writeJsonFileAtomic(REQUESTS_FILE, list);
    }

    // Notify GMA via SMTP
    getRoleEmails('gma').then((emails) => sendVehicleEmail({
      to: emails,
      subject: `[RBPSSK Vehicle] New Request ${doc.requestCode} from ${doc.requester.name}`,
      html: `<h3>New Vehicle Booking Request: ${doc.requestCode}</h3>
        <p><b>Requester:</b> ${doc.requester.name} (${doc.requester.position})</p>
        <p><b>Work / Reason:</b> ${doc.requester.work || '-'} · <b>Passengers:</b> ${doc.requester.passengerCount}</p>
        <p><b>Pickup:</b> ${doc.pickupLocation || '-'} → <b>Locations:</b> ${doc.locations.join(' → ')}</p>
        <p><b>Start:</b> ${doc.requiredDate} ${doc.requiredStartTime} · <b>End:</b> ${doc.endDate} ${doc.requiredEndTime || '-'}</p>`
    })).catch(() => {});

    res.status(201).json({ success: true, request: { ...doc, _id: toIdStr(doc._id) } });
  });

  router.get('/requests/my', requireVehicleRole('user'), async (req, res) => {
    await migrateLegacyVehiclesIfNeeded();
    const mongoDb = await getMongo();
    let list = [];
    if (mongoDb) {
      list = await mongoDb.collection('vehicle_requests')
        .find({ 'requester.userId': req.user.id })
        .sort({ createdAt: -1 })
        .toArray();
    } else {
      const all = await readJsonFile(REQUESTS_FILE, []);
      list = all.filter((r) => r.requester?.userId === req.user.id);
    }
    res.json({ requests: list.map((r) => ({ ...r, _id: toIdStr(r._id) })) });
  });

  // ==========================================
  // MODULE 2: GMA (APPROVAL AUTHORITY)
  // ==========================================
  router.get('/requests', requireVehicleRole('gma'), async (req, res) => {
    await migrateLegacyVehiclesIfNeeded();
    const { status, date } = req.query;
    const mongoDb = await getMongo();
    let list = [];
    if (mongoDb) {
      const query = {};
      if (status && status !== 'all') query.status = status;
      if (date) query.requiredDate = date;
      list = await mongoDb.collection('vehicle_requests').find(query).sort({ createdAt: -1 }).toArray();
    } else {
      list = await readJsonFile(REQUESTS_FILE, []);
    }
    res.json({ requests: list.map((r) => ({ ...r, _id: toIdStr(r._id) })) });
  });

  router.patch('/requests/:id/ask-vi', requireVehicleRole('gma'), async (req, res) => {
    const mongoDb = await getMongo();
    const now = new Date();
    let reqDoc = null;
    if (mongoDb) {
      const existing = await mongoDb.collection('vehicle_requests').findOne(idQuery(req.params.id));
      if (!existing) return res.status(404).json({ error: 'Request not found' });
      if (existing.status !== 'PENDING_GMA') {
        return res.status(400).json({ error: `Cannot forward from status ${existing.status}` });
      }
      await mongoDb.collection('vehicle_requests').updateOne(idQuery(req.params.id), {
        $set: {
          status: 'SENT_TO_VI',
          'gmaReview.forwardedToViAt': now,
          'gmaReview.forwardedBy': req.user.displayName || req.user.username,
          updatedAt: now
        }
      });
      reqDoc = existing;
    } else {
      const list = await readJsonFile(REQUESTS_FILE, []);
      const item = list.find((r) => String(r._id) === String(req.params.id));
      if (!item) return res.status(404).json({ error: 'Request not found' });
      item.status = 'SENT_TO_VI';
      item.gmaReview.forwardedToViAt = now.toISOString();
      item.gmaReview.forwardedBy = req.user.displayName || req.user.username;
      await writeJsonFileAtomic(REQUESTS_FILE, list);
      reqDoc = item;
    }

    if (reqDoc) {
      getRoleEmails('vi').then((emails) => sendVehicleEmail({
        to: emails,
        subject: `[RBPSSK Vehicle] GMA Requirement: ${reqDoc.requestCode}`,
        html: `<h3>Vehicle Availability Requirement from GMA: ${reqDoc.requestCode}</h3>
          <p><b>Requester:</b> ${reqDoc.requester?.name} (${reqDoc.requester?.position})</p>
          <p><b>Work / Reason:</b> ${reqDoc.requester?.work || '-'} · <b>Passengers:</b> ${reqDoc.requester?.passengerCount || 1}</p>
          <p><b>Pickup:</b> ${reqDoc.pickupLocation || '-'} → <b>Locations:</b> ${(reqDoc.locations || []).join(' → ')}</p>
          <p><b>Start:</b> ${reqDoc.requiredDate} ${reqDoc.requiredStartTime || reqDoc.requiredTime || ''} · <b>End:</b> ${reqDoc.endDate || reqDoc.requiredDate} ${reqDoc.requiredEndTime || '-'}</p>`
      })).catch(() => {});
    }

    res.json({ success: true, status: 'SENT_TO_VI' });
  });

  router.patch('/requests/:id/gma-decision', requireVehicleRole('gma'), async (req, res) => {
    const decision = req.body?.decision === 'APPROVED' ? 'APPROVED' : req.body?.decision === 'REJECTED' ? 'REJECTED' : null;
    if (!decision) return res.status(400).json({ error: 'Decision must be APPROVED or REJECTED.' });
    const remarks = String(req.body?.remarks || '').trim();
    const now = new Date();
    let reqDoc = null;

    const mongoDb = await getMongo();
    if (mongoDb) {
      const existing = await mongoDb.collection('vehicle_requests').findOne(idQuery(req.params.id));
      if (!existing) return res.status(404).json({ error: 'Request not found' });
      if (!['PENDING_GMA', 'SENT_TO_VI', 'VI_YES', 'VI_NO'].includes(existing.status)) {
        return res.status(400).json({ error: `Cannot decide on status ${existing.status}` });
      }
      await mongoDb.collection('vehicle_requests').updateOne(idQuery(req.params.id), {
        $set: {
          status: decision,
          'gmaReview.finalDecision': decision,
          'gmaReview.decidedBy': req.user.displayName || req.user.username,
          'gmaReview.decidedAt': now,
          'gmaReview.remarks': remarks,
          updatedAt: now
        }
      });
      reqDoc = existing;
    } else {
      const list = await readJsonFile(REQUESTS_FILE, []);
      const item = list.find((r) => String(r._id) === String(req.params.id));
      if (!item) return res.status(404).json({ error: 'Request not found' });
      item.status = decision;
      item.gmaReview.finalDecision = decision;
      item.gmaReview.decidedBy = req.user.displayName || req.user.username;
      item.gmaReview.decidedAt = now.toISOString();
      item.gmaReview.remarks = remarks;
      await writeJsonFileAtomic(REQUESTS_FILE, list);
      reqDoc = item;
    }

    if (decision === 'APPROVED' && reqDoc) {
      let targetEmail = reqDoc.requester?.notifyEmail || '';
      if (!targetEmail && mongoDb && reqDoc.requester?.userId) {
        const u = await mongoDb.collection('portal_users').findOne({ id: reqDoc.requester.userId }).catch(() => null);
        if (u?.email) targetEmail = u.email;
      }
      if (targetEmail) {
        sendVehicleEmail({
          to: targetEmail,
          subject: `[RBPSSK Vehicle] Approved (${reqDoc.requestCode}) - Travel & Vehicle Details`,
          html: `<h3>Your Vehicle Request (${reqDoc.requestCode}) is Approved</h3>
            <p><b>Pickup:</b> ${reqDoc.pickupLocation || '-'} → <b>Destinations:</b> ${(reqDoc.locations || []).join(' → ')}</p>
            <p><b>Travel Window:</b> ${reqDoc.requiredDate} ${reqDoc.requiredStartTime || reqDoc.requiredTime || ''} to ${reqDoc.endDate || reqDoc.requiredDate} ${reqDoc.requiredEndTime || '-'}</p>
            <p><b>Allotted Vehicle:</b> ${reqDoc.dispatch?.vehicleNo || 'Will be assigned at gate'} ${reqDoc.dispatch?.vehicleModel ? `(${reqDoc.dispatch.vehicleModel})` : ''}</p>
            <p><b>Driver:</b> ${reqDoc.dispatch?.driverName || '-'} ${reqDoc.dispatch?.driverPhone ? `(${reqDoc.dispatch.driverPhone})` : ''}</p>
            ${remarks ? `<p><b>GMA Remarks:</b> ${remarks}</p>` : ''}`
        }).catch(() => {});
      }
      if (global.broadcastVehicleMeterUpdate) global.broadcastVehicleMeterUpdate('TRIP_APPROVED').catch(() => {});
    }

    await logSecurityEvent({
      eventType: `VEHICLE_GMA_${decision}`,
      severity: 'INFO',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { requestId: req.params.id, remarks }
    }).catch(() => {});

    res.json({ success: true, status: decision });
  });

  // ==========================================
  // MODULE 3: VI (VEHICLE IN-CHARGE)
  // ==========================================
  router.get('/requests/vi-queue', requireVehicleRole('vi'), async (req, res) => {
    await migrateLegacyVehiclesIfNeeded();
    const mongoDb = await getMongo();
    const statuses = ['SENT_TO_VI', 'VI_YES', 'VI_NO', 'APPROVED', 'IN_PROGRESS', 'COMPLETED'];
    let list = [];
    if (mongoDb) {
      list = await mongoDb.collection('vehicle_requests')
        .find({ status: { $in: statuses } })
        .sort({ createdAt: -1 })
        .toArray();
    } else {
      const all = await readJsonFile(REQUESTS_FILE, []);
      list = all.filter((r) => statuses.includes(r.status));
    }
    res.json({ requests: list.map((r) => ({ ...r, _id: toIdStr(r._id) })) });
  });

  router.patch('/requests/:id/vi-reply', requireVehicleRole('vi'), async (req, res) => {
    const availability = req.body?.availability === 'YES' ? 'YES' : req.body?.availability === 'NO' ? 'NO' : null;
    if (!availability) return res.status(400).json({ error: 'Availability must be YES or NO.' });
    const remarks = String(req.body?.remarks || '').trim();
    const { vehicleId, driverId } = req.body || {};
    const nextStatus = availability === 'YES' ? 'VI_YES' : 'VI_NO';
    const now = new Date();

    const mongoDb = await getMongo();
    if (mongoDb) {
      const existing = await mongoDb.collection('vehicle_requests').findOne(idQuery(req.params.id));
      if (!existing) return res.status(404).json({ error: 'Request not found' });
      if (existing.status !== 'SENT_TO_VI') {
        return res.status(400).json({ error: `Cannot reply on status ${existing.status}` });
      }
      const updateSet = {
        status: nextStatus,
        'viResponse.availability': availability,
        'viResponse.respondedBy': req.user.displayName || req.user.username,
        'viResponse.respondedAt': now,
        'viResponse.remarks': remarks,
        updatedAt: now
      };
      if (availability === 'YES' && vehicleId) {
        const vm = await mongoDb.collection('vehicle_masters').findOne(idQuery(vehicleId));
        if (vm) {
          updateSet['dispatch.vehicleId'] = toIdStr(vm._id);
          updateSet['dispatch.vehicleNo'] = vm.vehicleNo;
          updateSet['dispatch.vehicleModel'] = vm.typeModel;
          updateSet['dispatch.sittingCapacity'] = vm.sittingCapacity;
        }
      }
      if (availability === 'YES' && driverId) {
        const dm = await mongoDb.collection('driver_masters').findOne(idQuery(driverId));
        if (dm) {
          updateSet['dispatch.driverId'] = toIdStr(dm._id);
          updateSet['dispatch.driverName'] = dm.driverName;
          updateSet['dispatch.driverPhone'] = dm.phoneNumber;
        }
      }
      await mongoDb.collection('vehicle_requests').updateOne(idQuery(req.params.id), { $set: updateSet });

      getRoleEmails('gma').then((emails) => sendVehicleEmail({
        to: emails,
        subject: `[RBPSSK Vehicle] VI Replied ${availability} for ${existing.requestCode}`,
        html: `<h3>VI Response for ${existing.requestCode}: ${availability}</h3>
          <p><b>Requester:</b> ${existing.requester?.name} (${existing.requester?.position})</p>
          <p><b>Allotted Vehicle:</b> ${updateSet['dispatch.vehicleNo'] || '-'} ${updateSet['dispatch.vehicleModel'] ? `(${updateSet['dispatch.vehicleModel']})` : ''}</p>
          <p><b>Driver:</b> ${updateSet['dispatch.driverName'] || '-'}</p>
          ${remarks ? `<p><b>VI Remarks:</b> ${remarks}</p>` : ''}`
      })).catch(() => {});
    } else {
      const list = await readJsonFile(REQUESTS_FILE, []);
      const item = list.find((r) => String(r._id) === String(req.params.id));
      if (!item) return res.status(404).json({ error: 'Request not found' });
      item.status = nextStatus;
      item.viResponse = { availability, respondedBy: req.user.displayName || req.user.username, respondedAt: now.toISOString(), remarks };
      await writeJsonFileAtomic(REQUESTS_FILE, list);
    }
    res.json({ success: true, status: nextStatus });
  });

  // ==========================================
  // VEHICLE MASTER CRUD (VI)
  // ==========================================
  router.get('/masters', requireVehicleRole('vi'), async (req, res) => {
    const mongoDb = await getMongo();
    const list = mongoDb
      ? await mongoDb.collection('vehicle_masters').find({}).sort({ createdAt: -1 }).toArray()
      : await readJsonFile(MASTERS_FILE, []);
    res.json({ vehicles: list.map((v) => ({ ...v, _id: toIdStr(v._id) })) });
  });

  router.post('/masters', requireVehicleRole('vi'), async (req, res) => {
    const {
      vehicleNo,
      typeModel,
      sittingCapacity,
      status = 'AVAILABLE',
      policyNumber = '',
      policyProvider = '',
      policyExpiryDate = '',
      pucNumber = '',
      pucExpiryDate = ''
    } = req.body || {};
    const cleanNo = String(vehicleNo || '').trim().toUpperCase();
    if (!cleanNo || !typeModel) return res.status(400).json({ error: 'Vehicle No and Type/Model are required.' });

    const doc = {
      vehicleNo: cleanNo,
      typeModel: String(typeModel).trim(),
      sittingCapacity: Math.max(1, Number(sittingCapacity) || 4),
      status: ['AVAILABLE', 'ON_TRIP', 'UNDER_MAINTENANCE', 'INACTIVE'].includes(status) ? status : 'AVAILABLE',
      policyNumber: String(policyNumber || '').trim() || null,
      policyProvider: String(policyProvider || '').trim() || null,
      policyExpiryDate: String(policyExpiryDate || '').trim() || null,
      pucNumber: String(pucNumber || '').trim() || null,
      pucExpiryDate: String(pucExpiryDate || '').trim() || null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const mongoDb = await getMongo();
    if (mongoDb) {
      const ins = await mongoDb.collection('vehicle_masters').insertOne(doc);
      doc._id = ins.insertedId;
    } else {
      doc._id = `vm-${crypto.randomBytes(6).toString('hex')}`;
      const list = await readJsonFile(MASTERS_FILE, []);
      list.unshift(doc);
      await writeJsonFileAtomic(MASTERS_FILE, list);
    }
    res.status(201).json({ success: true, vehicle: { ...doc, _id: toIdStr(doc._id) } });
  });

  router.put('/masters/:id', requireVehicleRole('vi'), async (req, res) => {
    const {
      vehicleNo,
      typeModel,
      sittingCapacity,
      status,
      policyNumber,
      policyProvider,
      policyExpiryDate,
      pucNumber,
      pucExpiryDate
    } = req.body || {};
    const updates = { updatedAt: new Date() };
    if (vehicleNo) updates.vehicleNo = String(vehicleNo).trim().toUpperCase();
    if (typeModel) updates.typeModel = String(typeModel).trim();
    if (sittingCapacity) updates.sittingCapacity = Math.max(1, Number(sittingCapacity));
    if (status) updates.status = status;
    if (policyNumber !== undefined) updates.policyNumber = String(policyNumber || '').trim() || null;
    if (policyProvider !== undefined) updates.policyProvider = String(policyProvider || '').trim() || null;
    if (policyExpiryDate !== undefined) updates.policyExpiryDate = String(policyExpiryDate || '').trim() || null;
    if (pucNumber !== undefined) updates.pucNumber = String(pucNumber || '').trim() || null;
    if (pucExpiryDate !== undefined) updates.pucExpiryDate = String(pucExpiryDate || '').trim() || null;

    const mongoDb = await getMongo();
    if (mongoDb) {
      await mongoDb.collection('vehicle_masters').updateOne(idQuery(req.params.id), { $set: updates });
    }
    res.json({ success: true });
  });

  router.delete('/masters/:id', requireVehicleRole('vi'), async (req, res) => {
    const mongoDb = await getMongo();
    if (mongoDb) {
      await mongoDb.collection('vehicle_masters').deleteOne(idQuery(req.params.id));
    }
    res.json({ success: true });
  });

  // ==========================================
  // DRIVER MASTER CRUD (VI)
  // ==========================================
  router.get('/drivers', requireVehicleRole('vi'), async (req, res) => {
    const mongoDb = await getMongo();
    const list = mongoDb
      ? await mongoDb.collection('driver_masters').find({}).sort({ createdAt: -1 }).toArray()
      : await readJsonFile(DRIVERS_FILE, []);
    res.json({ drivers: list.map((d) => ({ ...d, _id: toIdStr(d._id) })) });
  });

  router.post('/drivers', requireVehicleRole('vi'), async (req, res) => {
    const {
      driverName,
      phoneNumber,
      licenseNo = '',
      licenseExpiryDate = '',
      badgeOrPolicyNo = '',
      policyExpiryDate = '',
      status = 'AVAILABLE'
    } = req.body || {};
    if (!driverName || !phoneNumber) return res.status(400).json({ error: 'Driver Name and Phone Number are required.' });

    const doc = {
      driverName: String(driverName).trim(),
      phoneNumber: String(phoneNumber).trim(),
      licenseNo: String(licenseNo).trim(),
      licenseExpiryDate: String(licenseExpiryDate || '').trim() || null,
      badgeOrPolicyNo: String(badgeOrPolicyNo || '').trim() || null,
      policyExpiryDate: String(policyExpiryDate || '').trim() || null,
      status: ['AVAILABLE', 'ON_TRIP', 'ON_LEAVE'].includes(status) ? status : 'AVAILABLE',
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const mongoDb = await getMongo();
    if (mongoDb) {
      const ins = await mongoDb.collection('driver_masters').insertOne(doc);
      doc._id = ins.insertedId;
    } else {
      doc._id = `dm-${crypto.randomBytes(6).toString('hex')}`;
      const list = await readJsonFile(DRIVERS_FILE, []);
      list.unshift(doc);
      await writeJsonFileAtomic(DRIVERS_FILE, list);
    }
    res.status(201).json({ success: true, driver: { ...doc, _id: toIdStr(doc._id) } });
  });

  router.put('/drivers/:id', requireVehicleRole('vi'), async (req, res) => {
    const { driverName, phoneNumber, licenseNo, licenseExpiryDate, badgeOrPolicyNo, policyExpiryDate, status } = req.body || {};
    const updates = { updatedAt: new Date() };
    if (driverName) updates.driverName = String(driverName).trim();
    if (phoneNumber) updates.phoneNumber = String(phoneNumber).trim();
    if (licenseNo !== undefined) updates.licenseNo = String(licenseNo).trim();
    if (licenseExpiryDate !== undefined) updates.licenseExpiryDate = String(licenseExpiryDate || '').trim() || null;
    if (badgeOrPolicyNo !== undefined) updates.badgeOrPolicyNo = String(badgeOrPolicyNo || '').trim() || null;
    if (policyExpiryDate !== undefined) updates.policyExpiryDate = String(policyExpiryDate || '').trim() || null;
    if (status) updates.status = status;

    const mongoDb = await getMongo();
    if (mongoDb) {
      await mongoDb.collection('driver_masters').updateOne(idQuery(req.params.id), { $set: updates });
    }
    res.json({ success: true });
  });

  router.delete('/drivers/:id', requireVehicleRole('vi'), async (req, res) => {
    const mongoDb = await getMongo();
    if (mongoDb) {
      await mongoDb.collection('driver_masters').deleteOne(idQuery(req.params.id));
    }
    res.json({ success: true });
  });

  // ==========================================
  // VEHICLE-WISE MAINTENANCE (VI)
  // ==========================================
  router.get('/maintenance', requireVehicleRole('vi'), async (req, res) => {
    const { vehicleId } = req.query;
    const mongoDb = await getMongo();
    let list = [];
    if (mongoDb) {
      const query = vehicleId && vehicleId !== 'all' ? { vehicleId: String(vehicleId) } : {};
      list = await mongoDb.collection('vehicle_maintenance').find(query).sort({ serviceDate: -1, createdAt: -1 }).toArray();
    } else {
      list = await readJsonFile(MAINT_FILE, []);
    }
    res.json({ records: list.map((m) => ({ ...m, _id: toIdStr(m._id) })) });
  });

  router.post('/maintenance', requireVehicleRole('vi'), photoUpload.single('billPhoto'), async (req, res) => {
    const { vehicleId, serviceDate, maintenanceType, description = '', cost = 0, odometerReading = 0, nextServiceDate = '', nextServiceKm = '' } = req.body || {};
    if (!vehicleId || !serviceDate || !maintenanceType) {
      return res.status(400).json({ error: 'Vehicle, Service Date, and Maintenance Type are required.' });
    }

    const mongoDb = await getMongo();
    let vehicleNo = '';
    if (mongoDb) {
      const vm = await mongoDb.collection('vehicle_masters').findOne(idQuery(vehicleId));
      vehicleNo = vm?.vehicleNo || '';
    }

    const doc = {
      vehicleId: String(vehicleId),
      vehicleNo,
      serviceDate: String(serviceDate),
      maintenanceType: String(maintenanceType).trim(),
      description: String(description).trim(),
      cost: Number(cost) || 0,
      odometerReading: Number(odometerReading) || 0,
      nextServiceDate: String(nextServiceDate || '').trim(),
      nextServiceKm: nextServiceKm ? Number(nextServiceKm) : null,
      billPhoto: req.file ? `/api/vehicles/photos/${req.file.filename}` : null,
      loggedBy: req.user.displayName || req.user.username,
      createdAt: new Date()
    };

    if (mongoDb) {
      const ins = await mongoDb.collection('vehicle_maintenance').insertOne(doc);
      doc._id = ins.insertedId;
    } else {
      doc._id = `mnt-${crypto.randomBytes(6).toString('hex')}`;
      const list = await readJsonFile(MAINT_FILE, []);
      list.unshift(doc);
      await writeJsonFileAtomic(MAINT_FILE, list);
    }

    await logSecurityEvent({
      eventType: 'VEHICLE_MAINTENANCE_LOGGED',
      severity: 'INFO',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { vehicleNo, maintenanceType, cost: doc.cost }
    }).catch(() => {});

    res.status(201).json({ success: true, record: { ...doc, _id: toIdStr(doc._id) } });
  });

  router.delete('/maintenance/:id', requireVehicleRole('vi'), async (req, res) => {
    const mongoDb = await getMongo();
    if (mongoDb) {
      await mongoDb.collection('vehicle_maintenance').deleteOne(idQuery(req.params.id));
    }
    res.json({ success: true });
  });

  // ==========================================
  // PDF REPORT EXPORT (GMA & VI)
  // ==========================================
  router.get('/reports/pdf', async (req, res) => {
    const roles = getUserVehicleRoles(req.user);
    if (!roles.includes('gma') && !roles.includes('vi')) {
      return res.status(403).json({ error: 'Vehicle GMA or VI access required for reports.' });
    }

    const { status, startDate, endDate } = req.query;
    const mongoDb = await getMongo();
    let list = mongoDb
      ? await mongoDb.collection('vehicle_requests').find({}).sort({ createdAt: -1 }).toArray()
      : await readJsonFile(REQUESTS_FILE, []);

    if (status && status !== 'all') {
      list = list.filter((r) => r.status === status);
    }
    if (startDate) {
      list = list.filter((r) => (r.requiredDate || '') >= startDate);
    }
    if (endDate) {
      list = list.filter((r) => (r.requiredDate || '') <= endDate);
    }

    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 32, bufferPages: true });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="vehicle-dispatch-report.pdf"');
    doc.pipe(res);

    if (fs.existsSync(FONT_PATH)) doc.font(FONT_PATH);

    doc.fontSize(15).fillColor('#0f172a').text('RBPSSK Vehicle Management & Dispatch Report', 32, 28);
    doc.fontSize(9).fillColor('#475569').text(
      `Generated: ${new Date().toLocaleString('en-IN')} | Status: ${status || 'All'} | Range: ${startDate || 'All'} to ${endDate || 'All'} | Total Trips: ${list.length}`,
      32,
      48
    );

    const colX = [32, 54, 120, 235, 365, 475, 585, 672, 732];
    const headers = ['#', 'Code', 'Requester & Reason', 'Pickup → Destinations', 'Start → End', 'Vehicle / Driver', 'Meter (S→E)', 'Dist (km)', 'Diesel / Avg'];

    const drawHeader = (y) => {
      doc.rect(32, y, doc.page.width - 64, 20).fill('#f1f5f9');
      doc.fillColor('#0f172a').fontSize(8);
      headers.forEach((h, i) => doc.text(h, colX[i] + 2, y + 6, { width: (colX[i + 1] || doc.page.width - 32) - colX[i] - 4, ellipsis: true }));
      return y + 24;
    };

    let y = drawHeader(70);
    doc.fontSize(7.5);

    list.forEach((r, idx) => {
      if (y > doc.page.height - 55) {
        doc.addPage();
        if (fs.existsSync(FONT_PATH)) doc.font(FONT_PATH);
        y = drawHeader(32);
        doc.fontSize(7.5);
      }
      const timeRange = `${r.requiredDate || ''} ${r.requiredStartTime || r.requiredTime || ''} → ${r.endDate || r.requiredDate || ''} ${r.requiredEndTime || ''}`.trim();
      const routeStr = `${r.pickupLocation ? `${r.pickupLocation} → ` : ''}${(r.locations || []).join(' -> ')}`;
      const vehInfo = r.dispatch?.vehicleNo
        ? `${r.dispatch.vehicleNo}${r.dispatch.driverName ? ` / ${r.dispatch.driverName}` : ''}`
        : '-';
      const meterInfo = r.dispatch?.startMeterReading !== null && r.dispatch?.startMeterReading !== undefined
        ? `${r.dispatch.startMeterReading} → ${r.dispatch.endMeterReading ?? '-'}`
        : '-';
      const distInfo = r.dispatch?.totalDistanceKm !== null && r.dispatch?.totalDistanceKm !== undefined
        ? String(r.dispatch.totalDistanceKm)
        : '-';
      const dieselInfo = r.dispatch?.dieselLiters !== null && r.dispatch?.dieselLiters !== undefined
        ? `${r.dispatch.dieselLiters}L${r.dispatch.mileageKmPerLiter ? ` (${r.dispatch.mileageKmPerLiter})` : ''}`
        : '-';

      const vals = [
        String(idx + 1),
        r.requestCode || '-',
        `${r.requester?.name || '-'} (${r.requester?.position || ''})${r.requester?.work ? ` - ${r.requester.work}` : ''}`,
        routeStr,
        timeRange,
        vehInfo,
        meterInfo,
        distInfo,
        dieselInfo
      ];
      doc.fillColor('#1e293b');
      vals.forEach((v, i) => {
        doc.text(String(v), colX[i] + 2, y, {
          width: (colX[i + 1] || doc.page.width - 32) - colX[i] - 4,
          height: 22,
          ellipsis: true
        });
      });
      y += 24;
    });

    const pages = doc.bufferedPageRange();
    for (let i = 0; i < pages.count; i++) {
      doc.switchToPage(i);
      doc.fontSize(8).fillColor('#64748b').text(`Page ${i + 1} of ${pages.count}`, doc.page.width - 105, doc.page.height - 24);
    }

    await logSecurityEvent({
      eventType: 'VEHICLE_REPORT_EXPORTED',
      severity: 'INFO',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { count: list.length, status: status || 'all' }
    }).catch(() => {});

    doc.end();
  });

  return router;
};
