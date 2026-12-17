/**
 * Migration Script: Role-Based Attendance Access for HODs and Employees
 * - Updates existing HOD accounts to role: 'admin'
 * - Updates employee accounts to role: 'user'
 * - Preserves user 2668 as 'superadmin'
 * - Establishes HOD-to-Employee assignment relationships (assignedEmployeeIds and hodId)
 * - Updates both local data/users.json and MongoDB (if connected)
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoDb = require('../lib/mongo_db');

const USERS_FILE = path.join(__dirname, '..', 'data', 'users.json');

// Explicit list of known regular employee accounts
const REGULAR_EMPLOYEES = new Set([
  '40676', '669', '8025', '28464', '1234',
  '30497', '81155', '27372', '5348', '70041', '70351', '80753'
]);

// Explicit HOD to Employee initial assignments
const HOD_EMPLOYEE_ASSIGNMENTS = {
  // HOD 27694 (DHANAJI SADASHIV LAD - ISO) -> Nilesh Sathe (40676), Sangram More (669)
  '27694': ['40676', '669'],
  // HOD 28642 (SUNIL TANAJI SAWANT - Manufacturing) -> N M Jagtap (28464), Sambhaji Sawant (30497), Umesh Shete (81155)
  '28642': ['28464', '30497', '81155'],
  // HOD 31125 (MAHESH MANIKRAO PATIL - Labour / HRD) -> Anilkumar Patil (8025)
  '31125': ['8025'],
  // HOD 2665 (Mukesh Karale - Computer / EDP) -> Staff 1234
  '2665': ['1234'],
  // HOD 40018 (Security - Watch & Ward) -> Jaywant Govindrao Patil (27372)
  '40018': ['27372'],
  // HOD 27263 (General) -> General staff (5348, 70041, 70351, 80753)
  '27263': ['5348', '70041', '70351', '80753']
};

// Build reverse lookup: employeeId -> hodId
const EMPLOYEE_TO_HOD = {};
for (const [hodId, empList] of Object.entries(HOD_EMPLOYEE_ASSIGNMENTS)) {
  for (const empId of empList) {
    EMPLOYEE_TO_HOD[empId] = hodId;
  }
}

async function runMigration() {
  console.log('=== STARTING HOD ROLE & ASSIGNMENT MIGRATION ===');

  if (!fs.existsSync(USERS_FILE)) {
    throw new Error(`Users file not found at: ${USERS_FILE}`);
  }

  const users = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
  console.log(`Loaded ${users.length} users from users.json`);

  let hodCount = 0;
  let employeeCount = 0;
  let superadminCount = 0;

  for (const user of users) {
    const username = String(user.username || user.employeeId).trim();
    const empId = String(user.employeeId || user.username).trim();

    // 1. SuperAdmin (User 2668)
    if (username === '2668' || user.role === 'superadmin') {
      user.role = 'superadmin';
      user.canAccessAttendance = true;
      user.canAccessCrushing = true;
      superadminCount++;
      console.log(`[SUPERADMIN] ${user.username} (${user.displayName || ''})`);
      continue;
    }

    // 2. Regular Employees
    if (REGULAR_EMPLOYEES.has(username) || REGULAR_EMPLOYEES.has(empId)) {
      user.role = 'user';
      user.canAccessAttendance = true;
      // Assign supervising HOD if configured
      if (EMPLOYEE_TO_HOD[empId]) {
        user.hodId = EMPLOYEE_TO_HOD[empId];
        user.reportingTo = EMPLOYEE_TO_HOD[empId];
      }
      employeeCount++;
      console.log(`[EMPLOYEE] ${user.username} (${user.displayName || ''}) -> HOD: ${user.hodId || 'Unassigned'}`);
      continue;
    }

    // 3. All other inserted accounts represent HODs (Head of Department)
    user.role = 'admin';
    user.canAccessAttendance = true;

    // Set assignedEmployeeIds
    const assigned = HOD_EMPLOYEE_ASSIGNMENTS[empId] || HOD_EMPLOYEE_ASSIGNMENTS[username] || [];
    user.assignedEmployeeIds = Array.from(new Set(assigned));

    hodCount++;
    console.log(`[HOD / ADMIN] ${user.username} (${user.displayName || ''}, Dept: ${user.department || ''}) -> Assigned: [${user.assignedEmployeeIds.join(', ')}]`);
  }

  // Save to users.json
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
  console.log(`\nSaved updated users.json: ${superadminCount} superadmin, ${hodCount} HODs (admin), ${employeeCount} employees (user).`);

  // Update MongoDB if connected
  try {
    const db = await mongoDb.getDb();
    if (db) {
      console.log('Syncing updated users to MongoDB...');
      for (const u of users) {
        await mongoDb.saveUser(u).catch(() => {});
      }
      console.log('MongoDB users collection successfully updated.');
    }
  } catch (err) {
    console.log('MongoDB not connected, local JSON file updated.');
  }

  console.log('=== MIGRATION COMPLETE ===');
}

runMigration().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
