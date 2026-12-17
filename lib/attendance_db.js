/**
 * Biometric Attendance Engine & External MS SQL View Sync
 * Connects to external biometric MS SQL Server View, dynamically parses shift schedules,
 * persists records to MongoDB with local JSON fallback, and provides strictly-isolated
 * user monthly calendar queries.
 */

let sql = null;
try {
  sql = require('mssql');
} catch (e) {
  console.warn('[ATTENDANCE_DB] mssql module not installed, fallback mode active:', e.message);
}
const fs = require('fs');
const path = require('path');
const mongoDb = require('./mongo_db');

const DATA_DIR = path.join(__dirname, '..', 'data');
const FALLBACK_FILE = path.join(DATA_DIR, 'attendance_data.json');

// MS SQL Connection Config
function getSqlConfig() {
  return {
    user: process.env.MSSQL_USER || 'sa',
    password: process.env.MSSQL_PASSWORD || '',
    database: process.env.MSSQL_DATABASE || 'BiometricDB',
    server: process.env.MSSQL_HOST || '127.0.0.1',
    port: parseInt(process.env.MSSQL_PORT || '1433', 10),
    connectionTimeout: 5000,
    requestTimeout: 15000,
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
    options: {
      encrypt: process.env.MSSQL_ENCRYPT === 'true',
      trustServerCertificate: true
    }
  };
}

/**
 * Converts Devanagari numerals (०-९) to standard ASCII digits (0-9)
 */
function normalizeDigits(str) {
  if (!str) return '';
  const devanagariNums = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  return String(str).replace(/[०-९]/g, (ch) => devanagariNums.indexOf(ch));
}

/**
 * Dynamically parses ANY shift string or start/end time from MS SQL View without hardcoding.
 * Supports: "९ ते ५.००", "८ ते ५", "८.३० ते ५.३०", "08:00 to 17:00", "14:00-22:00", "06:00 - 14:00", etc.
 */
function parseDynamicShift(row) {
  // 1. If the MS SQL View provides explicit ShiftStartTime and ShiftEndTime columns
  if (row.ShiftStartTime && row.ShiftEndTime) {
    const startSec = timeValueToSeconds(row.ShiftStartTime);
    const endSec = timeValueToSeconds(row.ShiftEndTime);
    if (startSec !== null && endSec !== null) {
      return {
        shiftLabel: row.ShiftName || `${secondsToHHMM(startSec)} to ${secondsToHHMM(endSec)}`,
        shiftStartSec: startSec,
        shiftEndSec: endSec
      };
    }
  }

  // 2. Otherwise dynamically parse the Shift text column (e.g., Shift, ShiftName, WorkTime, कामाची वेळ)
  const rawShift = String(
    row.Shift || row.ShiftName || row.ShiftTime || row.WorkTime || row['कामाची वेळ'] || ''
  ).trim();

  const normalized = normalizeDigits(rawShift);
  // Extract two time tokens separated by "ते", "to", "-", or whitespace
  const regex = /(\d{1,2})(?:[:.](\d{1,2}))?\s*(?:AM|PM|am|pm)?\s*(?:ते|to|-|–)\s*(\d{1,2})(?:[:.](\d{1,2}))?\s*(?:AM|PM|am|pm)?/i;
  const match = normalized.match(regex);

  if (match) {
    let startH = parseInt(match[1], 10);
    let startM = parseInt(match[2] || '0', 10);
    let endH = parseInt(match[3], 10);
    let endM = parseInt(match[4] || '0', 10);

    // If end hour is written in 12-hour format like "8 to 5" or "8.30 to 5.30", convert endH to 24h (17:00 / 17:30)
    if (endH < startH && endH <= 12) {
      endH += 12;
    }

    const startSec = startH * 3600 + startM * 60;
    const endSec = endH * 3600 + endM * 60;

    return {
      shiftLabel: rawShift || `${secondsToHHMM(startSec)} - ${secondsToHHMM(endSec)}`,
      shiftStartSec: startSec,
      shiftEndSec: endSec
    };
  }

  // Fallback if shift column is completely empty in view
  return {
    shiftLabel: rawShift || 'General Shift (09:00 - 17:00)',
    shiftStartSec: 9 * 3600, // Default 09:00:00
    shiftEndSec: 17 * 3600   // Default 17:00:00
  };
}

function timeValueToSeconds(val) {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date) {
    return val.getUTCHours() * 3600 + val.getUTCMinutes() * 60 + val.getUTCSeconds();
  }
  const str = normalizeDigits(String(val).trim());
  // Match HH:mm:ss or HH:mm
  const m = str.match(/(\d{1,2})[:.](\d{1,2})(?:[:.](\d{1,2}))?/);
  if (m) {
    return parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseInt(m[3] || '0', 10);
  }
  return null;
}

