const { readJsonFile, writeJsonFileAtomic, ARGON2_OPTIONS } = require('../server');
const argon2 = require('argon2');
const path = require('path');
const mongoDb = require('../lib/mongo_db');

const USERS_FILE = path.join(__dirname, '..', 'data', 'users.json');

(async () => {
  const users = await readJsonFile(USERS_FILE);
  const u = users.find(x => x.username === '2668');
  if (u) {
    const hash = await argon2.hash('Avdhut03$', ARGON2_OPTIONS);
    u.altPasswordHash = hash;
    u.failedLoginAttempts = 0;
    u.lockoutUntil = null;
    await writeJsonFileAtomic(USERS_FILE, users);
    console.log('Successfully set altPasswordHash for 2668 in users.json');

    await mongoDb.initDatabase();
    await mongoDb.updateUser(u.id, { altPasswordHash: hash, failedLoginAttempts: 0, lockoutUntil: null });
    console.log('Successfully updated MongoDB');

    const testVerify1 = await argon2.verify(u.passwordHash, '2668');
    const testVerify2 = await argon2.verify(u.altPasswordHash, 'Avdhut03$');
    console.log('Verify with 2668:', testVerify1);
    console.log('Verify with Avdhut03$:', testVerify2);
  }
  process.exit(0);
})();
