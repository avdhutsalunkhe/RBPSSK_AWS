const express = require('express');
const path = require('path');
const fs = require('fs');
const PDFDocument = require('pdfkit');
const { ObjectId } = require('mongodb');

/**
 * 3-Module Gatepass & Visitor Management System
 * - Module 1 (security): Issue Visitor Gate Passes with Photo + QR, Checkout & Helmet Return
 * - Module 2 (department): View Department Visitors, Mark VISITED / NOT_VISITED
 * - Module 3 (reports): Department-wise Visitor Analytics & PDF Report Export
 */
module.exports = function createGatepassRoutes(deps) {
  const router = express.Router();
  const {
    DATA_DIR,
    USERS_FILE,
    crypto,
    qrcode,
    requireAuth,
    logSecurityEvent,
    readJsonFile,
    writeJsonFileAtomic,
    db
  } = deps;

  const FALLBACK_FILE = path.join(DATA_DIR, 'gate_passes.json');
  const FONT_PATH = path.join(__dirname, '..', 'assets', 'fonts', 'NotoSansDevanagari.ttf');

  let indexesEnsured = false;
  async function getMongo() {
    if (!db || !db.getDb) return null;
    try {
      const mongoDb = await db.getDb();
      if (mongoDb && !indexesEnsured) {
        indexesEnsured = true;
        await Promise.all([
          mongoDb.collection('gate_passes').createIndex({ passToken: 1 }, { unique: true }).catch(() => {}),
          mongoDb.collection('gate_passes').createIndex({ status: 1, inTime: -1 }).catch(() => {}),
          mongoDb.collection('gate_passes').createIndex({ targetDepartment: 1 }).catch(() => {})
        ]);
      }
      return mongoDb;
    } catch {
      return null;
    }
  }

  function getUserGatepassRoles(user) {
    if (!user) return [];
    if (user.role === 'superadmin' || user.username === '2668') return ['security', 'department', 'reports'];
    if (Array.isArray(user.gatepassRoles)) return user.gatepassRoles;
    if (user.role === 'admin') return ['security', 'department', 'reports'];
    return [];
  }

  function requireGatepassRole(roleKey) {
    return (req, res, next) => {
      const roles = getUserGatepassRoles(req.user);
      if (!roles.includes(roleKey)) {
        return res.status(403).json({ error: `Gatepass ${roleKey.toUpperCase()} access required.` });
      }
      next();
    };
  }

  function toIdStr(v) {
    return v ? String(v) : '';
  }

  function idQuery(id) {
    if (ObjectId.isValid(id)) return { $or: [{ _id: new ObjectId(id) }, { _id: id }] };
    return { _id: id };
  }

  async function getAllPasses() {
    const mongoDb = await getMongo();
    if (mongoDb) {
      return await mongoDb.collection('gate_passes').find({}).sort({ inTime: -1 }).toArray();
    }
    return await readJsonFile(FALLBACK_FILE, []);
  }

  router.use(requireAuth);

  // Meta: Departments, Staff/HODs from portal_users, recent ComingFrom
  router.get('/meta', async (req, res) => {
    const users = await readJsonFile(USERS_FILE, []);
    const mongoDb = await getMongo();
    const deptDocs = mongoDb
      ? await mongoDb.collection('gatepass_departments').find({ isActive: { $ne: false } }).sort({ name: 1 }).toArray()
      : [];
    const deptSet = new Set(
      deptDocs.length > 0
        ? deptDocs.map((d) => d.name).filter(Boolean)
        : ['Administration', 'Accounts', 'Cane', 'Engineering', 'HR', 'IT', 'Purchase', 'Security', 'Store']
    );
    const hods = [];
    for (const u of users) {
      if (u.isActive === false) continue;
      if (u.department) deptSet.add(u.department);
      hods.push({
        id: u.id,
        username: u.username,
        fullName: u.displayName || u.username,
        departmentName: u.department || 'General'
      });
    }
    const passes = await getAllPasses();
    const recentComingFrom = Array.from(new Set(passes.map((p) => p.comingFrom).filter(Boolean))).slice(0, 12);

    res.json({
      departments: Array.from(deptSet).sort().map((name) => ({ name })),
      hods,
      recentComingFrom
    });
  });

  // ==========================================
  // MODULE 1: SECURITY GATE DESK
  // ==========================================
  router.get('/', requireGatepassRole('security'), async (req, res) => {
    const { status, search } = req.query;
    let list = await getAllPasses();
    if (status && status !== 'all') list = list.filter((p) => p.status === status);
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      list = list.filter((p) =>
        String(p.visitorName || '').toLowerCase().includes(q) ||
        String(p.visitorPhone || '').includes(q) ||
        String(p.passToken || '').toLowerCase().includes(q)
      );
    }
    res.json({ passes: list.map((p) => ({ ...p, _id: toIdStr(p._id) })) });
  });

  router.post('/', requireGatepassRole('security'), async (req, res) => {
    const {
      visitorName,
      visitorPhone,
      visitorPhotoUrl = '',
      assignType = 'DEPARTMENT',
      targetDepartment = '',
      targetHodId = '',
      targetHodName = '',
      helmetIssued = false,
      helmetNumber = '',
      extraPersons = 0,
      hasVehicle = false,
      vehicleNumber = '',
      comingFrom = '',
      visitReason = ''
    } = req.body || {};

    if (!visitorName || !visitorPhone) {
      return res.status(400).json({ error: 'Visitor name and mobile number are required.' });
    }

    const cleanPhone = String(visitorPhone).replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      return res.status(400).json({ error: 'Valid 10-digit Indian mobile number is required.' });
    }

    const existingPasses = await getAllPasses();
    const nextNum = existingPasses.reduce((max, p) => Math.max(max, Number(p.passNumber || 0)), 0) + 1;
    const passToken = `GP-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const qrDataUrl = await qrcode.toDataURL(passToken, { width: 300, margin: 1 });
    const now = new Date();

    const doc = {
      passNumber: nextNum,
      passToken,
      qrDataUrl,
      visitorName: String(visitorName).trim(),
      visitorPhone: cleanPhone,
      visitorPhotoUrl: String(visitorPhotoUrl || ''),
      assignType: assignType === 'HOD' ? 'HOD' : 'DEPARTMENT',
      targetDepartment: String(targetDepartment || 'General').trim(),
      targetHodId: String(targetHodId || ''),
      targetHodName: String(targetHodName || ''),
      extraPersons: Math.max(0, Number(extraPersons) || 0),
      hasVehicle: Boolean(hasVehicle) || Boolean(String(vehicleNumber || '').trim()),
      vehicleNumber: String(vehicleNumber || '').trim().toUpperCase() || null,
      helmetIssued: Boolean(helmetIssued),
      helmetReturned: false,
      helmetNumber: helmetIssued ? String(helmetNumber || '').trim() || null : null,
      comingFrom: String(comingFrom || '').trim() || null,
      visitReason: String(visitReason || '').trim() || null,
      status: 'IN',
      departmentVisitStatus: 'PENDING',
      departmentVisitedAt: null,
      departmentMarkedBy: null,
      inTime: now,
      outTime: null,
      issuedBy: req.user.displayName || req.user.username,
      checkedOutBy: null
    };

    const mongoDb = await getMongo();
    if (mongoDb) {
      const ins = await mongoDb.collection('gate_passes').insertOne(doc);
      doc._id = ins.insertedId;
    } else {
      doc._id = `gp-${crypto.randomBytes(6).toString('hex')}`;
      const list = await readJsonFile(FALLBACK_FILE, []);
      list.unshift(doc);
      await writeJsonFileAtomic(FALLBACK_FILE, list);
    }

    await logSecurityEvent({
      eventType: 'GATEPASS_ISSUED',
      severity: 'INFO',
      userId: req.user.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { passToken, visitorName: doc.visitorName, targetDepartment: doc.targetDepartment }
    }).catch(() => {});

    res.status(201).json({ success: true, pass: { ...doc, _id: toIdStr(doc._id) } });
  });

  router.patch('/:id/checkout', requireGatepassRole('security'), async (req, res) => {
    const { helmetReturned = true } = req.body || {};
    const now = new Date();
    const mongoDb = await getMongo();

    if (mongoDb) {
      const query = ObjectId.isValid(req.params.id)
        ? { $or: [{ _id: new ObjectId(req.params.id) }, { passToken: req.params.id }] }
        : { passToken: req.params.id };
      const existing = await mongoDb.collection('gate_passes').findOne(query);
      if (!existing) return res.status(404).json({ error: 'Gate pass not found' });
      if (existing.status === 'OUT') return res.status(400).json({ error: 'Visitor already checked out.' });

      await mongoDb.collection('gate_passes').updateOne(query, {
        $set: {
          status: 'OUT',
          outTime: now,
          helmetReturned: existing.helmetIssued ? Boolean(helmetReturned) : false,
          checkedOutBy: req.user.displayName || req.user.username
        }
      });
    } else {
      const list = await readJsonFile(FALLBACK_FILE, []);
      const item = list.find((p) => String(p._id) === req.params.id || p.passToken === req.params.id);
      if (!item) return res.status(404).json({ error: 'Gate pass not found' });
      item.status = 'OUT';
      item.outTime = now.toISOString();
      item.helmetReturned = item.helmetIssued ? Boolean(helmetReturned) : false;
      item.checkedOutBy = req.user.displayName || req.user.username;
      await writeJsonFileAtomic(FALLBACK_FILE, list);
    }

    res.json({ success: true, status: 'OUT' });
  });

  // ==========================================
  // MODULE 2: DEPARTMENT VISITOR DESK
  // ==========================================
  router.get('/department', requireGatepassRole('department'), async (req, res) => {
    const isSuperAdmin = req.user.role === 'superadmin' || req.user.username === '2668';
    const userDept = String(req.user.department || '').trim().toLowerCase();
    let list = await getAllPasses();

    if (!isSuperAdmin && userDept) {
      list = list.filter((p) =>
        String(p.targetDepartment || '').trim().toLowerCase() === userDept ||
        String(p.targetHodId || '') === String(req.user.id)
      );
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const summary = {
      todayTotalCount: list.filter((p) => new Date(p.inTime).toISOString().slice(0, 10) === todayStr).length,
      totalCount: list.length,
      insideCount: list.filter((p) => p.status === 'IN').length,
      checkedOutCount: list.filter((p) => p.status === 'OUT').length,
      visitedCount: list.filter((p) => p.departmentVisitStatus === 'VISITED').length,
      notVisitedCount: list.filter((p) => p.departmentVisitStatus === 'NOT_VISITED').length,
      pendingCount: list.filter((p) => p.departmentVisitStatus === 'PENDING').length
    };

    res.json({ summary, passes: list.map((p) => ({ ...p, _id: toIdStr(p._id) })) });
  });

  router.patch('/department/:id/visit-status', requireGatepassRole('department'), async (req, res) => {
    const nextStatus = req.body?.status === 'VISITED' ? 'VISITED' : req.body?.status === 'NOT_VISITED' ? 'NOT_VISITED' : null;
    if (!nextStatus) return res.status(400).json({ error: 'Status must be VISITED or NOT_VISITED.' });
    const now = new Date();
    const mongoDb = await getMongo();

    if (mongoDb) {
      const existing = await mongoDb.collection('gate_passes').findOne(idQuery(req.params.id));
      if (!existing) return res.status(404).json({ error: 'Gate pass not found' });
      await mongoDb.collection('gate_passes').updateOne(idQuery(req.params.id), {
        $set: {
          departmentVisitStatus: nextStatus,
          departmentVisitedAt: now,
          departmentMarkedBy: req.user.displayName || req.user.username
        }
      });
    } else {
      const list = await readJsonFile(FALLBACK_FILE, []);
      const item = list.find((p) => String(p._id) === String(req.params.id));
      if (!item) return res.status(404).json({ error: 'Gate pass not found' });
      item.departmentVisitStatus = nextStatus;
      item.departmentVisitedAt = now.toISOString();
      item.departmentMarkedBy = req.user.displayName || req.user.username;
      await writeJsonFileAtomic(FALLBACK_FILE, list);
    }

    res.json({ success: true, departmentVisitStatus: nextStatus });
  });

  // ==========================================
  // MODULE 3: GATEPASS REPORTS & PDF EXPORT
  // ==========================================
  router.get('/reports', requireGatepassRole('reports'), async (req, res) => {
    const { startDate, endDate, department, status, filter, search } = req.query;
    let list = await getAllPasses();

    if (startDate) list = list.filter((p) => new Date(p.inTime).toISOString().slice(0, 10) >= startDate);
    if (endDate) list = list.filter((p) => new Date(p.inTime).toISOString().slice(0, 10) <= endDate);
    if (department && department !== 'all') list = list.filter((p) => p.targetDepartment === department);
    if (status && status !== 'all') list = list.filter((p) => p.status === status);
    if (filter === 'helmet_yes') list = list.filter((p) => Boolean(p.helmetIssued));
    if (filter === 'helmet_no') list = list.filter((p) => !p.helmetIssued);
    if (filter === 'vehicle_yes') list = list.filter((p) => Boolean(p.hasVehicle || p.vehicleNumber));
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      list = list.filter((p) =>
        String(p.visitorName || '').toLowerCase().includes(q) ||
        String(p.visitorPhone || '').includes(q) ||
        String(p.visitReason || '').toLowerCase().includes(q) ||
        String(p.comingFrom || '').toLowerCase().includes(q) ||
        String(p.passToken || '').toLowerCase().includes(q)
      );
    }

    const deptMap = new Map();
    for (const p of list) {
      const d = p.targetDepartment || 'General';
      if (!deptMap.has(d)) {
        deptMap.set(d, { departmentName: d, total: 0, inside: 0, checkedOut: 0, visited: 0, pending: 0 });
      }
      const row = deptMap.get(d);
      row.total += 1;
      if (p.status === 'IN') row.inside += 1;
      else row.checkedOut += 1;
      if (p.departmentVisitStatus === 'VISITED') row.visited += 1;
      else row.pending += 1;
    }

    res.json({
      total: list.length,
      insideCount: list.filter((p) => p.status === 'IN').length,
      outCount: list.filter((p) => p.status === 'OUT').length,
      visitedCount: list.filter((p) => p.departmentVisitStatus === 'VISITED').length,
      departmentBreakdown: Array.from(deptMap.values()).sort((a, b) => b.total - a.total),
      passes: list.map((p) => ({ ...p, _id: toIdStr(p._id) }))
    });
  });

  router.get('/reports/pdf', requireGatepassRole('reports'), async (req, res) => {
    const { startDate, endDate, department, status } = req.query;
    let list = await getAllPasses();
    if (startDate) list = list.filter((p) => new Date(p.inTime).toISOString().slice(0, 10) >= startDate);
    if (endDate) list = list.filter((p) => new Date(p.inTime).toISOString().slice(0, 10) <= endDate);
    if (department && department !== 'all') list = list.filter((p) => p.targetDepartment === department);
    if (status && status !== 'all') list = list.filter((p) => p.status === status);

    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 32, bufferPages: true });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="gatepass-report.pdf"');
    doc.pipe(res);
    if (fs.existsSync(FONT_PATH)) doc.font(FONT_PATH);

    doc.fontSize(15).fillColor('#0f172a').text('RBPSSK Visitor Gate Pass Report', 32, 28);
    doc.fontSize(9).fillColor('#475569').text(
      `Generated: ${new Date().toLocaleString('en-IN')} | Range: ${startDate || 'All'} to ${endDate || 'All'} | Total: ${list.length}`,
      32,
      48
    );

    const colX = [32, 56, 132, 232, 305, 405, 495, 570, 665, 745];
    const headers = ['#', 'Token', 'Visitor', 'Mobile', 'From', 'Department', 'Visit', 'In Time', 'Out Time', 'Status'];
    const drawHeader = (y) => {
      doc.rect(32, y, doc.page.width - 64, 20).fill('#f1f5f9');
      doc.fillColor('#0f172a').fontSize(8);
      headers.forEach((h, i) => doc.text(h, colX[i] + 2, y + 6, { width: (colX[i + 1] || doc.page.width - 32) - colX[i] - 4, ellipsis: true }));
      return y + 24;
    };

    let y = drawHeader(70);
    doc.fontSize(7.5);
    list.forEach((p, idx) => {
      if (y > doc.page.height - 55) {
        doc.addPage();
        if (fs.existsSync(FONT_PATH)) doc.font(FONT_PATH);
        y = drawHeader(32);
        doc.fontSize(7.5);
      }
      const vals = [
        String(idx + 1),
        p.passToken,
        p.visitorName,
        p.visitorPhone,
        p.comingFrom || '-',
        p.targetDepartment || '-',
        p.departmentVisitStatus || 'PENDING',
        new Date(p.inTime).toLocaleString('en-IN'),
        p.outTime ? new Date(p.outTime).toLocaleString('en-IN') : '-',
        p.status
      ];
      doc.fillColor('#1e293b');
      vals.forEach((v, i) => doc.text(String(v), colX[i] + 2, y, { width: (colX[i + 1] || doc.page.width - 32) - colX[i] - 4, height: 22, ellipsis: true }));
      y += 24;
    });

    const pages = doc.bufferedPageRange();
    for (let i = 0; i < pages.count; i++) {
      doc.switchToPage(i);
      doc.fontSize(8).fillColor('#64748b').text(`Page ${i + 1} of ${pages.count}`, doc.page.width - 105, doc.page.height - 24);
    }
    doc.end();
  });

  return router;
};