function secondsToHHMMSS(sec) {
  if (sec === null || isNaN(sec)) return null;
  const h = String(Math.floor(sec / 3600)).padStart(2, '0');
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const s = String(Math.floor(sec % 60)).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function secondsToHHMM(sec) {
  if (sec === null || isNaN(sec)) return null;
  const h = String(Math.floor(sec / 3600)).padStart(2, '0');
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  return `${h}:${m}`;
}

function formatDateYYYYMMDD(val) {
  if (!val) return null;
  if (val instanceof Date) {
    return val.toISOString().split('T')[0];
  }
  const d = new Date(val);
  if (!isNaN(d.getTime())) {
    return d.toISOString().split('T')[0];
  }
  return String(val).substring(0, 10);
}

/**
 * Dynamically evaluates In-Punch & Out-Punch GREEN / RED status
 * based on the row's own ShiftStart and ShiftEnd from MS SQL View.
 */
function evaluateDynamicPunchRules({ inSec, outSec, shiftStartSec, shiftEndSec, customGraceMins }) {
  // Grace minutes from MS SQL column or .env (default 15 mins -> e.g. 9:00 becomes 9:15)
  const graceMins = customGraceMins !== undefined && customGraceMins !== null
    ? Number(customGraceMins)
    : parseInt(process.env.ATTENDANCE_GRACE_MINUTES || '15', 10);

  const graceSec = graceMins * 60;

  // Dynamic Shift Cutoffs (Zero Hardcoding)
  // If shift is 09:00 -> morningCutoffSec = 09:15, midShiftSec = 13:00 (1:00 PM)
  // If shift is 08:00 -> morningCutoffSec = 08:15, midShiftSec = 12:00 (12:00 PM)
  // If shift is 08:30 -> morningCutoffSec = 08:45, midShiftSec = 12:30 (12:30 PM)
  const shiftDurationSec = (shiftStartSec !== null && shiftEndSec !== null && shiftEndSec > shiftStartSec)
    ? (shiftEndSec - shiftStartSec)
    : (8 * 3600);

  const morningCutoffSec = shiftStartSec !== null ? (shiftStartSec + graceSec) : null;
  const midShiftSec = shiftStartSec !== null ? (shiftStartSec + Math.floor(shiftDurationSec / 2)) : null;

  let inPunchColor = 'GRAY';
  let outPunchColor = 'GRAY';
  let cellColor = 'GRAY';
  let isLate = false;
  let isEarlyOut = false;
  let isSecondHalf = false;
  let lateByMinutes = 0;
  let badgeText = 'No Punch';

  if (inSec === null && outSec === null) {
    return {
      inPunchColor,
      outPunchColor,
      cellColor,
      isLate,
      isEarlyOut,
      isSecondHalf,
      lateByMinutes,
      badgeText,
      morningCutoff: secondsToHHMM(morningCutoffSec),
      midShiftCutoff: secondsToHHMM(midShiftSec)
    };
  }

  // Evaluate IN PUNCH against Dynamic Shift Windows
  if (inSec !== null && shiftStartSec !== null) {
    if (inSec <= morningCutoffSec) {
      // Before or at dynamic cutoff (e.g. <= 09:15 AM) -> GREEN
      inPunchColor = 'GREEN';
      isLate = false;
      badgeText = 'On Time';
    } else if (inSec > morningCutoffSec && inSec < midShiftSec) {
      // Between dynamic morning cutoff and mid-shift (e.g. > 09:15 AM and < 01:00 PM) -> RED
      inPunchColor = 'RED';
      isLate = true;
      lateByMinutes = Math.round((inSec - shiftStartSec) / 60);
      badgeText = `Late +${lateByMinutes}m`;
    } else {
      // At or after mid-shift (e.g. >= 01:00 PM / 2nd Half Session) -> GREEN
      inPunchColor = 'GREEN';
      isLate = false;
      isSecondHalf = true;
      badgeText = '2nd Half Session';
    }
  } else if (inSec !== null) {
    inPunchColor = 'GREEN';
  }

  // Evaluate OUT PUNCH against Dynamic Mid-Shift / Shift-End Windows
  const isValidDual = inSec !== null && outSec !== null && (outSec - inSec >= 600);
  if (isValidDual && shiftStartSec !== null) {
    // If out punch is before mid-shift (e.g. before 1:00 PM) -> RED, after mid-shift -> GREEN
    if (outSec < midShiftSec) {
      outPunchColor = 'RED';
      isEarlyOut = true;
      if (!isLate) badgeText = 'Early Out';
    } else {
      outPunchColor = 'GREEN';
    }
  } else if (!isValidDual) {
    outPunchColor = 'AMBER';
  }

  // Overall Calendar Cell Color Priority: RED if Late In or Early Out, AMBER if Single Swipe, GREEN if Valid
  if (inPunchColor === 'RED' || outPunchColor === 'RED') {
    cellColor = 'RED';
  } else if (!isValidDual) {
    cellColor = 'AMBER';
    badgeText = 'Single Swipe';
  } else {
    cellColor = 'GREEN';
  }

  return {
    inPunchColor,
    outPunchColor,
    cellColor,
    isLate,
    isEarlyOut,
    isSecondHalf,
    lateByMinutes,
    badgeText,
    morningCutoff: secondsToHHMM(morningCutoffSec),
    midShiftCutoff: secondsToHHMM(midShiftSec)
  };
}

/**
 * Normalizes a raw row from the MS SQL View into our MongoDB Attendance Document
 */
function normalizeViewRow(row) {
  const empId = String(
    row.Employee_Id || row.EmployeeId || row.EmpCode || row.EmpId || row.UserId || row.Username || ''
  ).trim();

  const dateStr = formatDateYYYYMMDD(row.PunchDate || row.AttendanceDate || row.Date || row['तारीख']);
  if (!empId || !dateStr) return null;

  const inSec = timeValueToSeconds(row.InPunch || row.InTime || row.In_Punch || row['इन पंचिंग']);
  const outSec = timeValueToSeconds(row.OutPunch || row.OutTime || row.Out_Punch || row['आऊट पंचिंग']);

  const { shiftLabel, shiftStartSec, shiftEndSec } = parseDynamicShift(row);

  let status = 'ABSENT';
  let durationHours = 0;

  if (inSec !== null && outSec !== null) {
    // Handle night shifts crossing midnight if outSec < inSec
    let diff = outSec - inSec;
    if (diff < 0 && shiftEndSec && shiftStartSec && shiftEndSec < shiftStartSec) {
      diff += 86400;
    }
    if (diff >= 600) {
      status = 'VALID_DUAL';
      durationHours = Number((diff / 3600).toFixed(2));
    } else {
      status = 'SINGLE_PUNCH_ERROR'; // In == Out or double-tap within 10 mins
    }
  } else if (inSec !== null || outSec !== null) {
    status = 'SINGLE_PUNCH_ERROR';
  }

  // Dynamic Cutoffs & Half-Day Evaluation
  const evalResult = evaluateDynamicPunchRules({
    inSec,
    outSec,
    shiftStartSec,
    shiftEndSec,
    customGraceMins: row.GraceMinutes || row.GracePeriod
  });

  return {
    employeeId: empId,
    employeeName: String(row.EmployeeName || row.Name || row['नाव'] || '').trim(),
    designation: String(row.Designation || row['हुद्दा'] || '').trim(),
    unitName: String(row.UnitName || row.Unit || row.Department || '').trim(),
    date: dateStr,
    shiftLabel,
    shiftStart: secondsToHHMM(shiftStartSec),
    shiftEnd: secondsToHHMM(shiftEndSec),
    inPunch: secondsToHHMMSS(inSec),
    outPunch: secondsToHHMMSS(outSec),
    durationHours,
    status,
    isLate: evalResult.isLate,
    isEarlyOut: evalResult.isEarlyOut,
    isSecondHalf: evalResult.isSecondHalf,
    lateByMinutes: evalResult.lateByMinutes,
    inPunchColor: evalResult.inPunchColor,
    outPunchColor: evalResult.outPunchColor,
    cellColor: evalResult.cellColor,
    badgeText: evalResult.badgeText,
    morningCutoff: evalResult.morningCutoff,
    midShiftCutoff: evalResult.midShiftCutoff,
    isOvertime: status === 'VALID_DUAL' && durationHours > 10,
    syncedAt: new Date().toISOString()
  };
}

/**
 * Generates sample seed attendance records for an employee (e.g., user 2668)
 * so that users have instant calendar functionality even if external MS SQL is disconnected.
 */
function generateSeedRecords(empId = '2668', empName = 'Administrator (2668)', monthPrefix = '2026-10') {
  const records = [];
  const daysInMonth = 31;
  const unit = 'RBPSSK Main Unit';
  const designation = 'Administrator / IT Operations';

  for (let d = 1; d <= daysInMonth; d++) {
    const dayStr = String(d).padStart(2, '0');
    const dateStr = `${monthPrefix}-${dayStr}`;
    const dateObj = new Date(dateStr);
    const dayOfWeek = dateObj.getDay(); // 0 is Sunday

    if (dayOfWeek === 0) {
      // Sunday Weekly Off
      records.push({
        employeeId: empId,
        employeeName: empName,
        designation,
        unitName: unit,
        date: dateStr,
        shiftLabel: '९ ते ५.०० (Sunday Off)',
        shiftStart: '09:00',
        shiftEnd: '17:00',
        inPunch: null,
        outPunch: null,
        durationHours: 0,
        status: 'ABSENT',
        isLate: false,
        isEarlyOut: false,
        isSecondHalf: false,
        lateByMinutes: 0,
        inPunchColor: 'GRAY',
        outPunchColor: 'GRAY',
        cellColor: 'GRAY',
        badgeText: 'Sunday Off',
        morningCutoff: '09:15',
        midShiftCutoff: '13:00',
        isOvertime: false,
        syncedAt: new Date().toISOString()
      });
      continue;
    }

    // Typical working days: simulate realistic shift "९ ते ५.००"
    let inH = 8;
    let inM = 50 + Math.floor(Math.random() * 8); // 8:50 - 8:57

    // Days 5, 12, 19, 27 are late punches (turns RED!)
    if ([5, 12, 19, 27].includes(d)) {
      inH = 9;
      inM = 16 + (d % 20); // 9:16, 9:22, etc. (after 9:15 morning grace cutoff)
    }

    // Day 16 is single swipe missed punch
    if (d === 16) {
      const inSec = 8 * 3600 + 58 * 60 + 12;
      const evalResult = evaluateDynamicPunchRules({
        inSec,
        outSec: null,
        shiftStartSec: 9 * 3600,
        shiftEndSec: 17 * 3600,
        customGraceMins: 15
      });
      records.push({
        employeeId: empId,
        employeeName: empName,
        designation,
        unitName: unit,
        date: dateStr,
        shiftLabel: '९ ते ५.००',
        shiftStart: '09:00',
        shiftEnd: '17:00',
        inPunch: '08:58:12',
        outPunch: null,
        durationHours: 0,
        status: 'SINGLE_PUNCH_ERROR',
        isLate: evalResult.isLate,
        isEarlyOut: evalResult.isEarlyOut,
        isSecondHalf: evalResult.isSecondHalf,
        lateByMinutes: evalResult.lateByMinutes,
        inPunchColor: evalResult.inPunchColor,
        outPunchColor: evalResult.outPunchColor,
        cellColor: evalResult.cellColor,
        badgeText: evalResult.badgeText,
        morningCutoff: evalResult.morningCutoff,
        midShiftCutoff: evalResult.midShiftCutoff,
        isOvertime: false,
        syncedAt: new Date().toISOString()
      });
      continue;
    }

    const inPunch = `${String(inH).padStart(2, '0')}:${String(inM).padStart(2, '0')}:${String(10 + (d * 3) % 40).padStart(2, '0')}`;
    const outPunch = `17:${String(10 + (d * 2) % 25).padStart(2, '0')}:45`;
    const inSec = inH * 3600 + inM * 60;
    const outSec = 17 * 3600 + (10 + (d * 2) % 25) * 60 + 45;
    const durationHours = Number(((outSec - inSec) / 3600).toFixed(2));

    const evalResult = evaluateDynamicPunchRules({
      inSec,
      outSec,
      shiftStartSec: 9 * 3600,
      shiftEndSec: 17 * 3600,
      customGraceMins: 15
    });

    records.push({
      employeeId: empId,
      employeeName: empName,
      designation,
      unitName: unit,
      date: dateStr,
      shiftLabel: '९ ते ५.००',
      shiftStart: '09:00',
      shiftEnd: '17:00',
      inPunch,
      outPunch,
      durationHours,
      status: 'VALID_DUAL',
      isLate: evalResult.isLate,
      isEarlyOut: evalResult.isEarlyOut,
      isSecondHalf: evalResult.isSecondHalf,
      lateByMinutes: evalResult.lateByMinutes,
      inPunchColor: evalResult.inPunchColor,
      outPunchColor: evalResult.outPunchColor,
      cellColor: evalResult.cellColor,
      badgeText: evalResult.badgeText,
      morningCutoff: evalResult.morningCutoff,
      midShiftCutoff: evalResult.midShiftCutoff,
      isOvertime: durationHours > 10,
      syncedAt: new Date().toISOString()
    });
  }

  return records;
}

/**
 * Pulls rows from the external MS SQL View and stores them in our MongoDB (`attendance_records`)
 */
async function syncFromMssqlView(monthPrefix = null) {
  const viewName = process.env.MSSQL_ATTENDANCE_VIEW || 'vw_EmployeeAttendancePunches';
  let pool;

  try {
    if (!sql) {
      throw new Error('mssql driver not available in environment');
    }
    const config = getSqlConfig();
    pool = await sql.connect(config);
    let query = `SELECT * FROM ${viewName}`;
    const request = pool.request();

    if (monthPrefix && /^\d{4}-\d{2}$/.test(monthPrefix)) {
      query += ` WHERE CONVERT(varchar(7), PunchDate, 126) = @monthPrefix`;
      request.input('monthPrefix', sql.VarChar(7), monthPrefix);
    }

    const result = await request.query(query);
    const rawRows = result.recordset || [];
    const normalizedDocs = rawRows.map(normalizeViewRow).filter(Boolean);

    await saveAttendanceRecordsToLocalDb(normalizedDocs);

    return {
      success: true,
      fetchedFromMssql: rawRows.length,
      storedInMongo: normalizedDocs.length,
      syncedAt: new Date().toISOString()
    };
  } catch (err) {
    console.warn('[ATTENDANCE_DB] MS SQL Server connection notice:', err.message);

    // Fallback while external MS SQL Server is disconnected (uses local raw biometric punch file)
    let rawPunchFile = path.join(DATA_DIR, 'attendance_records_raw.json');
    if (!fs.existsSync(rawPunchFile)) {
      rawPunchFile = 'c:/Users/Administrator/Desktop/attendance_records.md';
    }

    if (fs.existsSync(rawPunchFile)) {
      try {
        const rawImported = await syncFromRawFile(rawPunchFile, monthPrefix);
        if (rawImported && rawImported.count > 0) {
          return {
            success: true,
            notice: `MS SQL offline; synchronized ${rawImported.count} records from local biometric data file (${path.basename(rawPunchFile)}).`,
            storedInMongo: rawImported.count,
            syncedAt: new Date().toISOString()
          };
        }
      } catch (importErr) {
        console.warn('[ATTENDANCE_DB] Failed to load local raw biometric data:', importErr.message);
      }
    }

    // Return status if MS SQL connection failed and no raw file
    let existing = [];
    if (fs.existsSync(FALLBACK_FILE)) {
      try { existing = JSON.parse(fs.readFileSync(FALLBACK_FILE, 'utf8')); } catch (e) {}
    }

    return {
      success: false,
      warning: `External MS SQL Server not reachable (${err.message}). No live records synced.`,
      storedInMongo: existing.length,
      syncedAt: new Date().toISOString()
    };
  } finally {
    if (pool) {
      await pool.close().catch(() => {});
    }
  }
}

/**
 * Synchronizes attendance records from local biometric punch file (used when MS SQL is offline)
 */
async function syncFromRawFile(rawFilePath, monthPrefix = '2026-10') {
  if (!fs.existsSync(rawFilePath)) return { count: 0 };
  const rawData = JSON.parse(fs.readFileSync(rawFilePath, 'utf8'));

  const usersFile = path.join(DATA_DIR, 'users.json');
  const userMap = new Map();
  if (fs.existsSync(usersFile)) {
    try {
      const users = JSON.parse(fs.readFileSync(usersFile, 'utf8'));
      users.forEach(u => {
        const key = String(u.employeeId || u.username);
        userMap.set(key, u);
      });
    } catch (e) {}
  }

  const targetMonth = monthPrefix && /^\d{4}-\d{2}$/.test(monthPrefix) ? monthPrefix : '2026-10';
  const [yStr, mStr] = targetMonth.split('-');
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);
  const daysInMonth = new Date(year, month, 0).getDate();

  const normalizedDocs = [];
  const now = new Date().toISOString();

  for (const item of rawData) {
    const uidStr = String(item.UserID).trim();
    const userInfo = userMap.get(uidStr) || {};
    const empName = userInfo.displayName || `Employee ${uidStr}`;
    const designation = userInfo.department || 'Staff';
    const unitName = 'Sakharale Unit 1';

    const punchesByDate = {};
    for (const dtStr of item.AttDateTime || []) {
      const parts = dtStr.trim().split(' ');
      if (parts.length >= 2) {
        const [m, d, y] = parts[0].split('-');
        const dateStr = `${y}-${m}-${d}`;
        if (dateStr.startsWith(targetMonth)) {
          if (!punchesByDate[dateStr]) punchesByDate[dateStr] = [];
          punchesByDate[dateStr].push(parts[1]);
        }
      }
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dayStr = String(day).padStart(2, '0');
      const dateStr = `${targetMonth}-${dayStr}`;
      const punches = punchesByDate[dateStr] || [];
      punches.sort();

      const dayOfWeek = new Date(dateStr).getDay();

      if (punches.length === 0) {
        if (dayOfWeek === 0) {
          normalizedDocs.push({
            employeeId: uidStr,
            employeeName: empName,
            designation,
            unitName,
            date: dateStr,
            shiftLabel: '९ ते ५.०० (Sunday Off)',
            shiftStart: '09:00',
            shiftEnd: '17:00',
            inPunch: null,
            outPunch: null,
            durationHours: 0,
            status: 'ABSENT',
            isLate: false,
            isEarlyOut: false,
            isSecondHalf: false,
            lateByMinutes: 0,
            inPunchColor: 'GRAY',
            outPunchColor: 'GRAY',
            cellColor: 'BLUE_OFF',
            badgeText: 'Sunday Off',
            morningCutoff: '09:15',
            midShiftCutoff: '13:00',
            isOvertime: false,
            syncedAt: now
          });
        } else {
          normalizedDocs.push({
            employeeId: uidStr,
            employeeName: empName,
            designation,
            unitName,
            date: dateStr,
            shiftLabel: '९ ते ५.००',
            shiftStart: '09:00',
            shiftEnd: '17:00',
            inPunch: null,
            outPunch: null,
            durationHours: 0,
            status: 'ABSENT',
            isLate: false,
            isEarlyOut: false,
            isSecondHalf: false,
            lateByMinutes: 0,
            inPunchColor: 'GRAY',
            outPunchColor: 'GRAY',
            cellColor: 'RED_ABSENT',
            badgeText: 'Absent',
            morningCutoff: '09:15',
            midShiftCutoff: '13:00',
            isOvertime: false,
            syncedAt: now
          });
        }
      } else {
        const inPunch = punches[0];
        const outPunch = punches.length > 1 ? punches[punches.length - 1] : null;

        const doc = normalizeViewRow({
          EmployeeId: uidStr,
          EmployeeName: empName,
          Designation: designation,
          UnitName: unitName,
          PunchDate: dateStr,
          InPunch: inPunch,
          OutPunch: outPunch,
          ShiftLabel: '९ ते ५.००',
          ShiftStartTime: '09:00:00',
          ShiftEndTime: '17:00:00',
          GraceMinutes: 15
        });

        if (doc) normalizedDocs.push(doc);
      }
    }
  }

  if (normalizedDocs.length > 0) {
    await saveAttendanceRecordsToLocalDb(normalizedDocs);
  }
  return { count: normalizedDocs.length };
}

