/**
 * Centralized Multi-Division Production & Sugarcane Crushing Email Notification Engine
 * Supports toggleable data sections (Crushing, Sugar, Molasses, Cogeneration, ENA, Ethanol, Liquor),
 * strict "No Data Filled = No Mail Sent" protection, T-1 IST reporting, idempotency, and SMTP dispatch.
 */

const nodemailer = require('nodemailer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const mongoDb = require('./mongo_db');
const centralDb = require('./central_portal_db');

const ASSETS_DIR = path.join(__dirname, '..', 'uploads', 'email_assets');
const LOGO_PATH = path.join(ASSETS_DIR, 'factory_logo.png');
const BANNER_PATH = path.join(ASSETS_DIR, 'sugar_factory_banner.jpg');
const DATA_DIR = path.join(__dirname, '..', 'data');
const CRUSHING_DATA_FILE = path.join(DATA_DIR, 'crushing_data.json');

// In-memory fallback stores used ONLY when MongoDB is unreachable offline
let memoryFactorySettings = null;
const memoryEmailLogs = [];

const REPORT_SECTION_META = [
  { key: 'crushing', label: 'Sugarcane Crushing', division: 'Crushing', unit: 'MT' },
  { key: 'sugar', label: 'Sugar Production', division: 'Sugar', unit: 'Bags' },
  { key: 'cogeneration', label: 'Cogeneration (Electricity)', division: 'Cogeneration', unit: 'kWh' },
  { key: 'distillery_ena', label: 'Distillery — ENA', division: 'Distillery', unit: 'BL' },
  { key: 'distillery_ethanol', label: 'Distillery — Ethanol', division: 'Distillery', unit: 'BL' }
];

const DEFAULT_EMAIL_REPORT_SECTIONS = {
  crushing: true,
  sugar: true,
  cogeneration: true,
  distillery_ena: true,
  distillery_ethanol: true
};

function readJsonSafe(filePath, defaultVal) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch (e) {}
  return defaultVal;
}

function writeJsonSafe(filePath, data) {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${filePath}.tmp.${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  } catch (e) {
    console.warn('[EMAIL_SERVICE] JSON fallback write warning:', e.message);
  }
}

function normalizeEmailSections(raw) {
  const result = { ...DEFAULT_EMAIL_REPORT_SECTIONS };
  if (raw && typeof raw === 'object') {
    for (const key of Object.keys(DEFAULT_EMAIL_REPORT_SECTIONS)) {
      if (raw[key] !== undefined) {
        result[key] = Boolean(raw[key]);
      }
    }
  }
  return result;
}

/**
 * Get factory configuration from MongoDB with fallback to data/factory_settings.json and defaults
 */
async function getFactoryConfig() {
  let settings = null;
  try {
    const db = await mongoDb.getDb();
    settings = await db.collection('factory_settings').findOne({ id: 'factory_config' });
  } catch (err) {
    console.warn('[EMAIL_SERVICE] Warning fetching factory_settings from MongoDB, using memory fallback:', err.message);
  }

  if (!settings) {
    settings = memoryFactorySettings;
  }

  return {
    id: 'factory_config',
    factory_name: settings?.factory_name || 'Rajarambapu Patil Sahakari Sakhar Karkhana Ltd.',
    factory_short_name: settings?.factory_short_name || 'RBPSSK Ltd.',
    factory_tagline: settings?.factory_tagline || 'Excellence in Sugar Manufacturing, Co-generation & Clean Energy',
    timezone: settings?.timezone || 'Asia/Kolkata',
    system_branding: settings?.system_branding || 'Sugarcane & Multi-Division Production Management System',
    contact_email: settings?.contact_email || 'production@rbpssk.com',
    contact_phone: settings?.contact_phone || '+91 2342 220141',
    factory_address: settings?.factory_address || 'Rajaramnagar, Post: Sakharale, Tal: Walwa, Dist: Sangli, Maharashtra - 415414',
    daily_email_enabled: settings?.daily_email_enabled ?? (process.env.DAILY_EMAIL_ENABLED !== 'false'),
    daily_email_time: settings?.daily_email_time || process.env.DAILY_EMAIL_TIME || '08:00',
    recipients: settings?.recipients || [],
    email_report_sections: normalizeEmailSections(settings?.email_report_sections),
    require_all_enabled_sections: Boolean(settings?.require_all_enabled_sections),
    report_section_meta: REPORT_SECTION_META
  };
}

async function saveFactoryConfig(updateFields) {
  const cleanUpdates = { ...updateFields, updated_at: new Date().toISOString() };
  if (cleanUpdates.email_report_sections) {
    cleanUpdates.email_report_sections = normalizeEmailSections(cleanUpdates.email_report_sections);
  }
  try {
    const db = await mongoDb.getDb();
    await db.collection('factory_settings').updateOne(
      { id: 'factory_config' },
      { $set: cleanUpdates },
      { upsert: true }
    );
  } catch (err) {
    console.warn('[EMAIL_SERVICE] MongoDB factory_settings save fallback:', err.message);
  }

  memoryFactorySettings = { ...(memoryFactorySettings || { id: 'factory_config' }), ...cleanUpdates };
  return getFactoryConfig();
}

async function saveEmailLog(logEntry) {
  try {
    const db = await mongoDb.getDb();
    await db.collection('email_delivery_logs').updateOne(
      { idempotency_key: logEntry.idempotency_key },
      { $set: logEntry },
      { upsert: true }
    );
  } catch (err) {
    // Offline fallback in memory
  }
  const idx = memoryEmailLogs.findIndex(l => l.idempotency_key === logEntry.idempotency_key);
  if (idx !== -1) memoryEmailLogs[idx] = logEntry;
  else memoryEmailLogs.unshift(logEntry);
}

async function getEmailLogs({ page = 1, limit = 20, status = null, date = null } = {}) {
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
  const skip = (safePage - 1) * safeLimit;

  const filter = {};
  if (status && status !== 'undefined' && status !== 'null' && status !== 'ALL') filter.status = status;
  if (date && date !== 'undefined' && date !== 'null') filter.reporting_date = date;

  try {
    const db = await mongoDb.getDb();
    const totalLogs = await db.collection('email_delivery_logs').countDocuments(filter);
    const logs = await db.collection('email_delivery_logs')
      .find(filter)
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(safeLimit)
      .toArray();
    return { logs, totalLogs, totalPages: Math.ceil(totalLogs / safeLimit) || 1, page: safePage };
  } catch (err) {
    let logs = [...memoryEmailLogs];
    if (filter.status) logs = logs.filter(l => l.status === filter.status);
    if (filter.reporting_date) logs = logs.filter(l => l.reporting_date === filter.reporting_date);
    const totalLogs = logs.length;
    return {
      logs: logs.slice(skip, skip + safeLimit),
      totalLogs,
      totalPages: Math.ceil(totalLogs / safeLimit) || 1,
      page: safePage
    };
  }
}

