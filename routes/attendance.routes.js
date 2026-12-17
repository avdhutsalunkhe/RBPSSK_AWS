/**
 * Biometric Attendance API Routes
 * Strict user isolation: Each logged-in user can ONLY see their own attendance records.
 * External MS SQL View Syncing, Dynamic Shift Timing, and Red Late Highlighting.
 */

const express = require('express');
const attendanceDb = require('../lib/attendance_db');

module.exports = function createAttendanceRoutes(deps) {
  const router = express.Router();
  const { requireAuth, logSecurityEvent } = deps;

  const isSuperAdminUser = (user) =>
    user && user.role === 'superadmin';

  const isHODUser = (user) =>
    user && user.role === 'admin';

  // Guard 1: SuperAdmin, HOD (admin), or Allowed User (canAccessAttendance === true)
  const requireAttendanceAccess = (req, res, next) => {
    if (!req.session || !req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const hasAccess = isSuperAdminUser(req.user) ||
                      (isHODUser(req.user) && req.user.canAccessAttendance !== false) ||
                      req.user.canAccessAttendance === true;
    if (!hasAccess) {
      if (typeof logSecurityEvent === 'function') {
        logSecurityEvent({
          eventType: 'AUTHORIZATION_FAILURE',
          severity: 'WARN',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'FAILURE',
          details: { attemptedResource: 'attendance', path: req.originalUrl }
        }).catch(() => {});
      }
      return res.status(403).json({ error: 'Access denied: You do not have permission to view Attendance.' });
    }
    next();
  };

  // Guard 2: Strictly HOD or SuperAdmin (for monitoring assigned employees or factory register)
  const requireHODOrSuperAdmin = (req, res, next) => {
    if (!isSuperAdminUser(req.user) && !isHODUser(req.user)) {
      if (typeof logSecurityEvent === 'function') {
        logSecurityEvent({
          eventType: 'AUTHORIZATION_FAILURE',
          severity: 'WARN',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: 'FAILURE',
          details: { attemptedResource: 'attendance_monitoring', path: req.originalUrl, role: req.user.role }
        }).catch(() => {});
      }
      return res.status(403).json({ error: 'Access denied: HOD or SuperAdmin privileges required.' });
    }
    next();
  };

  router.use(requireAuth, requireAttendanceAccess);

  // Enforce zero-caching so personal attendance is never cached by browsers or shared caches
  router.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  /**
   * GET /api/attendance/my-calendar?month=YYYY-MM&employeeId=...
   * - SuperAdmin: Can inspect any employee
   * - HOD (admin): Can inspect themselves and any assigned employee in their supervision
   * - Employee (user): Can ONLY inspect themselves; requests for other IDs return 403 Forbidden
   */
  router.get('/my-calendar', async (req, res) => {
    try {
      const month = /^\d{4}-\d{2}$/.test(req.query.month)
        ? req.query.month
        : new Date().toISOString().slice(0, 7);

      const selfEmpId = String(req.user.employeeId || req.user.username || '').trim();
      let targetEmpId = selfEmpId;

      // When an explicit employeeId is requested
      if (req.query.employeeId) {
        const requestedId = String(req.query.employeeId).trim();

        // Strict authorization check on the backend
        const isAuthorized = attendanceDb.isUserAuthorizedForEmployee(req.user, requestedId);
        if (!isAuthorized) {
          if (typeof logSecurityEvent === 'function') {
            logSecurityEvent({
              eventType: 'AUTHORIZATION_FAILURE',
              severity: 'WARN',
              userId: req.user.id,
              ip: req.ip,
              userAgent: req.get('user-agent'),
              result: 'FAILURE',
              details: {
                attemptedResource: 'my-calendar',
                targetEmpId: requestedId,
                userRole: req.user.role,
                path: req.originalUrl
              }
            }).catch(() => {});
          }
          return res.status(403).json({
            error: `Access denied: Employee ${requestedId} is not assigned to your supervision.`
          });
        }
        targetEmpId = requestedId;
      }

      if (!targetEmpId) {
        return res.status(400).json({ error: 'No Employee ID associated with target account.' });
      }

      const report = await attendanceDb.getUserMonthlyCalendar(targetEmpId, month);
      return res.json({
        ...report,
        viewerRole: isSuperAdminUser(req.user) ? 'SUPERADMIN' : (isHODUser(req.user) ? 'HOD' : 'EMPLOYEE')
      });
    } catch (err) {
      console.error('[ATTENDANCE_API] Error loading calendar:', err);
      return res.status(500).json({ error: 'Failed to load calendar report' });
    }
  });

  /**
   * GET /api/attendance/all-report?month=YYYY-MM&unit=... (HOD & SUPERADMIN)
   * - SuperAdmin: Returns all employees across all factory units
   * - HOD (admin): Returns ONLY employees assigned to this HOD's supervision
   * - Employee: 403 Forbidden
   */
  router.get('/all-report', requireHODOrSuperAdmin, async (req, res) => {
    try {
      const month = /^\d{4}-\d{2}$/.test(req.query.month)
        ? req.query.month
        : new Date().toISOString().slice(0, 7);
      const unitFilter = req.query.unit || '';

      // For HOD, allowedIds is array of assigned IDs; for SuperAdmin, allowedIds is null (unrestricted)
      const allowedIds = attendanceDb.getAssignedEmployeeIdsForUser(req.user);
      const allData = await attendanceDb.getAllUsersMonthlyReport(month, unitFilter, allowedIds);

      return res.json({
        ...allData,
        viewerRole: isSuperAdminUser(req.user) ? 'SUPERADMIN' : 'HOD',
        departmentScope: isHODUser(req.user) ? (req.user.department || 'Department') : null
      });
    } catch (err) {
      console.error('[ATTENDANCE_API] Error loading all-users report:', err);
      return res.status(500).json({ error: 'Failed to load attendance register' });
    }
  });

  /**
   * GET /api/attendance/employees (HOD & SUPERADMIN)
   * - SuperAdmin: Returns all employees
   * - HOD (admin): Returns ONLY themselves and employees assigned to their supervision
   * - Employee: 403 Forbidden
   */
  router.get('/employees', requireHODOrSuperAdmin, async (req, res) => {
    try {
      // For HOD, allowedIds is array of assigned IDs; for SuperAdmin, allowedIds is null (unrestricted)
      const allowedIds = attendanceDb.getAssignedEmployeeIdsForUser(req.user);
      const employees = await attendanceDb.getAttendanceEmployees(allowedIds);
      const units = employees.units || [];

      return res.json({
        employees: Array.isArray(employees) ? employees : [],
        units: Array.isArray(units) ? units : [],
        viewerRole: isSuperAdminUser(req.user) ? 'SUPERADMIN' : 'HOD'
      });
    } catch (err) {
      console.error('[ATTENDANCE_API] Error loading employee list:', err);
      return res.status(500).json({ error: 'Failed to load employees list' });
    }
  });

  /**
   * GET /api/attendance/meta (Attendance Access required)
   * Returns dynamically discovered factory units, available record months, and default active month
   */
  router.get('/meta', requireAttendanceAccess, async (req, res) => {
    try {
      const allowedIds = attendanceDb.getAssignedEmployeeIdsForUser(req.user);
      const employees = await attendanceDb.getAttendanceEmployees(allowedIds);
      const units = employees.units || [];
      const availableMonths = await attendanceDb.getAvailableAttendanceMonths();
      const currentMonth = new Date().toISOString().slice(0, 7);
      const defaultMonth = availableMonths.length > 0 ? availableMonths[0] : currentMonth;

      return res.json({
        units,
        availableMonths,
        defaultMonth,
        currentMonth
      });
    } catch (err) {
      console.error('[ATTENDANCE_API] Error loading attendance metadata:', err);
      return res.status(500).json({ error: 'Failed to load attendance metadata' });
    }
  });

  /**
   * POST /api/attendance/sync
   * Pulls latest rows from external MS SQL View into local MongoDB
   */
  router.post('/sync', async (req, res) => {
    try {
      const month = req.body?.month || null;
      const syncStats = await attendanceDb.syncFromMssqlView(month);

      if (typeof logSecurityEvent === 'function') {
        await logSecurityEvent({
          eventType: 'ATTENDANCE_MSSQL_SYNC',
          severity: 'INFO',
          userId: req.user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          result: syncStats.success ? 'SUCCESS' : 'WARNING',
          details: syncStats
        }).catch(() => {});
      }

      return res.json(syncStats);
    } catch (err) {
      console.error('[ATTENDANCE_SYNC] MS SQL Sync Error:', err);
      return res.status(500).json({ error: `MS SQL Sync failed: ${err.message}` });
    }
  });

  /**
   * GET /api/attendance/status
   * Health and sync diagnostic info
   */
  router.get('/status', async (req, res) => {
    res.json({
      configured: Boolean(process.env.MSSQL_HOST && process.env.MSSQL_DATABASE),
      host: process.env.MSSQL_HOST || '127.0.0.1',
      database: process.env.MSSQL_DATABASE || 'BiometricDB',
      view: process.env.MSSQL_ATTENDANCE_VIEW || 'vw_EmployeeAttendancePunches',
      graceMinutes: parseInt(process.env.ATTENDANCE_GRACE_MINUTES || '0', 10)
    });
  });

  return router;
};