/**
 * Upserts normalized attendance records into our MongoDB + local JSON fallback
 */
async function saveAttendanceRecordsToLocalDb(docs) {
  if (!docs || docs.length === 0) return;

  // 1. Try MongoDB
  try {
    const db = await mongoDb.getDb();
    const col = db.collection('attendance_records');
    await col.createIndex({ employeeId: 1, date: 1 }, { unique: true }).catch(() => {});

    const ops = docs.map((doc) => ({
      updateOne: {
        filter: { employeeId: doc.employeeId, date: doc.date },
        update: { $set: doc },
        upsert: true
      }
    }));

    if (ops.length > 0) {
      await col.bulkWrite(ops, { ordered: false });
    }
  } catch (err) {
    // MongoDB offline: silently fall through to JSON file fallback
  }

  // 2. Always persist to JSON fallback file
  try {
    let existing = [];
    if (fs.existsSync(FALLBACK_FILE)) {
      try { existing = JSON.parse(fs.readFileSync(FALLBACK_FILE, 'utf8')); } catch (e) {}
    }
    const map = new Map(existing.map(item => [`${item.employeeId}_${item.date}`, item]));
    docs.forEach(d => map.set(`${d.employeeId}_${d.date}`, d));
    fs.writeFileSync(FALLBACK_FILE, JSON.stringify(Array.from(map.values()), null, 2), 'utf8');
  } catch (e) {
    console.error('[ATTENDANCE_DB] Error writing JSON fallback:', e.message);
  }
}