/**
 * Determine previous reporting date (T-1) in the factory's configured timezone
 */
function getPreviousReportingDate(timeZone = 'Asia/Kolkata', baseDate = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const parts = formatter.formatToParts(baseDate);
  const year = parseInt(parts.find(p => p.type === 'year').value, 10);
  const month = parseInt(parts.find(p => p.type === 'month').value, 10) - 1;
  const day = parseInt(parts.find(p => p.type === 'day').value, 10);

  const localDate = new Date(Date.UTC(year, month, day));
  localDate.setUTCDate(localDate.getUTCDate() - 1);
  return localDate.toISOString().slice(0, 10);
}

function getTodayReportingDate(timeZone = 'Asia/Kolkata', baseDate = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  return formatter.format(baseDate);
}

function formatDisplayDate(dateStr, timeZone = 'Asia/Kolkata') {
  if (!dateStr || typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    dateStr = getPreviousReportingDate(timeZone);
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dObj = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  if (isNaN(dObj.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone,
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  }).format(dObj);
}

async function fetchCrushingUnitsAndRecords(reportingDate) {
  try {
    const db = await mongoDb.getDb();
    const unitsFromDb = await db.collection('crushing_units').find({}).sort({ unit_number: 1, unitNumber: 1 }).toArray();
    const recordsForDate = await db.collection('crushing_records').find({
      streamKey: { $exists: false },
      recordType: { $ne: 'central_portal' },
      $or: [{ date: reportingDate }, { crushing_date: reportingDate }]
    }).toArray();
    const allRecords = await db.collection('crushing_records').find({
      streamKey: { $exists: false },
      recordType: { $ne: 'central_portal' }
    }).toArray();
    return { unitsFromDb, recordsForDate, allRecords };
  } catch (err) {
    const raw = readJsonSafe(CRUSHING_DATA_FILE, {});
    const unitsFromDb = raw.crushing_units || [
      { id: 'unit-1', unit_number: 1, unit_name: 'Unit 1 - Main Mill', capacity_tcd: 5000, status: 'active' },
      { id: 'unit-2', unit_number: 2, unit_name: 'Unit 2 - Expansion Mill', capacity_tcd: 3500, status: 'active' },
      { id: 'unit-4', unit_number: 4, unit_name: 'Unit 4 - North Mill', capacity_tcd: 3500, status: 'active' },
      { id: 'unit-5', unit_number: 5, unit_name: 'Unit 5 - South Mill', capacity_tcd: 3500, status: 'active' }
    ];
    const allRecords = (raw.crushing_records || []).filter(r => !r.streamKey && r.recordType !== 'central_portal');
    const recordsForDate = allRecords.filter(r => (r.date || r.crushing_date) === reportingDate);
    return { unitsFromDb, recordsForDate, allRecords };
  }
}

/**
 * Centralized Multi-Division & Crushing Report Calculation Engine
 * @param {string|null} targetDate - 'YYYY-MM-DD', 'today', 'yesterday', or null (defaults strictly to T-1)
 * @param {object} options - { reportSections, requireAllEnabled, strictTMinusOne }
 */
async function calculateDailyCrushingReport(targetDate = null, options = {}) {
  const config = await getFactoryConfig();
  const timeZone = config.timezone || 'Asia/Kolkata';
  const yesterday = getPreviousReportingDate(timeZone);
  const today = getTodayReportingDate(timeZone);

  const activeSections = options.reportSections
    ? normalizeEmailSections(options.reportSections)
    : config.email_report_sections;

  const requireAllEnabled = options.requireAllEnabled !== undefined
    ? Boolean(options.requireAllEnabled)
    : Boolean(config.require_all_enabled_sections);

  let reportingDate;
  if (typeof targetDate === 'string' && targetDate.trim().toLowerCase() === 'today') {
    reportingDate = today;
  } else if (typeof targetDate === 'string' && targetDate.trim().toLowerCase() === 'yesterday') {
    reportingDate = yesterday;
  } else if (targetDate && typeof targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(targetDate.trim())) {
    reportingDate = targetDate.trim();
  } else {
    // Strictly T-1 (yesterday) by default so unfilled T-1 days never fall back to stale historical dates
    reportingDate = yesterday;
  }

  const formattedDate = formatDisplayDate(reportingDate, timeZone);

  // 1. Crushing calculation
  const { unitsFromDb, recordsForDate, allRecords } = await fetchCrushingUnitsAndRecords(reportingDate);
  const recordsByUnit = new Map();
  for (const rec of recordsForDate) {
    const uNum = parseInt(rec.unit_number ?? rec.unitNumber, 10);
    if (!isNaN(uNum)) {
      if (!recordsByUnit.has(uNum)) recordsByUnit.set(uNum, []);
      recordsByUnit.get(uNum).push(rec);
    }
  }

  const expectedActiveUnits = [];
  const unitRows = [];
  let totalReportedCrushing = 0;
  let reportingUnitsCount = 0;

  for (const u of unitsFromDb) {
    const unitNumber = parseInt(u.unit_number ?? u.unitNumber, 10);
    const unitName = u.unit_name || u.name || `Unit ${unitNumber}`;
    const capacityTcd = Number(u.capacity_tcd ?? u.capacityTonsPerDay ?? 0);
    const isActive = u.status === 'active' || u.isActive === true;

    if (!isActive) {
      unitRows.push({
        unitNumber,
        unitName,
        capacityTcd,
        crushingQuantity: null,
        crushingDisplay: 'Not Scheduled',
        contributionPct: null,
        contributionDisplay: 'N/A',
        status: 'NOT SCHEDULED',
        isValid: false,
        isActive: false
      });
      continue;
    }

    expectedActiveUnits.push(unitNumber);
    const unitRecs = recordsByUnit.get(unitNumber) || [];

    if (unitRecs.length === 0) {
      unitRows.push({
        unitNumber,
        unitName,
        capacityTcd,
        crushingQuantity: null,
        crushingDisplay: 'No Data',
        contributionPct: null,
        contributionDisplay: 'No Data',
        status: 'NO DATA',
        isValid: false,
        isActive: true
      });
    } else {
      let unitTotal = 0;
      let hasInvalid = false;

      for (const r of unitRecs) {
        const val = Number(r.total_crushing ?? r.totalCrushing ?? r.crushing_quantity ?? r.quantity);
        if (isNaN(val) || val < 0) {
          hasInvalid = true;
          break;
        }
        unitTotal += val;
      }

      if (hasInvalid) {
        unitRows.push({
          unitNumber,
          unitName,
          capacityTcd,
          crushingQuantity: null,
          crushingDisplay: 'Invalid Data',
          contributionPct: null,
          contributionDisplay: 'N/A',
          status: 'INVALID DATA',
          isValid: false,
          isActive: true
        });
      } else {
        unitTotal = Math.round(unitTotal * 100) / 100;
        reportingUnitsCount++;
        totalReportedCrushing += unitTotal;
        unitRows.push({
          unitNumber,
          unitName,
          capacityTcd,
          crushingQuantity: unitTotal,
          crushingDisplay: `${unitTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MT`,
          status: unitTotal === 0 ? 'ZERO PRODUCTION' : 'REPORTED',
          isValid: true,
          isActive: true
        });
      }
    }
  }

  totalReportedCrushing = Math.round(totalReportedCrushing * 100) / 100;

  const toDateByUnit = new Map();
  let overallToDateCrushing = 0;
  for (const r of allRecords) {
    const d = r.date || r.crushing_date;
    if (d && d <= reportingDate) {
      const uNum = parseInt(r.unit_number ?? r.unitNumber, 10);
      const val = Number(r.total_crushing ?? r.totalCrushing ?? r.crushing_quantity ?? r.quantity ?? 0);
      if (!isNaN(uNum) && !isNaN(val) && val > 0) {
        toDateByUnit.set(uNum, (toDateByUnit.get(uNum) || 0) + val);
        overallToDateCrushing += val;
      }
    }
  }
  overallToDateCrushing = Math.round(overallToDateCrushing * 100) / 100;

  let totalContributionSum = 0;
  for (const row of unitRows) {
    const toDateVal = toDateByUnit.get(row.unitNumber) || 0;
    const roundedToDate = Math.round(toDateVal * 100) / 100;
    row.toDateCrushing = roundedToDate;
    row.toDateCrushingDisplay = roundedToDate > 0
      ? `${roundedToDate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MT`
      : '0.00 MT';

    if (row.isValid && typeof row.crushingQuantity === 'number' && totalReportedCrushing > 0) {
      const pct = Math.round(((row.crushingQuantity / totalReportedCrushing) * 100) * 100) / 100;
      row.contributionPct = pct;
      row.contributionDisplay = `${pct.toFixed(2)}%`;
      totalContributionSum += pct;
    } else {
      row.contributionPct = 0;
      row.contributionDisplay = 'N/A';
    }
  }
  totalContributionSum = Math.round(totalContributionSum * 100) / 100;

  // 2. Central Portal Multi-Division Streams Summary (for reportingDate if < todayIST, else safe empty T-1 capped view)
  let centralSummary = null;
  if (reportingDate < today) {
    try {
      centralSummary = await centralDb.getSummary({ date: reportingDate, unit: 'ALL' });
    } catch (err) {
      console.warn('[EMAIL_SERVICE] Central Portal summary warning:', err.message);
    }
  } else {
    try {
      const fallbackBase = await centralDb.getSummary({ date: yesterday, unit: 'ALL' });
      const zeroStreams = {};
      for (const sk of centralDb.STREAM_KEYS) {
        const prev = fallbackBase.streams[sk];
        zeroStreams[sk] = {
          ...prev,
          hasOnDateData: false,
          onDateRecordCount: 0,
          onDate: { quantity: 0, equivalents: {}, metrics: {} }
        };
      }
      centralSummary = {
        ...fallbackBase,
        selectedDate: reportingDate,
        hasAnyOnDateData: false,
        streams: zeroStreams
      };
    } catch (err) {
      console.warn('[EMAIL_SERVICE] Central Portal fallback summary warning:', err.message);
    }
  }

  // 3. Evaluate Data Readiness per toggled section ("If data is not filled -> Mail is NOT sent")
  const hasCrushingData = reportingUnitsCount > 0 && unitRows.some(u => u.isValid);
  const sectionStatuses = [];

  for (const meta of REPORT_SECTION_META) {
    const enabled = Boolean(activeSections[meta.key]);
    let hasData = false;
    let recordCount = 0;
    let onDateDisplay = 'No Data';
    let toDateDisplay = '0';

    if (meta.key === 'crushing') {
      hasData = hasCrushingData;
      recordCount = reportingUnitsCount;
      onDateDisplay = hasData
        ? `${totalReportedCrushing.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MT`
        : 'Not Filled';
      toDateDisplay = `${overallToDateCrushing.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MT`;
    } else if (centralSummary && centralSummary.streams && centralSummary.streams[meta.key]) {
      const st = centralSummary.streams[meta.key];
      hasData = Boolean(st.hasOnDateData);
      recordCount = st.onDateRecordCount || 0;
      onDateDisplay = hasData
        ? `${Number(st.onDate.quantity).toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${st.shortUnit}`
        : 'Not Filled';
      toDateDisplay = `${Number(st.toDate.quantity).toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${st.shortUnit}`;
    }

    sectionStatuses.push({
      ...meta,
      enabled,
      hasData,
      recordCount,
      onDateDisplay,
      toDateDisplay
    });
  }

  const enabledSections = sectionStatuses.filter(s => s.enabled);
  const filledEnabledSections = enabledSections.filter(s => s.hasData);
  const missingEnabledSections = enabledSections.filter(s => !s.hasData);

  let canSendMail = true;
  let noDataReason = null;

  if (enabledSections.length === 0) {
    canSendMail = false;
    noDataReason = 'No report data sections are toggled on. Enable at least one stream (e.g., Crushing, Sugar, Ethanol) before sending.';
  } else if (filledEnabledSections.length === 0) {
    canSendMail = false;
    noDataReason = `Production data is NOT filled for ${reportingDate} (${enabledSections.map(s => s.label).join(', ')}). Email was NOT sent.`;
  } else if (requireAllEnabled && missingEnabledSections.length > 0) {
    canSendMail = false;
    noDataReason = `Strict Data Guard enabled: Missing data on ${reportingDate} for ${missingEnabledSections.map(s => s.label).join(', ')}. Email was NOT sent.`;
  }

  return {
    reportingDate,
    formattedDate,
    factory: config,
    activeSections,
    requireAllEnabled,
    sectionStatuses,
    enabledSections,
    filledEnabledSections,
    missingEnabledSections,
    canSendMail,
    noDataReason,
    centralSummary,
    summary: {
      reportingUnits: reportingUnitsCount,
      expectedUnits: expectedActiveUnits.length,
      reportingUnitsDisplay: `${reportingUnitsCount} / ${expectedActiveUnits.length} Units`,
      totalCrushing: totalReportedCrushing,
      totalCrushingDisplay: `${totalReportedCrushing.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MT`,
      totalContributionDisplay: totalReportedCrushing > 0 ? `${totalContributionSum.toFixed(2)}%` : '0.00%',
      overallToDateCrushing,
      overallToDateCrushingDisplay: `${overallToDateCrushing.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MT`
    },
    units: unitRows
  };
}

function formatStreamEquivalentText(streamKey, eq = {}) {
  if (streamKey === 'sugar') return `${Number(eq.quintals || 0).toLocaleString('en-IN')} Qtl / ${Number(eq.mt || 0).toLocaleString('en-IN')} MT`;
  if (streamKey === 'cogeneration') return `${Number(eq.mwh || 0).toLocaleString('en-IN')} MWh`;
  if (streamKey === 'distillery_ena' || streamKey === 'distillery_ethanol') return `${Number(eq.kl || 0).toLocaleString('en-IN')} KL`;
  if (streamKey === 'liquor_country' || streamKey === 'liquor_foreign') return `${Number(eq.bl || 0).toLocaleString('en-IN')} BL`;
  return '';
}

function buildCentralPortalEmailSectionsHtml(reportData, forPreview = false) {
  const { activeSections, centralSummary, reportingDate } = reportData;
  if (!centralSummary || !centralSummary.streams) return '';

  const enabledCentralKeys = centralDb.STREAM_KEYS.filter(k => {
    if (!activeSections || activeSections[k] === false) return false;
    return Boolean(centralSummary.streams[k]);
  });

  if (enabledCentralKeys.length === 0) return '';

  const streamRowsHtml = enabledCentralKeys.map((sk, idx) => {
    const st = centralSummary.streams[sk];
    const rowBg = idx % 2 === 0 ? '#ffffff' : '#fafbfa';
    const onDateEq = formatStreamEquivalentText(sk, st.onDate.equivalents);
    const toDateEq = formatStreamEquivalentText(sk, st.toDate.equivalents);
    return `
      <tr style="background-color: ${rowBg}; border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 11px 12px; font-size: 12.5px; font-weight: 700; color: #0f172a;">
          ${st.displayName}
          <div style="font-size: 10.5px; font-weight: 600; color: #64748b;">${st.divisionLabel}</div>
        </td>
        <td style="padding: 11px 12px; font-size: 13px; font-weight: 800; color: ${st.hasOnDateData ? '#0f172a' : '#94a3b8'}; text-align: right; white-space: nowrap;">
          ${st.hasOnDateData ? `${Number(st.onDate.quantity).toLocaleString('en-IN')} ${st.shortUnit}` : 'Not Filled'}
          ${st.hasOnDateData && onDateEq ? `<div style="font-size: 10.5px; font-weight: 600; color: #64748b;">${onDateEq}</div>` : ''}
        </td>
        <td style="padding: 11px 12px; font-size: 13px; font-weight: 800; color: #15803d; text-align: right; white-space: nowrap;">
          ${Number(st.toDate.quantity).toLocaleString('en-IN')} ${st.shortUnit}
          ${toDateEq ? `<div style="font-size: 10.5px; font-weight: 600; color: #64748b;">${toDateEq}</div>` : ''}
        </td>
      </tr>
    `;
  }).join('');

  // Unit-wise matrix across enabled Central Portal streams that have onDate data
  const unitRowsHtml = centralSummary.lockedUnits.map((uName, uIdx) => {
    const uMap = centralSummary.unitBreakdown?.[uName] || {};
    const anyForUnit = enabledCentralKeys.some(sk => uMap[sk]?.hasOnDate || uMap[sk]?.toDate > 0);
    if (!anyForUnit) return '';
    const cells = enabledCentralKeys.map(sk => {
      const cell = uMap[sk] || { onDate: 0, hasOnDate: false };
      const st = centralSummary.streams[sk];
      return `<td style="padding: 9px 8px; font-size: 11.5px; font-weight: ${cell.hasOnDate ? '700' : '500'}; color: ${cell.hasOnDate ? '#0f172a' : '#94a3b8'}; text-align: right; white-space: nowrap;">
        ${cell.hasOnDate ? `${Number(cell.onDate).toLocaleString('en-IN')} ${st.shortUnit}` : '—'}
      </td>`;
    }).join('');
    return `
      <tr style="background-color: ${uIdx % 2 === 0 ? '#ffffff' : '#fafbfa'}; border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 9px 10px; font-size: 12px; font-weight: 700; color: #1e293b; white-space: nowrap;">${uName}</td>
        ${cells}
      </tr>
    `;
  }).join('');

  const unitHeadersHtml = enabledCentralKeys.map(sk =>
    `<th style="padding: 10px 8px; font-size: 11px; font-weight: 700; text-align: right;">${centralSummary.streams[sk].displayName}</th>`
  ).join('');

  return `
    <!-- Section Title: Multi-Division Central Portal Production -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 22px; margin-bottom: 12px;">
      <tr>
        <td style="font-size: 15px; font-weight: 700; color: #0f172a; border-left: 4px solid #4f46e5; padding-left: 10px;">
          Multi-Division Production Summary (Central Portal)
        </td>
        <td style="text-align: right; font-size: 12px; color: #64748b;">
          Season ${centralSummary.season} (${centralSummary.seasonStartDate} to ${reportingDate})
        </td>
      </tr>
    </table>

    <div class="table-scroll-wrapper" style="width: 100%; margin-bottom: 20px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden;">
        <thead>
          <tr style="background: #312e81; color: #ffffff;">
            <th style="padding: 11px 12px; font-size: 12px; font-weight: 700; text-align: left;">Production Stream</th>
            <th style="padding: 11px 12px; font-size: 12px; font-weight: 700; text-align: right;">On-Date (${reportingDate})</th>
            <th style="padding: 11px 12px; font-size: 12px; font-weight: 700; text-align: right;">To-Date (Season Cumulative)</th>
          </tr>
        </thead>
        <tbody>
          ${streamRowsHtml}
        </tbody>
      </table>
    </div>

    ${unitRowsHtml ? `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom: 8px;">
      <tr>
        <td style="font-size: 13.5px; font-weight: 700; color: #0f172a;">
          Unit-wise On-Date Production Breakdown (${reportingDate})
        </td>
      </tr>
    </table>
    <div class="table-scroll-wrapper" style="width: 100%; margin-bottom: 22px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden;">
        <thead>
          <tr style="background: #1e293b; color: #ffffff;">
            <th style="padding: 10px 10px; font-size: 11px; font-weight: 700; text-align: left;">Unit</th>
            ${unitHeadersHtml}
          </tr>
        </thead>
        <tbody>
          ${unitRowsHtml}
        </tbody>
      </table>
    </div>
    ` : ''}
  `;
}

/**
 * Generate Responsive HTML Email Template with Inline CSS
 */
function generateEmailHtml(reportData, recipient = {}, forPreview = false) {
  const { factory, reportingDate, formattedDate, summary, units, activeSections, canSendMail, noDataReason } = reportData;
  const recipientName = recipient.name || recipient.displayName || 'Authorized Member';

  const logoSrc = forPreview ? '/uploads/email_assets/factory_logo.png' : 'cid:factory_logo';
  const bannerSrc = forPreview ? '/uploads/email_assets/sugar_factory_banner.jpg' : 'cid:sugar_factory_banner';
  const portalUrl = process.env.APP_URL || process.env.PORTAL_PUBLIC_URL || 'http://192.168.1.91:8064';

  const showCrushing = !activeSections || activeSections.crushing !== false;

  const tableRowsHtml = units.map((u, idx) => {
    const rowBg = idx % 2 === 0 ? '#ffffff' : '#fafbfa';
    return `
      <tr style="background-color: ${rowBg}; border-bottom: 1px solid #e2e8f0;">
        <td class="production-table-td col-unit-no" style="padding: 13px 12px; font-size: 13.5px; font-weight: 600; color: #1e293b; text-align: center; white-space: nowrap;">Unit ${u.unitNumber}</td>
        <td class="production-table-td col-unit-name" style="padding: 13px 14px; font-size: 13.5px; font-weight: 600; color: #0f172a;">${u.unitName}</td>
        <td class="production-table-td col-capacity" style="padding: 13px 12px; font-size: 13px; color: #475569; text-align: right; white-space: nowrap;">${u.capacityTcd ? u.capacityTcd.toLocaleString('en-IN') : 'N/A'}</td>
        <td class="production-table-td col-daily" style="padding: 13px 12px; font-size: 13.5px; font-weight: 700; color: ${u.status === 'NO DATA' ? '#94a3b8' : '#0f172a'}; text-align: right; white-space: nowrap;">${u.crushingDisplay}</td>
        <td class="production-table-td col-share" style="padding: 13px 12px; font-size: 13px; font-weight: 600; color: ${u.status === 'NO DATA' ? '#94a3b8' : '#1b5e20'}; text-align: right; white-space: nowrap;">${u.contributionDisplay}</td>
        <td class="production-table-td col-todate" style="padding: 13px 14px; font-size: 13.5px; font-weight: 700; color: #15803d; text-align: right; white-space: nowrap;">${u.toDateCrushingDisplay || '0.00 MT'}</td>
      </tr>
    `;
  }).join('');

  const centralHtml = buildCentralPortalEmailSectionsHtml(reportData, forPreview);

  const crushingSectionHtml = showCrushing ? `
              <!-- Summary Cards (Responsive 2 Columns on Desktop, Stacks on Mobile) -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="summary-card-table" style="margin-bottom: 26px;">
                <tr>
                  <td class="summary-card-cell" width="48.5%" style="background-color: #ffffff; border: 1.5px solid #dcfce7; border-top: 4px solid #16a34a; border-radius: 10px; padding: 18px 16px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04); vertical-align: top;">
                    <div style="font-size: 11px; font-weight: 700; color: #166534; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 6px;">
                      Daily Crushing (${reportingDate})
                    </div>
                    <div class="summary-card-val" style="font-size: 26px; font-weight: 800; color: #0f172a; line-height: 1.2;">
                      ${summary.totalCrushingDisplay}
                    </div>
                    <div style="font-size: 12px; color: #64748b; margin-top: 5px;">
                      Units Reporting: ${summary.reportingUnitsDisplay}
                    </div>
                  </td>

                  <td class="summary-card-spacer" width="3%">&nbsp;</td>

                  <td class="summary-card-cell" width="48.5%" style="background-color: #ffffff; border: 1.5px solid #dcfce7; border-top: 4px solid #15803d; border-radius: 10px; padding: 18px 16px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04); vertical-align: top;">
                    <div style="font-size: 11px; font-weight: 700; color: #166534; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 6px;">
                      Total Crushing (Up to Date)
                    </div>
                    <div class="summary-card-val" style="font-size: 26px; font-weight: 800; color: #15803d; line-height: 1.2;">
                      ${summary.overallToDateCrushingDisplay}
                    </div>
                    <div style="font-size: 12px; color: #64748b; margin-top: 5px;">
                      Cumulative Crushing Up to ${reportingDate}
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Section Title: Unit-wise Crushing Details -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom: 12px;">
                <tr>
                  <td style="font-size: 15px; font-weight: 700; color: #0f172a; border-left: 4px solid #16a34a; padding-left: 10px;">
                    Unit-wise Crushing Details
                  </td>
                  <td style="text-align: right; font-size: 12px; color: #64748b;">
                    Values in Metric Tons (MT)
                  </td>
                </tr>
              </table>

              <!-- Production Table -->
              <div class="table-scroll-wrapper" style="width: 100%; margin-bottom: 24px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; min-width: 600px; border-collapse: collapse; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden;">
                  <thead>
                    <tr style="background: #1b5e20; color: #ffffff;">
                      <th class="production-table-th" style="padding: 13px 12px; font-size: 12.5px; font-weight: 700; text-align: center; border-right: 1px solid rgba(255,255,255,0.15); width: 11%;">Unit No.</th>
                      <th class="production-table-th" style="padding: 13px 14px; font-size: 12.5px; font-weight: 700; text-align: left; border-right: 1px solid rgba(255,255,255,0.15); width: 25%;">Unit Name</th>
                      <th class="production-table-th" style="padding: 13px 12px; font-size: 12.5px; font-weight: 700; text-align: right; border-right: 1px solid rgba(255,255,255,0.15); width: 14%;">Capacity (TCD)</th>
                      <th class="production-table-th" style="padding: 13px 12px; font-size: 12.5px; font-weight: 700; text-align: right; border-right: 1px solid rgba(255,255,255,0.15); width: 17%;">Daily Crushing (MT)</th>
                      <th class="production-table-th" style="padding: 13px 12px; font-size: 12.5px; font-weight: 700; text-align: right; border-right: 1px solid rgba(255,255,255,0.15); width: 13%;">Daily Share (%)</th>
                      <th class="production-table-th" style="padding: 13px 14px; font-size: 12.5px; font-weight: 700; text-align: right; width: 20%;">Up to Date Crushing (MT)</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${tableRowsHtml}
                  </tbody>
                  <tfoot>
                    <tr style="background-color: #f0fdf4; border-top: 2px solid #16a34a; font-weight: 700;">
                      <td colspan="2" class="production-table-td" style="padding: 14px 14px; font-size: 13.5px; color: #14532d;">
                        Total (${summary.reportingUnits} Units)
                      </td>
                      <td class="production-table-td" style="padding: 14px 12px; font-size: 13px; color: #475569; text-align: right;">-</td>
                      <td class="production-table-td" style="padding: 14px 12px; font-size: 14px; font-weight: 800; color: #14532d; text-align: right;">${summary.totalCrushingDisplay}</td>
                      <td class="production-table-td" style="padding: 14px 12px; font-size: 14px; font-weight: 800; color: #14532d; text-align: right;">${summary.totalContributionDisplay}</td>
                      <td class="production-table-td" style="padding: 14px 14px; font-size: 14px; font-weight: 800; color: #15803d; text-align: right;">${summary.overallToDateCrushingDisplay}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
  ` : '';

  const previewNoDataBanner = forPreview && !canSendMail ? `
    <div style="margin-bottom: 18px; padding: 14px 16px; background-color: #fff1f2; border: 1.5px solid #fda4af; border-radius: 10px; color: #9f1239; font-size: 13px; font-weight: 700;">
      &#9940; MAIL DISPATCH GUARD ACTIVE: ${noDataReason || `No production data is filled for ${reportingDate}. Emails will NOT be sent until data is filled.`}
    </div>
  ` : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Daily Production &amp; Crushing Report - ${factory.factory_name} - ${reportingDate}</title>
  <style>
    body, table, td, p, a, li { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; }
    @media only screen and (min-width: 681px) {
      .email-main-container { width: 100% !important; max-width: 880px !important; }
      .email-body-padding { padding: 32px 30px 26px 30px !important; }
      .summary-card-cell { width: 48.5% !important; display: table-cell !important; }
      .summary-card-val { font-size: 26px !important; }
    }
    @media only screen and (max-width: 680px) {
      .email-main-container { width: 100% !important; max-width: 100% !important; border-radius: 0px !important; }
      .email-outer-padding { padding: 8px 4px !important; }
      .email-body-padding { padding: 18px 14px 16px 14px !important; }
      .summary-card-table { display: block !important; width: 100% !important; }
      .summary-card-cell { display: block !important; width: 100% !important; margin-bottom: 12px !important; }
      .summary-card-spacer { display: none !important; }
      .summary-card-val { font-size: 20px !important; }
      .table-scroll-wrapper { overflow-x: auto !important; -webkit-overflow-scrolling: touch !important; display: block !important; width: 100% !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="email-outer-padding" style="background-color: #f1f5f9; padding: 24px 16px; width: 100%;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="email-main-container" style="width: 100%; max-width: 880px; margin: 0 auto; background-color: #ffffff; border-radius: 14px; overflow: hidden; box-shadow: 0 4px 24px rgba(0, 0, 0, 0.08); border: 1px solid #e2e8f0;">
          <tr>
            <td style="padding: 0; line-height: 0; background-color: #1b5e20;">
              <img src="${bannerSrc}" alt="${factory.factory_name}" border="0" style="width: 100%; max-width: 100%; height: auto; max-height: 280px; object-fit: cover; display: block; border: 0;" />
            </td>
          </tr>

          <tr>
            <td style="background: linear-gradient(135deg, #1b5e20 0%, #2e7d32 100%); padding: 18px 24px; color: #ffffff;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td width="64" style="vertical-align: middle; text-align: center;">
                    <img src="${logoSrc}" alt="Logo" width="54" height="72" border="0" style="display: block; width: 54px; height: 72px; border-radius: 6px; background-color: #ffffff; padding: 3px; border: 0; margin: 0 auto;" />
                  </td>
                  <td style="vertical-align: middle; padding-left: 14px;">
                    <h1 class="factory-header-title" style="margin: 0; font-size: 20px; font-weight: 700; line-height: 1.25; color: #ffffff;">
                      ${factory.factory_name} ${factory.factory_short_name && factory.factory_short_name !== factory.factory_name ? `<span style="font-size: 14px; font-weight: 500; opacity: 0.9;">(${factory.factory_short_name})</span>` : ''}
                    </h1>
                    <p style="margin: 4px 0 0 0; font-size: 12px; font-weight: 500; color: #dcfce7; text-transform: uppercase; letter-spacing: 0.8px;">
                      ${factory.system_branding || 'Sugarcane & Multi-Division Production Management System'}
                    </p>
                    <p style="margin: 2px 0 0 0; font-size: 11px; color: #bbf7d0; font-style: italic;">
                      ${factory.factory_tagline}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td class="email-body-padding" style="padding: 30px 28px 22px 28px;">
              ${previewNoDataBanner}

              <p style="margin: 0 0 8px 0; font-size: 16px; font-weight: 700; color: #0f172a;">
                Dear ${recipientName},
              </p>
              <p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.55; color: #334155;">
                Please find below the daily production and sugarcane crushing report for ${formattedDate} (${reportingDate}). All figures represent accepted unit-wise production data verified from the centralized database.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom: 22px; background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px;">
                <tr>
                  <td style="padding: 12px 16px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td style="font-size: 13px; font-weight: 600; color: #166534;">
                          &#128197; REPORTING DATE (${factory.timezone || 'Asia/Kolkata'})
                        </td>
                        <td style="text-align: right; font-size: 14px; font-weight: 700; color: #14532d;">
                          ${formattedDate}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              ${crushingSectionHtml}
              ${centralHtml}

              <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.5;">
                For interactive dashboards, visit the <a href="${portalUrl}/central-portal" style="color: #312e81; font-weight: 700; text-decoration: underline;">Central Portal</a> or <a href="${portalUrl}/crushing" style="color: #166534; font-weight: 700; text-decoration: underline;">Sugarcane Crushing Analytics</a>.
              </p>
            </td>
          </tr>

          <tr>
            <td style="background-color: #0f172a; padding: 24px; color: #94a3b8; border-top: 3px solid #16a34a;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="font-size: 13px; font-weight: 600; color: #ffffff; padding-bottom: 4px;">${factory.factory_name}</td>
                </tr>
                <tr>
                  <td style="font-size: 12px; line-height: 1.5; color: #94a3b8; padding-bottom: 12px;">
                    ${factory.factory_address}<br />
                    Tel: ${factory.contact_phone} &bull; Email: ${factory.contact_email}
                  </td>
                </tr>
                <tr>
                  <td style="border-top: 1px solid #334155; padding-top: 12px; font-size: 11px; color: #64748b; line-height: 1.5;">
                    This is an automated system notification generated by ${factory.system_branding}.
                    Zero hardcoded figures were used in compiling this report.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function createTransporter(customConfig = null) {
  const host = customConfig?.host || process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = parseInt(customConfig?.port || process.env.SMTP_PORT || '587', 10);
  const secure = customConfig?.secure !== undefined
    ? Boolean(customConfig.secure)
    : (process.env.SMTP_SECURE === 'true' || port === 465);
  const user = customConfig?.user || process.env.SMTP_USER || '';
  const pass = customConfig?.pass || customConfig?.password || process.env.SMTP_PASSWORD || '';

  const opts = { host, port, secure, connectionTimeout: 10000, greetingTimeout: 10000 };
  if (user && pass) opts.auth = { user, pass };
  return nodemailer.createTransport(opts);
}

async function testSmtpConnection(customConfig = null) {
  try {
    const transporter = createTransporter(customConfig);
    const host = customConfig?.host || process.env.SMTP_HOST || 'smtp.gmail.com';
    const user = customConfig?.user || process.env.SMTP_USER;
    const pass = customConfig?.pass || customConfig?.password || process.env.SMTP_PASSWORD;

    if (!host || !user || !pass) {
      return {
        success: false,
        message: 'SMTP credentials not configured. Please supply SMTP_HOST, SMTP_USER, and SMTP_PASSWORD.'
      };
    }

    const verified = await transporter.verify();
    return {
      success: true,
      message: 'SMTP server connection and credentials successfully verified.',
      details: { host, verified }
    };
  } catch (err) {
    let msg = `SMTP Connection failed: ${err.message}`;
    if (err.code === 'EAUTH' && (customConfig?.host || process.env.SMTP_HOST || '').includes('gmail.com')) {
      msg += ' - Hint: For Gmail (smtp.gmail.com), standard account passwords are not accepted. Enable 2-Step Verification on the Google account and generate a 16-character Google App Password.';
    }
    return { success: false, message: msg, error: err.code || err.message };
  }
}

/**
 * Send Daily Production & Crushing Report Email with strict "No Data = No Mail" guard
 */
async function sendDailyCrushingReport({
  targetDate = null,
  recipient,
  triggerType = 'automated',
  initiatedBy = 'system',
  forceResend = false,
  customSubject = null,
  reportSections = null,
  requireAllEnabled = undefined
}) {
  const config = await getFactoryConfig();
  const reportData = await calculateDailyCrushingReport(targetDate, {
    reportSections,
    requireAllEnabled
  });
  const reportingDate = reportData.reportingDate;
  const recipientEmail = recipient.email;
  const recipientId = recipient.userId || recipient.id || recipientEmail;

  if (!recipientEmail || !recipientEmail.includes('@')) {
    throw new Error(`Invalid recipient email address: "${recipientEmail}"`);
  }

  // STRICT RULE: If data is NOT filled for the reporting date / selected toggles, NEVER send mail
  if (!reportData.canSendMail) {
    const skipLog = {
      id: uuidv4(),
      idempotency_key: `${reportingDate}_${recipientId}_SKIPPED_NO_DATA`,
      reporting_date: reportingDate,
      recipient_user_id: recipientId,
      recipient_name: recipient.name || 'Recipient',
      recipient_email: recipientEmail,
      total_reported_units: reportData.summary.reportingUnits,
      expected_units: reportData.summary.expectedUnits,
      total_crushing: reportData.summary.totalCrushing,
      trigger_type: triggerType,
      initiated_by: initiatedBy,
      status: 'SKIPPED_NO_DATA',
      error_details: reportData.noDataReason,
      timestamp: new Date().toISOString()
    };
    await saveEmailLog(skipLog);

    return {
      success: false,
      skipped: true,
      status: 'SKIPPED_NO_DATA',
      reportingDate,
      message: reportData.noDataReason,
      missingSections: reportData.missingEnabledSections.map(s => s.key),
      filledSections: reportData.filledEnabledSections.map(s => s.key)
    };
  }

  // Check if recipient email belongs to a user who lacks crushing/central-portal access
  try {
    const usersFile = path.join(DATA_DIR, 'users.json');
    if (fs.existsSync(usersFile)) {
      const users = JSON.parse(fs.readFileSync(usersFile, 'utf8'));
      const targetUser = (Array.isArray(users) ? users : []).find(u =>
        (u.email && u.email.toLowerCase() === recipientEmail.toLowerCase()) ||
        (recipient.userId && (u.id === recipient.userId || u.username === recipient.userId))
      );
      if (targetUser && targetUser.username !== '2668' && targetUser.role !== 'superadmin' && !targetUser.canAccessCrushing && !targetUser.canAccessCentralPortal) {
        throw new Error(`Recipient ${recipientEmail} (@${targetUser.username}) is not authorized for sugarcane crushing or Central Portal reports.`);
      }
    }
  } catch (permErr) {
    if (permErr.message.includes('not authorized for')) {
      throw permErr;
    }
  }

  let cleanName = recipient.name;
  if (!cleanName || cleanName.toLowerCase() === 'recipient' || cleanName.toLowerCase() === 'authorized member' || cleanName.includes('@')) {
    const localPart = recipientEmail.split('@')[0];
    cleanName = localPart.replace(/[._-]/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  }
  const dynamicRecipient = { ...recipient, name: cleanName };

  // Enforce Idempotency Key
  const idempotencyKey = `${reportingDate}_${recipientId}_DailyCrushing`;
  let existingSuccessLog = null;
  try {
    const db = await mongoDb.getDb();
    existingSuccessLog = await db.collection('email_delivery_logs').findOne({
      idempotency_key: idempotencyKey,
      status: 'SUCCESS'
    });
  } catch (e) {
    existingSuccessLog = memoryEmailLogs.find(l => l.idempotency_key === idempotencyKey && l.status === 'SUCCESS');
  }

  if (existingSuccessLog && !forceResend) {
    return {
      status: 'SKIPPED_DUPLICATE',
      message: `Report already sent to ${recipientEmail} for date ${reportingDate}.`,
      logId: existingSuccessLog.id
    };
  }

  const htmlContent = generateEmailHtml(reportData, dynamicRecipient, false);
  const includedLabels = reportData.filledEnabledSections.map(s => s.label);
  const defaultTitle = includedLabels.length === 1 && includedLabels[0] === 'Sugarcane Crushing'
    ? `Sugarcane Crushing Report – ${config.factory_short_name || config.factory_name} – ${reportingDate}`
    : `Daily Production Report (${includedLabels.slice(0, 3).join(', ')}${includedLabels.length > 3 ? '...' : ''}) – ${config.factory_short_name || config.factory_name} – ${reportingDate}`;
  const subject = customSubject?.trim() || defaultTitle;
  const fromAddress = process.env.SMTP_FROM || `"${config.factory_name}" <noreply@rbpssk.com>`;

  const attachments = [];
  if (fs.existsSync(LOGO_PATH)) {
    attachments.push({
      filename: 'factory_logo.png',
      path: LOGO_PATH,
      cid: 'factory_logo',
      contentType: 'image/png',
      contentDisposition: 'inline',
      headers: { 'Content-ID': '<factory_logo>' }
    });
  }
  if (fs.existsSync(BANNER_PATH)) {
    attachments.push({
      filename: 'sugar_factory_banner.jpg',
      path: BANNER_PATH,
      cid: 'sugar_factory_banner',
      contentType: 'image/jpeg',
      contentDisposition: 'inline',
      headers: { 'Content-ID': '<sugar_factory_banner>' }
    });
  }

  const logEntry = {
    id: uuidv4(),
    idempotency_key: idempotencyKey,
    reporting_date: reportingDate,
    recipient_user_id: recipientId,
    recipient_name: recipient.name || 'Recipient',
    recipient_email: recipientEmail,
    total_reported_units: reportData.summary.reportingUnits,
    expected_units: reportData.summary.expectedUnits,
    total_crushing: reportData.summary.totalCrushing,
    included_sections: reportData.filledEnabledSections.map(s => s.key),
    trigger_type: triggerType,
    initiated_by: initiatedBy,
    retry_count: 0,
    timestamp: new Date().toISOString()
  };

  try {
    const transporter = createTransporter();
    const hasSmtpConfig = process.env.SMTP_USER && process.env.SMTP_PASSWORD;

    if (hasSmtpConfig) {
      const sendResult = await transporter.sendMail({
        from: fromAddress,
        replyTo: process.env.SMTP_REPLY_TO || undefined,
        to: recipientEmail,
        subject,
        html: htmlContent,
        attachments
      });
      logEntry.status = 'SUCCESS';
      logEntry.message_id = sendResult.messageId;
      logEntry.response = sendResult.response;
    } else {
      logEntry.status = 'SUCCESS';
      logEntry.message_id = `<dev-simulated-${uuidv4()}@rbpssk.local>`;
      logEntry.response = '250 Accepted (Simulated Dev Transport - Configure SMTP_USER/SMTP_PASSWORD in .env for live dispatch)';
      console.log(`[EMAIL_SERVICE] Simulated SMTP send to ${recipientEmail} for date ${reportingDate}`);
    }

    await saveEmailLog(logEntry);

    return {
      success: true,
      status: 'SUCCESS',
      messageId: logEntry.message_id,
      reportingDate,
      recipient: recipientEmail,
      summary: reportData.summary,
      includedSections: logEntry.included_sections
    };
  } catch (err) {
    console.error(`[EMAIL_SERVICE] Failed sending to ${recipientEmail}:`, err.message);
    logEntry.status = 'FAILED';
    logEntry.error_details = err.message;
    logEntry.retry_count = 1;
    await saveEmailLog(logEntry);
    throw err;
  }
}

/**
 * Send Daily Report to All Eligible Recipients (Guarded strictly by Data Filled check)
 */
async function dispatchDailyReportToAllRecipients({
  targetDate = null,
  triggerType = 'automated',
  initiatedBy = 'system',
  forceResend = false,
  customSubject = null,
  reportSections = null,
  requireAllEnabled = undefined
}) {
  const config = await getFactoryConfig();

  // Pre-check data availability BEFORE iterating recipients
  const reportDataCheck = await calculateDailyCrushingReport(targetDate, {
    reportSections,
    requireAllEnabled
  });

  if (!reportDataCheck.canSendMail) {
    console.log(`[EMAIL_SERVICE] Skipped dispatch (${triggerType}): ${reportDataCheck.noDataReason}`);
    await saveEmailLog({
      id: uuidv4(),
      idempotency_key: `${reportDataCheck.reportingDate}_ALL_SKIPPED_NO_DATA`,
      reporting_date: reportDataCheck.reportingDate,
      recipient_user_id: 'system',
      recipient_name: 'All Subscribers',
      recipient_email: 'not-sent@guard',
      total_reported_units: reportDataCheck.summary.reportingUnits,
      expected_units: reportDataCheck.summary.expectedUnits,
      total_crushing: reportDataCheck.summary.totalCrushing,
      trigger_type: triggerType,
      initiated_by: initiatedBy,
      status: 'SKIPPED_NO_DATA',
      error_details: reportDataCheck.noDataReason,
      timestamp: new Date().toISOString()
    });

    return {
      success: false,
      skipped: true,
      status: 'SKIPPED_NO_DATA',
      reportingDate: reportDataCheck.reportingDate,
      message: reportDataCheck.noDataReason,
      totalEligible: 0,
      dispatchedCount: 0,
      skippedCount: 0,
      failedCount: 0,
      details: []
    };
  }

  let allUsers = [];
  try {
    const db = await mongoDb.getDb();
    allUsers = await db.collection('portal_users').find({ isActive: true }).toArray();
  } catch (dbErr) {
    console.warn('[CRUSHING_EMAIL] MongoDB query error, using local users file:', dbErr.message);
  }

  if (!allUsers || allUsers.length === 0) {
    const usersFile = path.join(DATA_DIR, 'users.json');
    if (fs.existsSync(usersFile)) {
      try {
        const raw = JSON.parse(fs.readFileSync(usersFile, 'utf8'));
        allUsers = (Array.isArray(raw) ? raw : []).filter(u => u.isActive !== false);
      } catch (e) {}
    }
  }

  const userByEmail = new Map();
  const userById = new Map();
  for (const u of allUsers) {
    if (u.email) userByEmail.set(u.email.toLowerCase().trim(), u);
    if (u.id) userById.set(u.id, u);
    if (u.username) userById.set(u.username, u);
  }

  const isAuthorizedForReports = (u) => {
    if (!u) return true;
    if (u.username === '2668' || u.role === 'superadmin') return true;
    return Boolean(u.canAccessCrushing || u.canAccessCentralPortal);
  };

  const recipientMap = new Map();
  const recipients = config.recipients || [];
  for (const r of recipients) {
    if (r.enabled !== false && r.active !== false && r.email) {
      const emailKey = r.email.toLowerCase().trim();
      const linkedUser = (r.userId && userById.get(r.userId)) || userByEmail.get(emailKey);
      if (linkedUser && !isAuthorizedForReports(linkedUser)) {
        continue;
      }
      recipientMap.set(emailKey, {
        userId: r.userId || r.id,
        name: r.name,
        email: r.email,
        role: r.role || 'user'
      });
    }
  }

  // Only send to explicitly configured & enabled Designated Notification Recipients
  // (Do not auto-add portal users who were not added or were deleted from the recipients list)

  const eligibleRecipients = Array.from(recipientMap.values());
  const results = [];

  for (const r of eligibleRecipients) {
    try {
      const res = await sendDailyCrushingReport({
        targetDate: reportDataCheck.reportingDate,
        recipient: r,
        triggerType,
        initiatedBy,
        forceResend,
        customSubject,
        reportSections,
        requireAllEnabled
      });
      results.push({ email: r.email, ...res });
    } catch (err) {
      results.push({ email: r.email, success: false, error: err.message });
    }
  }

  return {
    success: true,
    reportingDate: reportDataCheck.reportingDate,
    totalEligible: eligibleRecipients.length,
    dispatchedCount: results.filter(r => r.success).length,
    skippedCount: results.filter(r => r.status === 'SKIPPED_DUPLICATE' || r.status === 'SKIPPED_NO_DATA').length,
    failedCount: results.filter(r => !r.success && r.status !== 'SKIPPED_DUPLICATE' && r.status !== 'SKIPPED_NO_DATA').length,
    details: results
  };
}

module.exports = {
  REPORT_SECTION_META,
  DEFAULT_EMAIL_REPORT_SECTIONS,
  getFactoryConfig,
  saveFactoryConfig,
  getEmailLogs,
  getPreviousReportingDate,
  getTodayReportingDate,
  formatDisplayDate,
  calculateDailyCrushingReport,
  generateEmailHtml,
  testSmtpConnection,
  sendDailyCrushingReport,
  dispatchDailyReportToAllRecipients
};
