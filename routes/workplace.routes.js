const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');

/**
 * Workplace & Operations Router
 * Covers: Self-Service Access Requests, IT Helpdesk Tickets, Official Circulars,
 * Forms & SOPs, Employee Directory, Birthdays/Anniversaries, IT Assets,
 * Holiday & Shift Calendar, Meeting Room Bookings, Vehicle Requests, and Suggestion Box.
 */
module.exports = function createWorkplaceRoutes(deps) {
  const router = express.Router();
  const {
    readJsonFile,
    writeJsonFileAtomic,
    USERS_FILE,
    PORTALS_FILE,
    PERMISSIONS_FILE,
    requireAuth,
    requireAdmin,
    requireSuperAdmin,
    logSecurityEvent,
    db
  } = deps;

  const DATA_DIR = path.join(__dirname, '..', 'data');
  const DOCS_DIR = path.join(__dirname, '..', 'uploads', 'workplace-docs');
  if (!fs.existsSync(DOCS_DIR)) {
    try { fs.mkdirSync(DOCS_DIR, { recursive: true }); } catch (e) {}
  }

  const FILES = {
    accessRequests: path.join(DATA_DIR, 'wp_access_requests.json'),
    tickets: path.join(DATA_DIR, 'wp_tickets.json'),
    circulars: path.join(DATA_DIR, 'wp_circulars.json'),
    forms: path.join(DATA_DIR, 'wp_forms.json'),
    assets: path.join(DATA_DIR, 'wp_assets.json'),
    holidays: path.join(DATA_DIR, 'wp_holidays.json'),
    meetings: path.join(DATA_DIR, 'wp_meetings.json'),
    vehicles: path.join(DATA_DIR, 'wp_vehicles.json'),
    suggestions: path.join(DATA_DIR, 'wp_suggestions.json'),
    expiries: path.join(DATA_DIR, 'permission_expiries.json')
  };

  const ALLOWED_DOC_EXTS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.xlsx', '.xls', '.docx', '.doc']);
  const docUpload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, DOCS_DIR),
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname || '.pdf').toLowerCase();
        cb(null, `doc-${uuidv4().slice(0, 8)}${ext}`);
      }
    }),
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!ALLOWED_DOC_EXTS.has(ext)) {
        return cb(new Error('Unsupported file type. Allowed: PDF, PNG, JPG, XLSX, DOCX'));
      }
      cb(null, true);
    },
    limits: { fileSize: 15 * 1024 * 1024 }
  });

  const requireWorkplaceAccess = (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    const isPrivileged = req.user.role === 'superadmin' || req.user.role === 'admin';
    if (isPrivileged || req.user.canAccessWorkplace !== false) {
      return next();
    }
    return res.status(403).json({ error: 'Workplace Hub access is restricted for your account' });
  };

  router.use(requireAuth, requireWorkplaceAccess);

  const requireSection = (sectionKey) => (req, res, next) => {
    if (req.user.role === 'superadmin') return next();
    const sections = req.user.workplaceSections;
    if (Array.isArray(sections)) {
      if (sections.includes(sectionKey)) return next();
      return res.status(403).json({ error: `Access to "${sectionKey}" section is restricted` });
    }
    if (sectionKey === 'assets') {
      const isItOrAdmin = req.user.role === 'admin' || String(req.user.department || '').trim().toUpperCase() === 'IT';
      if (!isItOrAdmin) return res.status(403).json({ error: 'IT Assets section is restricted to Admin / IT' });
    }
    return next();
  };

  // ==========================================
  // 1. SELF-SERVICE PORTAL ACCESS REQUESTS + TIME-BOUND EXPIRY
  // ==========================================
  router.get('/access-requests', requireSection('access'), async (req, res) => {
    const list = await readJsonFile(FILES.accessRequests, []);
    const isAdminUser = req.user.role === 'admin' || req.user.role === 'superadmin';
    const filtered = isAdminUser ? list : list.filter((r) => r.userId === req.user.id);
    res.json({ requests: filtered });
  });

  router.post('/access-requests', requireSection('access'), async (req, res) => {
    const { portalId, reason, durationDays } = req.body || {};
    if (!portalId) return res.status(400).json({ error: 'portalId is required' });

    const portals = await readJsonFile(PORTALS_FILE, []);
    const portal = portals.find((p) => p.id === portalId);
    if (!portal) return res.status(404).json({ error: 'Portal not found' });

    const list = await readJsonFile(FILES.accessRequests, []);
    const item = {
      id: `req-${uuidv4().slice(0, 8)}`,
      userId: req.user.id,
      username: req.user.username,
      displayName: req.user.displayName || req.user.username,
      department: req.user.department || 'General',
      portalId,
      portalName: portal.name,
      reason: String(reason || '').trim() || 'Operational requirement',
      durationDays: durationDays ? Number(durationDays) : null,
      status: 'PENDING',
      createdAt: new Date().toISOString()
    };
    list.unshift(item);
    await writeJsonFileAtomic(FILES.accessRequests, list);
    res.status(201).json({ success: true, request: item });
  });

  router.post('/access-requests/:id/decide', requireAdmin, async (req, res) => {
    const { decision, durationDays } = req.body || {};
    const status = decision === 'APPROVED' ? 'APPROVED' : 'REJECTED';
    const list = await readJsonFile(FILES.accessRequests, []);
    const target = list.find((r) => r.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'Request not found' });

    target.status = status;
    target.reviewedBy = req.user.username;
    target.reviewedAt = new Date().toISOString();
    await writeJsonFileAtomic(FILES.accessRequests, list);

    if (status === 'APPROVED') {
      const permissions = await readJsonFile(PERMISSIONS_FILE, {});
      const current = Array.isArray(permissions[target.userId]) ? permissions[target.userId] : [];
      if (!current.includes(target.portalId)) current.push(target.portalId);
      permissions[target.userId] = current;
      await writeJsonFileAtomic(PERMISSIONS_FILE, permissions);
      if (db?.setUserPermissions) {
        await db.setUserPermissions(target.userId, current, undefined).catch(() => {});
      }

      const days = Number(durationDays || target.durationDays || 0);
      if (days > 0) {
        const expiries = await readJsonFile(FILES.expiries, {});
        if (!expiries[target.userId]) expiries[target.userId] = {};
        expiries[target.userId][target.portalId] = new Date(Date.now() + days * 86400000).toISOString();
        await writeJsonFileAtomic(FILES.expiries, expiries);
      }
    }

    await logSecurityEvent({
      eventType: `ACCESS_REQUEST_${status}`,
      severity: 'INFO',
      userId: req.user.id,
      targetUserId: target.userId,
      result: 'SUCCESS',
      details: { portalId: target.portalId }
    });

    res.json({ success: true, request: target });
  });

  // ==========================================
  // 2. IT HELPDESK TICKETS
  // ==========================================
  async function pushTicketNotification(userId, title, message) {
    try {
      const mongoDb = db && db.getDb ? await db.getDb() : null;
      if (mongoDb) {
        await mongoDb.collection('notifications').insertOne({
          id: `notif-${uuidv4().slice(0, 8)}`,
          userId: String(userId),
          title,
          message,
          type: 'info',
          read: false,
          createdAt: new Date().toISOString()
        });
      }
    } catch {}
  }

  function getUserHelpdeskRoles(user) {
    if (!user) return [];
    if (user.role === 'superadmin' || user.username === '2668') return ['requester', 'technician', 'coordinator'];
    if (Array.isArray(user.helpdeskRoles)) return user.helpdeskRoles;
    if (user.role === 'admin') return ['requester', 'technician', 'coordinator'];
    return ['requester'];
  }

  function requireHelpdeskCoordinator(req, res, next) {
    const roles = getUserHelpdeskRoles(req.user);
    if (req.user.role === 'superadmin' || req.user.username === '2668' || req.user.role === 'admin' || roles.includes('coordinator')) {
      return next();
    }
    return res.status(403).json({ error: 'IT Helpdesk Coordinator access required.' });
  }

  router.get('/employees', requireHelpdeskCoordinator, async (req, res) => {
    const users = await readJsonFile(USERS_FILE, []);
    const employees = users
      .filter((u) => u.isActive !== false)
      .map((u) => ({
        id: u.id,
        username: u.username,
        displayName: u.displayName || u.username,
        department: u.department || 'General',
        role: u.role || 'user'
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
    res.json({ employees });
  });

  router.get('/tickets', requireAuth, async (req, res) => {
    let list = await readJsonFile(FILES.tickets, []);
    const roles = getUserHelpdeskRoles(req.user);
    const isCoordinator = req.user.role === 'admin' || req.user.role === 'superadmin' || req.user.username === '2668' || roles.includes('coordinator');
    if (!isCoordinator) {
      list = list.filter((t) =>
        String(t.userId) === String(req.user.id) ||
        String(t.assignment?.assignedToId || '') === String(req.user.id)
      );
    }
    const { status, priority, category, assignedTo } = req.query || {};
    if (status && status !== 'all') list = list.filter((t) => t.status === status);
    if (priority && priority !== 'all') list = list.filter((t) => t.priority === priority);
    if (category && category !== 'all') list = list.filter((t) => t.category === category);
    if (assignedTo && assignedTo !== 'all') {
      list = list.filter((t) => String(t.assignment?.assignedToId || '') === String(assignedTo));
    }
    res.json({ tickets: list });
  });

  router.post('/tickets', requireAuth, async (req, res) => {
    const roles = getUserHelpdeskRoles(req.user);
    if (!roles.includes('requester') && !roles.includes('coordinator') && req.user.role !== 'admin' && req.user.role !== 'superadmin') {
      return res.status(403).json({ error: 'IT Helpdesk Requester access required.' });
    }
    const { subject, category = 'Portal Access', priority = 'Medium', description = '', assetTag = '' } = req.body || {};
    if (!subject || !String(subject).trim()) return res.status(400).json({ error: 'Subject is required' });
    const list = await readJsonFile(FILES.tickets, []);
    const now = new Date().toISOString();
    const creatorName = req.user.displayName || req.user.username;
    const ticket = {
      id: `TKT-${String(list.length + 101)}`,
      userId: req.user.id,
      username: req.user.username,
      displayName: creatorName,
      department: req.user.department || 'General',
      createdBy: {
        userId: req.user.id,
        username: req.user.username,
        displayName: creatorName,
        department: req.user.department || 'General',
        role: req.user.role || 'user'
      },
      subject: String(subject).trim(),
      category,
      priority,
      description: String(description).trim(),
      assetTag: String(assetTag || '').trim() || null,
      status: 'OPEN',
      assignment: null,
      resolution: null,
      resolutionNote: '',
      history: [
        { action: 'CREATED', by: creatorName, at: now, note: 'Ticket raised' }
      ],
      createdAt: now,
      updatedAt: now
    };
    list.unshift(ticket);
    await writeJsonFileAtomic(FILES.tickets, list);

    await logSecurityEvent({
      eventType: 'TICKET_CREATED',
      severity: 'INFO',
      userId: req.user.id,
      result: 'SUCCESS',
      details: { ticketId: ticket.id, subject: ticket.subject, priority: ticket.priority }
    }).catch(() => {});

    res.status(201).json({ success: true, ticket });
  });

  router.patch('/tickets/:id/assign', requireHelpdeskCoordinator, async (req, res) => {
    const { assignedToId, note = '' } = req.body || {};
    if (!assignedToId) return res.status(400).json({ error: 'assignedToId is required' });

    const users = await readJsonFile(USERS_FILE, []);
    const assignee = users.find((u) => String(u.id) === String(assignedToId) && u.isActive !== false);
    if (!assignee) return res.status(404).json({ error: 'Selected employee not found or inactive' });

    const list = await readJsonFile(FILES.tickets, []);
    const ticket = list.find((t) => t.id === req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    const now = new Date().toISOString();
    const adminName = req.user.displayName || req.user.username;
    const assigneeName = assignee.displayName || assignee.username;

    ticket.assignment = {
      assignedToId: assignee.id,
      assignedToUsername: assignee.username,
      assignedToName: assigneeName,
      assignedBy: adminName,
      assignedAt: now
    };
    ticket.status = 'ASSIGNED';
    ticket.updatedAt = now;
    if (!Array.isArray(ticket.history)) ticket.history = [];
    ticket.history.push({
      action: 'ASSIGNED',
      by: adminName,
      at: now,
      note: note ? `Assigned to ${assigneeName}: ${String(note).trim()}` : `Assigned to ${assigneeName}`
    });

    await writeJsonFileAtomic(FILES.tickets, list);
    await pushTicketNotification(
      assignee.id,
      `IT Ticket Assigned: ${ticket.id}`,
      `${adminName} assigned "${ticket.subject}" (${ticket.priority}) to you.`
    );

    await logSecurityEvent({
      eventType: 'TICKET_ASSIGNED',
      severity: 'INFO',
      userId: req.user.id,
      targetUserId: assignee.id,
      result: 'SUCCESS',
      details: { ticketId: ticket.id, assignedTo: assigneeName }
    }).catch(() => {});

    res.json({ success: true, ticket });
  });

  router.patch('/tickets/:id/status', requireAuth, async (req, res) => {
    const { status, resolutionNote = '' } = req.body || {};
    const allowed = ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Invalid ticket status' });
    }

    const list = await readJsonFile(FILES.tickets, []);
    const ticket = list.find((t) => t.id === req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    const roles = getUserHelpdeskRoles(req.user);
    const isAdminUser = req.user.role === 'admin' || req.user.role === 'superadmin' || req.user.username === '2668' || roles.includes('coordinator');
    const isAssignee = String(ticket.assignment?.assignedToId || '') === String(req.user.id);
    if (!isAdminUser && !isAssignee) {
      return res.status(403).json({ error: 'Only Admin or the assigned employee can update this ticket status.' });
    }
    if (!isAdminUser && !['IN_PROGRESS', 'RESOLVED'].includes(status)) {
      return res.status(403).json({ error: 'Only Admin can close or reopen tickets.' });
    }

    const now = new Date().toISOString();
    const actorName = req.user.displayName || req.user.username;
    const cleanNote = String(resolutionNote || '').trim();

    ticket.status = status;
    if (cleanNote) ticket.resolutionNote = cleanNote;
    if (status === 'RESOLVED') {
      ticket.resolution = {
        resolvedBy: actorName,
        resolvedAt: now,
        resolutionNote: cleanNote || ticket.resolutionNote || ''
      };
    }
    ticket.updatedAt = now;
    if (!Array.isArray(ticket.history)) ticket.history = [];
    ticket.history.push({
      action: status,
      by: actorName,
      at: now,
      note: cleanNote || `Status changed to ${status}`
    });

    await writeJsonFileAtomic(FILES.tickets, list);

    if (status === 'RESOLVED' && ticket.userId && String(ticket.userId) !== String(req.user.id)) {
      await pushTicketNotification(
        ticket.userId,
        `IT Ticket Resolved: ${ticket.id}`,
        `"${ticket.subject}" was marked RESOLVED by ${actorName}.`
      );
    }

    await logSecurityEvent({
      eventType: status === 'RESOLVED' ? 'TICKET_RESOLVED' : 'TICKET_STATUS_UPDATED',
      severity: 'INFO',
      userId: req.user.id,
      result: 'SUCCESS',
      details: { ticketId: ticket.id, status }
    }).catch(() => {});

    res.json({ success: true, ticket });
  });

  router.patch('/tickets/:id', requireAdmin, async (req, res) => {
    const { status, resolutionNote } = req.body || {};
    const list = await readJsonFile(FILES.tickets, []);
    const ticket = list.find((t) => t.id === req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    const now = new Date().toISOString();
    if (status) ticket.status = status;
    if (resolutionNote !== undefined) ticket.resolutionNote = String(resolutionNote).trim();
    if (status === 'RESOLVED') {
      ticket.resolution = {
        resolvedBy: req.user.displayName || req.user.username,
        resolvedAt: now,
        resolutionNote: ticket.resolutionNote || ''
      };
    }
    ticket.updatedAt = now;
    if (!Array.isArray(ticket.history)) ticket.history = [];
    ticket.history.push({
      action: status || 'UPDATED',
      by: req.user.displayName || req.user.username,
      at: now,
      note: ticket.resolutionNote || `Status updated to ${ticket.status}`
    });
    await writeJsonFileAtomic(FILES.tickets, list);
    res.json({ success: true, ticket });
  });

  // ==========================================
  // 3. CIRCULARS & COMPANY FORMS / SOPS
  // ==========================================
  router.get('/circulars', requireSection('circulars'), async (req, res) => {
    const list = await readJsonFile(FILES.circulars, []);
    res.json({ circulars: list });
  });

  router.post('/circulars', requireAdmin, docUpload.single('file'), async (req, res) => {
    const { title, department = 'All', summary = '' } = req.body || {};
    if (!title) return res.status(400).json({ error: 'Title is required' });
    const list = await readJsonFile(FILES.circulars, []);
    const item = {
      id: `circ-${uuidv4().slice(0, 8)}`,
      title: String(title).trim(),
      department,
      summary: String(summary).trim(),
      fileUrl: req.file ? `/api/workplace/docs/${req.file.filename}` : null,
      fileName: req.file ? req.file.originalname : null,
      acknowledgedBy: [],
      createdBy: req.user.displayName || req.user.username,
      createdAt: new Date().toISOString()
    };
    list.unshift(item);
    await writeJsonFileAtomic(FILES.circulars, list);
    res.status(201).json({ success: true, circular: item });
  });

  router.post('/circulars/:id/acknowledge', requireAuth, async (req, res) => {
    const list = await readJsonFile(FILES.circulars, []);
    const item = list.find((c) => c.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Circular not found' });
    if (!Array.isArray(item.acknowledgedBy)) item.acknowledgedBy = [];
    if (!item.acknowledgedBy.includes(req.user.id)) item.acknowledgedBy.push(req.user.id);
    await writeJsonFileAtomic(FILES.circulars, list);
    res.json({ success: true, circular: item });
  });

  router.get('/forms', requireAuth, async (req, res) => {
    const defaults = [
      { id: 'form-1', title: 'IT Access & New User Form', category: 'IT', version: 'v1.2', fileUrl: null },
      { id: 'form-2', title: 'Material Gate Pass Format', category: 'Security', version: 'v2.0', fileUrl: null }
    ];
    const list = await readJsonFile(FILES.forms, defaults);
    res.json({ forms: list });
  });

  router.post('/forms', requireAdmin, docUpload.single('file'), async (req, res) => {
    const { title, category = 'General', version = 'v1.0' } = req.body || {};
    if (!title) return res.status(400).json({ error: 'Title is required' });
    const list = await readJsonFile(FILES.forms, []);
    const item = {
      id: `form-${uuidv4().slice(0, 8)}`,
      title: String(title).trim(),
      category,
      version,
      fileUrl: req.file ? `/api/workplace/docs/${req.file.filename}` : null,
      fileName: req.file ? req.file.originalname : null,
      createdAt: new Date().toISOString()
    };
    list.unshift(item);
    await writeJsonFileAtomic(FILES.forms, list);
    res.status(201).json({ success: true, form: item });
  });

  router.get('/docs/:filename', requireAuth, (req, res) => {
    const safeName = path.basename(req.params.filename);
    const full = path.join(DOCS_DIR, safeName);
    if (!fs.existsSync(full)) return res.status(404).json({ error: 'File not found' });
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.sendFile(full);
  });

  // ==========================================
  // 4. EMPLOYEE DIRECTORY & CELEBRATIONS (Birthdays / Anniversaries)
  // ==========================================
  router.get('/directory', requireSection('directory'), async (req, res) => {
    const users = await readJsonFile(USERS_FILE, []);
    const directory = users
      .filter((u) => u.isActive !== false)
      .map((u) => ({
        id: u.id,
        username: u.username,
        displayName: u.displayName || u.username,
        department: u.department || 'General',
        designation: u.designation || 'Staff',
        email: u.email || '',
        extension: u.extension || '',
        birthDate: u.birthDate || '',
        joiningDate: u.joiningDate || ''
      }));
    res.json({ directory });
  });

  router.get('/celebrations', requireAuth, async (req, res) => {
    const users = await readJsonFile(USERS_FILE, []);
    const todayMD = new Date().toISOString().slice(5, 10);
    const birthdays = [];
    const anniversaries = [];
    users.forEach((u) => {
      if (u.birthDate && String(u.birthDate).slice(5, 10) === todayMD) {
        birthdays.push({ id: u.id, displayName: u.displayName || u.username, department: u.department || 'General' });
      }
      if (u.joiningDate && String(u.joiningDate).slice(5, 10) === todayMD) {
        anniversaries.push({ id: u.id, displayName: u.displayName || u.username, department: u.department || 'General' });
      }
    });
    res.json({ birthdays, anniversaries });
  });

  // ==========================================
  // 5. IT ASSET INVENTORY (Restricted to Admin / SuperAdmin / IT Dept)
  // ==========================================
  router.get('/assets', requireSection('assets'), async (req, res) => {
    const list = await readJsonFile(FILES.assets, []);
    res.json({ assets: list });
  });

  router.post('/assets', requireAdmin, async (req, res) => {
    const { assetTag, type = 'Desktop PC', model = '', assignedTo = '', department = '', warrantyExpiry = '' } = req.body || {};
    if (!assetTag) return res.status(400).json({ error: 'Asset Tag is required' });
    const list = await readJsonFile(FILES.assets, []);
    const asset = {
      id: `ast-${uuidv4().slice(0, 8)}`,
      assetTag: String(assetTag).trim(),
      type,
      model,
      assignedTo,
      department,
      warrantyExpiry,
      status: 'ACTIVE',
      createdAt: new Date().toISOString()
    };
    list.unshift(asset);
    await writeJsonFileAtomic(FILES.assets, list);
    res.status(201).json({ success: true, asset });
  });

  router.delete('/assets/:id', requireSuperAdmin, async (req, res) => {
    const list = await readJsonFile(FILES.assets, []);
    const next = list.filter((a) => a.id !== req.params.id);
    await writeJsonFileAtomic(FILES.assets, next);
    await logSecurityEvent({
      eventType: 'IT_ASSET_DELETED',
      severity: 'WARN',
      userId: req.user.id,
      ip: req.ip,
      result: 'SUCCESS',
      details: { assetId: req.params.id }
    }).catch(() => {});
    res.json({ success: true });
  });

  // ==========================================
  // 6. HOLIDAY & SHIFT CALENDAR
  // ==========================================
  router.get('/holidays', requireSection('holidays'), async (req, res) => {
    const defaults = [
      { id: 'hol-1', date: '2026-01-26', title: 'Republic Day', type: 'Public Holiday', shiftNote: 'General Shift Closed' },
      { id: 'hol-2', date: '2026-05-01', title: 'Maharashtra Day', type: 'Public Holiday', shiftNote: 'All Units Closed' },
      { id: 'hol-3', date: '2026-08-15', title: 'Independence Day', type: 'Public Holiday', shiftNote: 'Flag Hoisting at 08:00 AM' }
    ];
    const list = await readJsonFile(FILES.holidays, defaults);
    res.json({ holidays: list.sort((a, b) => String(a.date).localeCompare(String(b.date))) });
  });

  router.post('/holidays', requireAdmin, async (req, res) => {
    const { date, title, type = 'Public Holiday', shiftNote = '' } = req.body || {};
    if (!date || !title) return res.status(400).json({ error: 'Date and title are required' });
    const list = await readJsonFile(FILES.holidays, []);
    const item = { id: `hol-${uuidv4().slice(0, 8)}`, date, title: String(title).trim(), type, shiftNote };
    list.push(item);
    await writeJsonFileAtomic(FILES.holidays, list);
    res.status(201).json({ success: true, holiday: item });
  });

  // ==========================================
  // 7. MEETING ROOM BOOKING (With Conflict Detection)
  // ==========================================
  router.get('/meetings', requireSection('meetings'), async (req, res) => {
    const list = await readJsonFile(FILES.meetings, []);
    res.json({ bookings: list });
  });

  router.post('/meetings', requireSection('meetings'), async (req, res) => {
    const { room = 'Main Boardroom', date, startTime, endTime, purpose = '' } = req.body || {};
    if (!date || !startTime || !endTime) return res.status(400).json({ error: 'Date, startTime, and endTime are required' });
    if (startTime >= endTime) return res.status(400).json({ error: 'End time must be after start time' });

    const list = await readJsonFile(FILES.meetings, []);
    const conflict = list.find(
      (b) => b.room === room && b.date === date && startTime < b.endTime && endTime > b.startTime
    );
    if (conflict) {
      return res.status(409).json({
        error: `${room} is already booked from ${conflict.startTime} to ${conflict.endTime} by ${conflict.bookedBy}`
      });
    }

    const booking = {
      id: `mtg-${uuidv4().slice(0, 8)}`,
      room,
      date,
      startTime,
      endTime,
      purpose: String(purpose).trim(),
      bookedBy: req.user.displayName || req.user.username,
      userId: req.user.id,
      createdAt: new Date().toISOString()
    };
    list.unshift(booking);
    await writeJsonFileAtomic(FILES.meetings, list);
    res.status(201).json({ success: true, booking });
  });

  // ==========================================
  // 8. VEHICLE REQUEST & DISPATCH
  // ==========================================
  router.get('/vehicles', requireSection('vehicles'), async (req, res) => {
    const list = await readJsonFile(FILES.vehicles, []);
    const isAdminUser = req.user.role === 'admin' || req.user.role === 'superadmin';
    res.json({ requests: isAdminUser ? list : list.filter((v) => v.userId === req.user.id) });
  });

  router.post('/vehicles', requireSection('vehicles'), async (req, res) => {
    const { date, destination, purpose = '', passengers = 1 } = req.body || {};
    if (!date || !destination) return res.status(400).json({ error: 'Date and destination are required' });
    const list = await readJsonFile(FILES.vehicles, []);
    const item = {
      id: `veh-${uuidv4().slice(0, 8)}`,
      userId: req.user.id,
      requesterName: req.user.displayName || req.user.username,
      department: req.user.department || 'General',
      date,
      destination: String(destination).trim(),
      purpose: String(purpose).trim(),
      passengers: Number(passengers) || 1,
      status: 'PENDING',
      assignedVehicle: '',
      driverName: '',
      createdAt: new Date().toISOString()
    };
    list.unshift(item);
    await writeJsonFileAtomic(FILES.vehicles, list);
    res.status(201).json({ success: true, request: item });
  });

  router.patch('/vehicles/:id', requireAdmin, async (req, res) => {
    const { status, assignedVehicle, driverName } = req.body || {};
    const list = await readJsonFile(FILES.vehicles, []);
    const item = list.find((v) => v.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Vehicle request not found' });
    if (status) item.status = status;
    if (assignedVehicle !== undefined) item.assignedVehicle = String(assignedVehicle).trim();
    if (driverName !== undefined) item.driverName = String(driverName).trim();
    await writeJsonFileAtomic(FILES.vehicles, list);
    res.json({ success: true, request: item });
  });

  // ==========================================
  // 9. EMPLOYEE SUGGESTION BOX
  // ==========================================
  router.get('/suggestions', requireSection('suggestions'), async (req, res) => {
    const list = await readJsonFile(FILES.suggestions, []);
    const isAdminUser = req.user.role === 'admin' || req.user.role === 'superadmin';
    res.json({ suggestions: isAdminUser ? list : list.filter((s) => s.userId === req.user.id) });
  });

  router.post('/suggestions', requireSection('suggestions'), async (req, res) => {
    const { category = 'General', message, anonymous = false } = req.body || {};
    if (!message) return res.status(400).json({ error: 'Message is required' });
    const list = await readJsonFile(FILES.suggestions, []);
    const item = {
      id: `sug-${uuidv4().slice(0, 8)}`,
      userId: req.user.id,
      author: anonymous ? 'Anonymous Employee' : (req.user.displayName || req.user.username),
      category,
      message: String(message).trim(),
      createdAt: new Date().toISOString()
    };
    list.unshift(item);
    await writeJsonFileAtomic(FILES.suggestions, list);
    res.status(201).json({ success: true, suggestion: item });
  });

  return router;
};