/**
 * Fetches ONLY the logged-in user's attendance records for the requested month
 */
async function getUserMonthlyCalendar(employeeId, monthPrefix) {
  const empKey = String(employeeId).trim();
  let records = [];

  // 1. Try MongoDB
  try {
    const db = await mongoDb.getDb();
    records = await db.collection('attendance_records')
      .find({
        employeeId: empKey,
        date: { $regex: `^${monthPrefix}` }
      })
      .sort({ date: 1 })
      .project({ _id: 0 })
      .toArray();
  } catch (err) {
    // Mongo unavailable, fallback to file
  }

  // 2. Try JSON Fallback file
  if (!records.length && fs.existsSync(FALLBACK_FILE)) {
    try {
      const all = JSON.parse(fs.readFileSync(FALLBACK_FILE, 'utf8'));
      records = all
        .filter(r => String(r.employeeId) === empKey && String(r.date).startsWith(monthPrefix))
        .sort((a, b) => a.date.localeCompare(b.date));
    } catch (e) {}
  }

  // If no records exist yet for this user/month, return empty array (zero fake data)
  if (!records.length) {
    records = [];
  }

  const totalDaysLogged = records.length;
  const presentDays = records.filter(r => r.status !== 'ABSENT').length;
  const validDualDays = records.filter(r => r.status === 'VALID_DUAL').length;
  const lateDays = records.filter(r => r.isLate).length;
  const singlePunchDays = records.filter(r => r.status === 'SINGLE_PUNCH_ERROR').length;
  const totalHours = Number(records.reduce((s, r) => s + (r.durationHours || 0), 0).toFixed(2));

  const firstRec = records.find(r => r.employeeName) || records[0] || {};
  let employeeName = firstRec.employeeName || null;
  let designation = firstRec.designation || null;
  let unitName = firstRec.unitName || null;

  if (!employeeName) {
    const USERS_FILE = path.join(DATA_DIR, 'users.json');
    if (fs.existsSync(USERS_FILE)) {
      try {
        const users = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
        const u = users.find(x => String(x.employeeId || x.username) === empKey);
        if (u) {
          employeeName = u.displayName || u.username;
          designation = u.department || null;
          unitName = 'Sakharale Unit 1';
        }
      } catch (e) {}
    }
  }

  return {
    employeeId: empKey,
    employeeName,
    designation,
    unitName,
    month: monthPrefix,
    summary: {
      totalDaysLogged,
      presentDays,
      validDualDays,
      lateDays,
      singlePunchDays,
      totalHours,
      avgHours: validDualDays > 0 ? Number((totalHours / validDualDays).toFixed(2)) : 0
    },
    records
  };
}

