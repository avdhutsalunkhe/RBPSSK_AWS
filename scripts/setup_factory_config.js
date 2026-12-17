/**
 * Setup Factory Settings, Default Email Preferences and Ensure Unit Capacities
 */
require('dotenv').config();
const mongoDb = require('../lib/mongo_db');

async function run() {
  try {
    const db = await mongoDb.getDb();

    // 1. Ensure units have valid capacities and names
    const unitConfigs = [
      { unit_number: 1, unitNumber: 1, unit_name: 'Unit 1 - Main Mill', capacity_tcd: 5000, capacityTonsPerDay: 5000, status: 'active' },
      { unit_number: 2, unitNumber: 2, unit_name: 'Unit 2 - Expansion Mill', capacity_tcd: 3500, capacityTonsPerDay: 3500, status: 'active' },
      { unit_number: 4, unitNumber: 4, unit_name: 'Unit 4 - North Mill', capacity_tcd: 3500, capacityTonsPerDay: 3500, status: 'active' },
      { unit_number: 5, unitNumber: 5, unit_name: 'Unit 5 - South Mill', capacity_tcd: 3500, capacityTonsPerDay: 3500, status: 'active' }
    ];

    for (const u of unitConfigs) {
      await db.collection('crushing_units').updateOne(
        { unit_number: u.unit_number },
        { 
          $set: { 
            unit_name: u.unit_name, 
            capacity_tcd: u.capacity_tcd,
            capacityTonsPerDay: u.capacityTonsPerDay,
            status: 'active'
          } 
        },
        { upsert: false }
      );
    }
    console.log('[SETUP] Unit capacities verified');

    // 2. Initialize factory_settings collection
    const settingsCol = db.collection('factory_settings');
    const existingSettings = await settingsCol.findOne({ id: 'factory_config' });

    const defaultSettings = {
      id: 'factory_config',
      factory_name: 'Rajarambapu Patil Sahakari Sakhar Karkhana Ltd.',
      factory_short_name: 'RBPSSK Ltd.',
      factory_tagline: 'Excellence in Sugar Manufacturing, Co-generation & Clean Energy',
      timezone: 'Asia/Kolkata',
      system_branding: 'Sugarcane Production Management System',
      contact_email: 'production@rbpssk.com',
      contact_phone: '+91 2342 220141',
      factory_address: 'Rajaramnagar, Post: Sakharale, Tal: Walwa, Dist: Sangli, Maharashtra - 415414',
      daily_email_enabled: true,
      daily_email_time: '08:00', // 08:00 AM IST
      // Notification recipients list
      recipients: [
        {
          userId: 'admin-2668',
          name: 'Avdhut Salunkhe',
          email: 'avdhut.salunkhe@rbpssk.com',
          role: 'admin',
          enabled: true
        },
        {
          userId: 'user-f3f5e17b-0330-4e5d-af6b-8d92c920fd6c',
          name: 'Amol Kadam',
          email: 'amol.kadam@rbpssk.com',
          role: 'admin',
          enabled: true
        }
      ],
      updated_at: new Date().toISOString()
    };

    if (!existingSettings) {
      await settingsCol.insertOne(defaultSettings);
      console.log('[SETUP] Default factory settings created');
    } else {
      console.log('[SETUP] Existing factory settings found');
    }

    // 3. Ensure indexes on email_delivery_logs
    const logsCol = db.collection('email_delivery_logs');
    await logsCol.createIndex({ id: 1 }, { unique: true });
    await logsCol.createIndex({ idempotency_key: 1 });
    await logsCol.createIndex({ reporting_date: 1 });
    await logsCol.createIndex({ status: 1 });
    await logsCol.createIndex({ timestamp: -1 });

    console.log('[SETUP] Email delivery logs collection indexed');
    process.exit(0);
  } catch (err) {
    console.error('[SETUP] Error:', err);
    process.exit(1);
  }
}

run();
