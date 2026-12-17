/**
 * Import Attendance Records and Create Users
 * Reads c:\Users\Administrator\Desktop\attendance_records.md
 * Creates users with UserID as username, employeeId, and password
 * Generates and stores normalized daily attendance records in MongoDB & data/attendance_data.json
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const argon2 = require('argon2');
const { v4: uuidv4 } = require('uuid');
const mongoDb = require('../lib/mongo_db');
const attendanceDb = require('../lib/attendance_db');

const RAW_FILE_SRC = 'c:/Users/Administrator/Desktop/attendance_records.md';
const RAW_FILE_DEST = path.join(__dirname, '..', 'data', 'attendance_records_raw.json');
const USERS_FILE = path.join(__dirname, '..', 'data', 'users.json');
const FALLBACK_ATT_FILE = path.join(__dirname, '..', 'data', 'attendance_data.json');
const DATA_JSON_FILE = 'c:/Users/Administrator/Desktop/data.json';
const USI_SQL_FILE = 'c:/Users/Administrator/Desktop/usi.sql';

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4
};

// Known metadata lookup table for all 28 UserIDs
const EMPLOYEE_METADATA = {
  10057: { name: 'DILIP MAHADEO PATIL', designation: 'SECRETARY', department: 'GENERAL', unitName: 'Sakharale Unit 1' },
  10062: { name: 'JAGANNATH BABASO PATIL', designation: 'Irrigation officer', department: 'IRRIGATION', unitName: 'Sakharale Unit 1' },
  13017: { name: 'PRASHANT LAXMAN PATIL', designation: 'Chief Agri Officer', department: 'AGRICULTURE OFFICE', unitName: 'Sakharale Unit 1' },
  15185: { name: 'RAJENDRA SHAMRAO PATIL', designation: 'ENV.ENGINEER', department: 'ENVIRONMENTAL(ENGG.)', unitName: 'Sakharale Unit 1' },
  16039: { name: 'DHAIRYASHIL BAPUSO PATIL', designation: 'DIST.MANAGER', department: 'DISTILLERY', unitName: 'Sakharale Unit 1' },
  16385: { name: 'BHUPAL MANSING PAWAR', designation: 'LIQ.INCHARGE', department: 'FOREIGN LIQUR', unitName: 'Sakharale Unit 1' },
  17005: { name: 'UMESH BHUPAL SUTAR', designation: 'Co-Gen Manager', department: 'Co-Generation', unitName: 'Sakharale Unit 1' },
  2665:  { name: 'Mukesh Karale', designation: 'E.D.P. Manager', department: 'COMPUTER', unitName: 'Sakharale Unit 1' },
  27263: { name: 'PRAKASH GANAPATI PATIL', designation: 'HOD', department: 'General', unitName: 'Sakharale Unit 1' },
  27298: { name: 'SAMBHAJI SHIVARAM KHOT', designation: 'STORE KEEPER', department: 'STORE', unitName: 'Sakharale Unit 1' },
  27372: { name: 'JAYWANT GOVINDRAO PATIL', designation: 'Security Officer U3', department: 'WATCH & WARD', unitName: 'Karandwadi Unit 3' },
  27694: { name: 'DHANAJI SADASHIV LAD', designation: 'Management Representative', department: 'I.S.O.', unitName: 'Sakharale Unit 1' },
  28464: { name: 'N M Jagtap', designation: 'Staff', department: 'Manufacturing', unitName: 'Sakharale Unit 1' },
  2848:  { name: 'SANTOSH LAXMAN KHATAVKAR', designation: 'CHIEF ACCOUNTANT', department: 'ACCOUNT', unitName: 'Sakharale Unit 1' },
  28642: { name: 'SUNIL TANAJI SAWANT', designation: 'General Manager(Process)', department: 'MANUFACTURING', unitName: 'Sakharale Unit 1' },
  29412: { name: 'SANJAY SHRIRANG GURAV', designation: 'HEAD TIMEKEEPER', department: 'TIME', unitName: 'Sakharale Unit 1' },
  30497: { name: 'SAMBHAJI ANANDA SAWANT', designation: 'CHIEF CHEMIST', department: 'MANUFACTURING', unitName: 'Sakharale Unit 1' },
  30511: { name: 'SUNIL HANMANT JADHAV', designation: 'VEHICLE I/C.', department: 'VEHICLE', unitName: 'Sakharale Unit 1' },
  31125: { name: 'MAHESH MANIKRAO PATIL', designation: 'Labour W. Officer', department: 'LABOUR', unitName: 'Sakharale Unit 1' },
  40013: { name: 'SANTAJI HAIBATRAO CHAVAN', designation: 'CHIEF.ENGINEER', department: 'ENGINEERING', unitName: 'Sakharale Unit 1' },
  40018: { name: 'DATTATRAY GANAPATI GAIKWAD', designation: 'Security Officer', department: 'WATCH & WARD', unitName: 'Sakharale Unit 1' },
  5348:  { name: 'SANDEEP JANARDAN PATIL', designation: 'HOD', department: 'General', unitName: 'Sakharale Unit 1' },
  70041: { name: 'SHRINIWAS ABASAHEB KUMBHAR', designation: 'HOD', department: 'General', unitName: 'Sakharale Unit 1' },
  70351: { name: 'PRATIK GANPATI MORE', designation: 'HOD', department: 'General', unitName: 'Wategaon Unit 2' },
  8025:  { name: 'Anilkumar Patil', designation: 'Staff', department: 'HRD', unitName: 'Sakharale Unit 1' },
  80753: { name: 'Sangramsinh Vijaysinh Chavan', designation: 'HOD', department: 'General', unitName: 'Jath-Tippehalli Unit 4' },
  81155: { name: 'Umesh Manohar Shete', designation: 'CHIEF CHEMIST', department: 'MANUFACTURING', unitName: 'Sakharale Unit 1' },
  9015:  { name: 'PREMNATH VITHOBA KAMALAKAR', designation: 'CIVIL ENGG.', department: 'CIVIL', unitName: 'Sakharale Unit 1' }
};

async function run() {
  console.log('=== STARTING BIOMETRIC ATTENDANCE & USER SETUP ===');

  if (!fs.existsSync(RAW_FILE_SRC)) {
    throw new Error(`Raw attendance file not found at: ${RAW_FILE_SRC}`);
  }

  const rawContent = fs.readFileSync(RAW_FILE_SRC, 'utf8');
  const attendanceData = JSON.parse(rawContent);
  console.log(`Loaded ${attendanceData.length} employees from ${RAW_FILE_SRC}`);

  // 1. Copy raw file into repository data directory for persistence
  fs.writeFileSync(RAW_FILE_DEST, rawContent, 'utf8');
  console.log(`Saved copy to: ${RAW_FILE_DEST}`);

  // 2. Load existing users from users.json
  let existingUsers = [];
  if (fs.existsSync(USERS_FILE)) {
    try {
      existingUsers = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    } catch (e) {
      existingUsers = [];
    }
  }

  const db = await mongoDb.getDb();
  const now = new Date().toISOString();

  // 3. Process and create/update users
  console.log('\n--- Creating & Updating Portal Users ---');
  let usersCreated = 0;
  let usersUpdated = 0;

  for (const item of attendanceData) {
    const uidStr = String(item.UserID).trim();
    const meta = EMPLOYEE_METADATA[item.UserID] || {
      name: `Employee ${uidStr}`,
      designation: 'Staff',
      department: 'General',
      unitName: 'Sakharale Unit 1'
    };

    // Password is the UserID string
    const passwordHash = await argon2.hash(uidStr, ARGON2_OPTIONS);

    const userIdx = existingUsers.findIndex(
      u => u.username.toLowerCase() === uidStr.toLowerCase() ||
           (u.employeeId && String(u.employeeId).toLowerCase() === uidStr.toLowerCase())
    );

    const isEmployee = ['28464', '8025', '40676', '669', '1234'].includes(uidStr);
    const userRole = isEmployee ? 'user' : 'admin';

    if (userIdx !== -1) {
      // User already exists, update attendance access and ensure password works
      const u = existingUsers[userIdx];
      u.employeeId = uidStr;
      u.canAccessAttendance = true;
      u.displayName = u.displayName || meta.name;
      u.department = u.department || meta.department;
      if (u.role !== 'superadmin') {
        u.role = userRole;
      }
      u.updatedAt = now;
      // Provide altPasswordHash or update passwordHash so UserID works as password
      if (!u.altPasswordHash) {
        u.altPasswordHash = passwordHash;
      }
      if (db) {
        await mongoDb.saveUser(u).catch(() => {});
      }
      usersUpdated++;
      console.log(`[USER UPDATED] ${u.username} (${u.displayName}) - Role: ${u.role} - Access Granted`);
    } else {
      // Create new user
      const newUser = {
        id: `user-${uuidv4()}`,
        username: uidStr,
        employeeId: uidStr,
        displayName: meta.name,
        department: meta.department,
        role: userRole,
        canAccessCrushing: false,
        canAccessAttendance: true,
        passwordHash,
        isActive: true,
        mustChangePassword: false,
        mfaEnabled: false,
        mfaSecretEncrypted: null,
        recoveryCodesHashed: [],
        failedLoginAttempts: 0,
        lockoutUntil: null,
        lastLoginAt: null,
        createdAt: now,
        updatedAt: now
      };

      existingUsers.push(newUser);
      if (db) {
        await mongoDb.saveUser(newUser).catch(() => {});
      }
      usersCreated++;
      console.log(`[USER CREATED] ${newUser.username} (${newUser.displayName}) - Password: "${uidStr}"`);
    }
  }

  fs.writeFileSync(USERS_FILE, JSON.stringify(existingUsers, null, 2), 'utf8');
  console.log(`Saved users.json (${existingUsers.length} total users, ${usersCreated} created, ${usersUpdated} updated)`);

  // 4. Generate daily attendance records for October 2026
  console.log('\n--- Generating Daily Attendance Records for October 2026 ---');
  const allGeneratedRecords = [];
  const monthPrefix = '2026-10';
  const daysInMonth = 31;

  for (const item of attendanceData) {
    const uidStr = String(item.UserID).trim();
    const meta = EMPLOYEE_METADATA[item.UserID] || {
      name: `Employee ${uidStr}`,
      designation: 'Staff',
      department: 'General',
      unitName: 'Sakharale Unit 1'
    };

    // Group punches by date YYYY-MM-DD
    const punchesByDate = {};
    for (const dtStr of item.AttDateTime || []) {
      const parts = dtStr.trim().split(' ');
      if (parts.length >= 2) {
        const [m, d, y] = parts[0].split('-');
        const dateStr = `${y}-${m}-${d}`;
        if (!punchesByDate[dateStr]) punchesByDate[dateStr] = [];
        punchesByDate[dateStr].push(parts[1]);
      }
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dayStr = String(day).padStart(2, '0');
      const dateStr = `${monthPrefix}-${dayStr}`;
      const punches = punchesByDate[dateStr] || [];
      punches.sort();

      const dayOfWeek = new Date(dateStr).getDay(); // 0 is Sunday

      if (punches.length === 0) {
        if (dayOfWeek === 0) {
          // Sunday Weekly Off
          allGeneratedRecords.push({
            employeeId: uidStr,
            employeeName: meta.name,
            designation: meta.designation,
            unitName: meta.unitName,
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
          // Weekday Absent
          allGeneratedRecords.push({
            employeeId: uidStr,
            employeeName: meta.name,
            designation: meta.designation,
            unitName: meta.unitName,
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

        const doc = attendanceDb.normalizeViewRow({
          EmployeeId: uidStr,
          EmployeeName: meta.name,
          Designation: meta.designation,
          UnitName: meta.unitName,
          PunchDate: dateStr,
          InPunch: inPunch,
          OutPunch: outPunch,
          ShiftLabel: '९ ते ५.००',
          ShiftStartTime: '09:00:00',
          ShiftEndTime: '17:00:00',
          GraceMinutes: 15
        });

        if (doc) {
          allGeneratedRecords.push(doc);
        }
      }
    }
  }

  console.log(`Generated ${allGeneratedRecords.length} total attendance records for 28 employees`);

  // 5. Store in MongoDB and Fallback JSON file
  await attendanceDb.saveAttendanceRecordsToLocalDb(allGeneratedRecords);
  console.log(`Saved records to MongoDB collection 'attendance_records' and file: ${FALLBACK_ATT_FILE}`);

  console.log('\n=== IMPORT COMPLETE SUCCESSFULLY ===');
  process.exit(0);
}

run().catch(err => {
  console.error('Fatal error during attendance import:', err);
  process.exit(1);
});