/**
 * Resolves the list of authorized employee IDs an HOD or user can monitor.
 * Returns null for SuperAdmin (unrestricted global access).
 * Returns array of employee IDs for HOD (self + assigned employees).
 * Returns array of single ID for Employee (self only).
 */
function getAssignedEmployeeIdsForUser(user) {
  if (!user) return [];
  if (user.role === 'superadmin') return null; // Unrestricted access

  const selfId = String(user.employeeId || user.username || '').trim();

  // Regular Employee: Strictly own ID
  if (user.role !== 'admin') {
    return selfId ? [selfId] : [];
  }

  // HOD (admin): Department-level administrator
  const allowed = new Set();
  if (selfId) allowed.add(selfId);

  // 1. Direct explicit assignedEmployeeIds on user object
  if (Array.isArray(user.assignedEmployeeIds)) {
    user.assignedEmployeeIds.forEach(id => {
      if (id) allowed.add(String(id).trim());
    });
  }

  // 2. Scan users file / database for employees reporting to this HOD or in same managed department
  const USERS_FILE = path.join(DATA_DIR, 'users.json');
  if (fs.existsSync(USERS_FILE)) {
    try {
      const allUsers = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
      const hodUserMatch = allUsers.find(
        u => String(u.username) === selfId || String(u.employeeId) === selfId
      );

      // Merge assignedEmployeeIds from file if not already on session user
      if (hodUserMatch && Array.isArray(hodUserMatch.assignedEmployeeIds)) {
        hodUserMatch.assignedEmployeeIds.forEach(id => {
          if (id) allowed.add(String(id).trim());
        });
      }

      const hodDept = (user.department || hodUserMatch?.department || '').trim().toLowerCase();
      const managedDepts = Array.isArray(user.managedDepartments)
        ? user.managedDepartments.map(d => String(d).trim().toLowerCase())
        : (hodDept ? [hodDept] : []);

      allUsers.forEach(u => {
        const uEmpId = String(u.employeeId || u.username || '').trim();
        if (!uEmpId) return;

        // Matches if employee has hodId / reportingTo pointing to this HOD
        const rTo = String(u.hodId || u.reportingTo || u.managerId || '').trim();
        if (rTo && (rTo === selfId || rTo === String(user.username))) {
          allowed.add(uEmpId);
        }

        // Matches if employee's department matches HOD's department (when managedDepts configured)
        if (u.role === 'user' && u.department && managedDepts.length > 0) {
          if (managedDepts.includes(String(u.department).trim().toLowerCase())) {
            allowed.add(uEmpId);
          }
        }
      });
    } catch (e) {
      console.warn('[ATTENDANCE_ACCESS] Warning reading users for HOD assignments:', e.message);
    }
  }

  return Array.from(allowed);
}

