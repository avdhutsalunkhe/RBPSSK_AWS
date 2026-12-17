const mongoDb = require('../lib/mongo_db');
const fs = require('fs');
const path = require('path');

async function sync() {
  const db = await mongoDb.getDb();
  const portals = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/portals.json'), 'utf8'));
  for (const p of portals) {
    const copy = { ...p };
    delete copy._id;
    await db.collection('portals').updateOne({ id: p.id }, { $set: copy }, { upsert: true });
  }
  console.log('SYNCED ' + portals.length + ' PORTALS TO MONGODB');
  process.exit(0);
}

sync().catch(err => {
  console.error(err);
  process.exit(1);
});