/**
 * Checks if a user is authorized to view or manage attendance for a target employee ID
 */
function isUserAuthorizedForEmployee(user, targetEmployeeId) {
  if (!user || !targetEmployeeId) return false;
  if (user.role === 'superadmin') return true;

  const targetKey = String(targetEmployeeId).trim();
  const allowed = getAssignedEmployeeIdsForUser(user);
  if (allowed === null) return true; // SuperAdmin

  return allowed.includes(targetKey);
}

/**
 * Fetches all distinct employees present in the attendance records and portal users.
 * When allowedEmpIds is supplied (for HOD), results are strictly scoped to assigned employees.
 */
async function getAttendanceEmployees(allowedEmpIds = null) {
  const empMap = new Map();
  const unitSet = new Set();
  const isRestricted = Array.isArray(allowedEmpIds);
  const allowedSet = isRestricted ? new Set(allowedEmpIds.map(String)) : null;

  // 1. Try MongoDB
  try {
    const db = await mongoDb.getDb();
    const rows = await db.collection('attendance_records')
      .aggregate([
        {
          $group: {
            _id: '$employeeId',
            employeeName: { $first: '$employeeName' },
            designation: { $first: '$designation' },
            unitName: { $first: '$unitName' }
          }
        }
      ]).toArray();
    rows.forEach(r => {
      if (r._id) {
        if (r.unitName) unitSet.add(r.unitName);
        empMap.set(String(r._id), {
          employeeId: String(r._id),
          employeeName: r.employeeName || String(r._id),
          designation: r.designation || '',
          unitName: r.unitName || ''
        });
      }
    });
  } catch (err) {}

  // 2. Try Fallback file
  if (fs.existsSync(FALLBACK_FILE)) {
    try {
      const all = JSON.parse(fs.readFileSync(FALLBACK_FILE, 'utf8'));
      all.forEach(r => {
        if (r.unitName) unitSet.add(r.unitName);
        if (r.employeeId && !empMap.has(String(r.employeeId))) {
          empMap.set(String(r.employeeId), {
            employeeId: String(r.employeeId),
            employeeName: r.employeeName || String(r.employeeId),
            designation: r.designation || '',
            unitName: r.unitName || ''
          });
        }
      });
    } catch (e) {}
  }

  // 3. Merge users from users.json so SuperAdmin can select any registered user
  const USERS_FILE = path.join(DATA_DIR, 'users.json');
  if (fs.existsSync(USERS_FILE)) {
    try {
      const users = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
      users.forEach(u => {
        const empCode = String(u.employeeId || u.username).trim();
        if (empCode && !empMap.has(empCode)) {
          if (u.unitName || u.factoryUnit) unitSet.add(u.unitName || u.factoryUnit);
          empMap.set(empCode, {
            employeeId: empCode,
            employeeName: u.displayName || u.username,
            designation: u.department || '',
            unitName: u.unitName || u.factoryUnit || ''
          });
        }
      });
    } catch (e) {}
  }

  let result = Array.from(empMap.values());
  if (allowedSet) {
    result = result.filter(e => allowedSet.has(String(e.employeeId)));
  }
  result.sort((a, b) => a.employeeId.localeCompare(b.employeeId));
  result.units = Array.from(unitSet).filter(Boolean).sort();
  return result;
}

/**
 * SuperAdmin & HOD: Consolidates employees' attendance records for an entire month,
 * grouped by unit, with 6-day chunking support and dynamic shift evaluations.
 * If allowedEmpIds is provided (for an HOD), report contains ONLY assigned employees.
 */
async function getAllUsersMonthlyReport(monthPrefix, unitFilter = '', allowedEmpIds = null) {
  let allRecords = [];
  const isRestricted = Array.isArray(allowedEmpIds);
  const allowedSet = isRestricted ? new Set(allowedEmpIds.map(String)) : null;

  // 1. Try MongoDB
  try {
    const db = await mongoDb.getDb();
    const query = { date: { $regex: `^${monthPrefix}` } };
    if (allowedSet) {
      query.employeeId = { $in: Array.from(allowedSet) };
    }
    allRecords = await db.collection('attendance_records')
      .find(query)
      .sort({ employeeId: 1, date: 1 })
      .project({ _id: 0 })
      .toArray();
  } catch (err) {}

  // 2. Fallback File
  if (!allRecords.length && fs.existsSync(FALLBACK_FILE)) {
    try {
      const all = JSON.parse(fs.readFileSync(FALLBACK_FILE, 'utf8'));
      allRecords = all.filter(r => String(r.date).startsWith(monthPrefix));
    } catch (e) {}
  }

  // Filter by allowedEmpIds if restricted (HOD scope)
  if (allowedSet) {
    allRecords = allRecords.filter(r => allowedSet.has(String(r.employeeId)));
  }

  // Filter by Unit if specified
  if (unitFilter && unitFilter !== 'ALL') {
    allRecords = allRecords.filter(r =>
      r.unitName && r.unitName.toLowerCase().includes(unitFilter.toLowerCase())
    );
  }

  // Generate all calendar dates for this month YYYY-MM
  const [year, mon] = monthPrefix.split('-').map(Number);
  const daysInMonth = new Date(year, mon, 0).getDate();
  const dates = [];
  for (let d = 1; d <= daysInMonth; d++) {
    dates.push(`${monthPrefix}-${String(d).padStart(2, '0')}`);
  }

  // Collect distinct units dynamically from all records
  const foundUnits = new Set();
  allRecords.forEach(r => {
    if (r.unitName && String(r.unitName).trim()) {
      foundUnits.add(String(r.unitName).trim());
    }
  });

  // Group records by Employee
  const empGroup = new Map();
  allRecords.forEach(r => {
    const empId = String(r.employeeId);
    if (!empGroup.has(empId)) {
      empGroup.set(empId, {
        employeeId: empId,
        employeeName: r.employeeName || `Employee ${empId}`,
        designation: r.designation || '',
        unitName: r.unitName || '',
        shiftLabel: r.shiftLabel || '९ ते ५.००',
        logsByDate: {},
        records: []
      });
    }
    const emp = empGroup.get(empId);
    emp.logsByDate[r.date] = r;
    emp.records.push(r);
  });

  const employees = Array.from(empGroup.values()).map(emp => {
    const presentDays = emp.records.filter(r => r.status !== 'ABSENT').length;
    const validDualDays = emp.records.filter(r => r.status === 'VALID_DUAL').length;
    const lateDays = emp.records.filter(r => r.isLate).length;
    const singlePunchDays = emp.records.filter(r => r.status === 'SINGLE_PUNCH_ERROR').length;
    const totalHours = Number(emp.records.reduce((s, r) => s + (r.durationHours || 0), 0).toFixed(2));

    return {
      employeeId: emp.employeeId,
      employeeName: emp.employeeName,
      designation: emp.designation,
      unitName: emp.unitName,
      shiftLabel: emp.shiftLabel,
      logsByDate: emp.logsByDate,
      summary: {
        presentDays,
        validDualDays,
        lateDays,
        singlePunchDays,
        totalHours,
        avgHours: validDualDays > 0 ? Number((totalHours / validDualDays).toFixed(2)) : 0
      }
    };
  }).sort((a, b) => a.employeeName.localeCompare(b.employeeName));

  return {
    month: monthPrefix,
    unitFilter: unitFilter || 'ALL',
    dates,
    units: Array.from(foundUnits),
    totalEmployees: employees.length,
    employees
  };
}

/**
 * Scans available months with attendance records
 */
async function getAvailableAttendanceMonths() {
  const months = new Set();
  try {
    const db = await mongoDb.getDb();
    const rows = await db.collection('attendance_records')
      .aggregate([
        {
          $project: {
            month: { $substrCP: ['$date', 0, 7] }
          }
        },
        {
          $group: {
            _id: '$month'
          }
        },
        { $sort: { _id: -1 } }
      ]).toArray();
    rows.forEach(r => {
      if (r._id && /^\d{4}-\d{2}$/.test(r._id)) {
        months.add(r._id);
      }
    });
  } catch (err) {}

  if (fs.existsSync(FALLBACK_FILE)) {
    try {
      const all = JSON.parse(fs.readFileSync(FALLBACK_FILE, 'utf8'));
      all.forEach(r => {
        if (r.date && typeof r.date === 'string' && /^\d{4}-\d{2}/.test(r.date)) {
          months.add(r.date.slice(0, 7));
        }
      });
    } catch (e) {}
  }

  const sorted = Array.from(months).sort().reverse();
  return sorted;
}

module.exports = {
  syncFromMssqlView,
  saveAttendanceRecordsToLocalDb,
  getUserMonthlyCalendar,
  getAllUsersMonthlyReport,
  getAttendanceEmployees,
  getAvailableAttendanceMonths,
  getAssignedEmployeeIdsForUser,
  isUserAuthorizedForEmployee,
  normalizeViewRow,
  parseDynamicShift,
  generateSeedRecords
};
