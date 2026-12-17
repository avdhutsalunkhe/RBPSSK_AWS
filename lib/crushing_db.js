/**
 * Sugarcane Crushing Analytics & Centralized Calculation Engine
 * Enterprise Power BI Engine, Data Accuracy, Dynamic Reporting & Reconciliation
 */

const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const xlsx = require('xlsx');
const mongoDb = require('./mongo_db');

const DATA_DIR = path.join(__dirname, '..', 'data');
const CRUSHING_FILE = path.join(DATA_DIR, 'crushing_data.json');

// Consistent deterministic color palette for dynamic N units
const UNIT_PALETTE = [
  '#0284c7', // Sky Blue
  '#f59e0b', // Amber / Orange
  '#10b981', // Emerald Green
  '#8b5cf6', // Purple
  '#f43f5e', // Rose
  '#06b6d4', // Cyan
  '#ec4899', // Pink
  '#84cc16'  // Lime
];

function getUnitColor(unitNumber) {
  const num = parseInt(unitNumber, 10) || 1;
  const idx = Math.abs(num - 1) % UNIT_PALETTE.length;
  return UNIT_PALETTE[idx];
}

// Default initial state with seed metadata
function getDefaultState() {
  const now = new Date().toISOString();

  const season25 = {
    id: 'season-2025-26',
    season_name: 'Season 2025-26',
    start_date: '2025-10-01',
    end_date: '2026-04-30',
    status: 'completed',
    target_crushing_tons: 1400000,
    created_at: now
  };

  const season26 = {
    id: 'season-2026-27',
    season_name: 'Season 2026-27',
    start_date: '2026-10-01',
    end_date: '2027-04-30',
    status: 'active',
    target_crushing_tons: 1500000,
    created_at: now
  };

  const units = [
    { id: 'unit-1', unit_number: 1, unit_name: 'Unit 1 - Main Mill', capacity_tcd: 5000, status: 'active' },
    { id: 'unit-2', unit_number: 2, unit_name: 'Unit 2 - Expansion Mill', capacity_tcd: 3500, status: 'active' },
    { id: 'unit-4', unit_number: 4, unit_name: 'Unit 4 - North Mill', capacity_tcd: 3500, status: 'active' },
    { id: 'unit-5', unit_number: 5, unit_name: 'Unit 5 - South Mill', capacity_tcd: 3500, status: 'active' }
  ];

  return {
    crushing_seasons: [season25, season26],
    crushing_units: units,
    crushing_records: [],
    crushing_import_batches: [],
    crushing_import_errors: []
  };
}

// In-memory cache + MongoDB sync with dynamic TTL
let cachedData = null;
let lastCacheTime = 0;
const CACHE_TTL_MS = 3000; // 3-second TTL ensures live data freshness from MongoDB

async function loadData(force = false) {
  const now = Date.now();
  if (!force && cachedData && (now - lastCacheTime < CACHE_TTL_MS)) {
    return cachedData;
  }

  try {
    const fullState = await mongoDb.getCrushingFullState();
    if (fullState && fullState.crushing_seasons && fullState.crushing_seasons.length > 0) {
      cachedData = fullState;
      lastCacheTime = now;
      normalizeDataStructure(cachedData);
      return cachedData;
    }
  } catch (err) {
    console.warn('[CRUSHING_DB] MongoDB load error:', err.message);
  }

  cachedData = getDefaultState();
  lastCacheTime = now;
  normalizeDataStructure(cachedData);
  return cachedData;
}

function normalizeDataStructure(data) {
  if ((!data.crushing_records || data.crushing_records.length === 0) && Array.isArray(data.records) && data.records.length > 0) {
    data.crushing_records = data.records;
  }
  if ((!data.crushing_units || data.crushing_units.length === 0) && Array.isArray(data.units) && data.units.length > 0) {
    data.crushing_units = data.units;
  }
  data.crushing_seasons = data.crushing_seasons || [];
  data.crushing_units = data.crushing_units || [];
  data.crushing_records = data.crushing_records || [];
  data.crushing_import_batches = data.crushing_import_batches || [];
  data.crushing_import_errors = data.crushing_import_errors || [];
  data.records = data.crushing_records;
  data.units = data.crushing_units;
  data.seasons = data.crushing_seasons;

  // Ensure capacities and targets exist
  data.crushing_units.forEach(u => {
    if (u.capacity_tcd === undefined) {
      const match = (u.unit_name || '').match(/(\d+)\s*TCD/i);
      u.capacity_tcd = match ? parseInt(match[1], 10) : 3500;
    }
    u.unit_number = parseInt(u.unit_number || u.unitNumber, 10);
    u.status = u.status || 'active';
  });

  data.crushing_seasons.forEach(s => {
    if (!s.target_crushing_tons) {
      s.target_crushing_tons = s.id.includes('2025') ? 1400000 : 1500000;
    }
  });

  // Ensure records have parsed float numbers and standard keys
  data.crushing_records.forEach(r => {
    r.unit_number = parseInt(r.unit_number || r.unitNumber, 10);
    r.total_crushing = typeof r.total_crushing === 'number'
      ? r.total_crushing
      : (parseFloat(r.total_crushing !== undefined ? r.total_crushing : r.totalCrushing) || 0);
    r.crushing_date = r.crushing_date || r.date;
  });
}

async function saveData() {
  if (!cachedData) return;
  try {
    if (cachedData.crushing_records && cachedData.crushing_records.length > 0) {
      await mongoDb.insertCrushingRecords(cachedData.crushing_records);
    }
    if (cachedData.crushing_seasons && cachedData.crushing_seasons.length > 0) {
      for (const s of cachedData.crushing_seasons) {
        await mongoDb.saveCrushingSeason(s);
      }
    }
    if (cachedData.crushing_units && cachedData.crushing_units.length > 0) {
      for (const u of cachedData.crushing_units) {
        await mongoDb.saveCrushingUnit(u);
      }
    }
  } catch (err) {
    console.warn('[CRUSHING_DB] MongoDB save error:', err.message);
  }
}

// Helper: Determine Season for a date
function findSeasonForDate(dateStr, seasons) {
  if (!dateStr || !Array.isArray(seasons)) return null;
  const match = seasons.find(s => dateStr >= s.start_date && dateStr <= s.end_date);
  if (match) return match;
  return seasons.find(s => s.status === 'active') || seasons[0] || null;
}

// Helper: Calculate ISO Week Number, Year, and Exact Calendar Date Range
function getWeekInfo(dateStr) {
  const d = new Date(dateStr + 'T00:00:00Z');
  const target = new Date(d.valueOf());
  const dayNr = (d.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setUTCMonth(0, 1);
  if (target.getUTCDay() !== 4) {
    target.setUTCMonth(0, 1 + ((4 - target.getUTCDay()) + 7) % 7);
  }
  const weekNum = 1 + Math.ceil((firstThursday - target) / 604800000);
  const weekYear = target.getUTCFullYear();

  // Monday to Sunday calendar dates
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() - dayNr);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  const startStr = monday.toISOString().slice(0, 10);
  const endStr = sunday.toISOString().slice(0, 10);

  const formatShort = (isoStr) => {
    const [y, m, day] = isoStr.split('-');
    const dt = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(day, 10));
    return dt.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  };

  return {
    weekYear,
    weekNum,
    weekKey: `${weekYear}-W${weekNum < 10 ? '0' + weekNum : weekNum}`,
    label: `Week ${weekNum} (${formatShort(startStr)} - ${formatShort(endStr)})`,
    dateRange: `${formatShort(startStr)} - ${formatShort(endStr)}`,
    startDate: startStr,
    endDate: endStr
  };
}

// Filter records helper
function filterRecords(records, filters = {}) {
  let list = records;
  if (filters.startDate) list = list.filter(r => r.crushing_date >= filters.startDate);
  if (filters.endDate) list = list.filter(r => r.crushing_date <= filters.endDate);
  if (filters.seasonId && filters.seasonId !== 'ALL') list = list.filter(r => r.season_id === filters.seasonId);
  if (filters.unitNumber && filters.unitNumber !== 'ALL') list = list.filter(r => r.unit_number === parseInt(filters.unitNumber, 10));
  return list;
}

// =========================================================================
// 1. CENTRALIZED CRUSHING CALCULATION ENGINE
// =========================================================================

/**
 * Calculates complete dashboard analytics with strict numerical precision,
 * distinct operating days, data-completeness / coverage, and dynamic management insights.
 */
async function getDashboardAnalytics(filters = {}) {
  const db = await loadData();
  const seasons = db.crushing_seasons || [];
  const allUnits = (db.crushing_units || []).sort((a, b) => a.unit_number - b.unit_number);
  const activeUnits = allUnits.filter(u => u.status === 'active');
  const activeSeason = seasons.find(s => s.status === 'active') || seasons[0] || null;

  // Filter records
  const filteredRecords = filterRecords(db.crushing_records || [], filters);

  // 1. Total Crushing (Precision sum, rounded to 2 decimals only at presentation)
  const rawTotalCrushing = filteredRecords.reduce((acc, r) => acc + (r.total_crushing || 0), 0);
  const totalCrushing = Math.round(rawTotalCrushing * 100) / 100;

  // 2. Day-wise aggregated totals
  const dailyTotalsMap = {};
  const dailyUnitMap = {}; // date -> { unitNumber: amount }

  filteredRecords.forEach(r => {
    dailyTotalsMap[r.crushing_date] = (dailyTotalsMap[r.crushing_date] || 0) + (r.total_crushing || 0);
    if (!dailyUnitMap[r.crushing_date]) dailyUnitMap[r.crushing_date] = {};
    dailyUnitMap[r.crushing_date][r.unit_number] = (dailyUnitMap[r.crushing_date][r.unit_number] || 0) + (r.total_crushing || 0);
  });

  // Operating dates are distinct dates with confirmed positive production (> 0)
  const operatingDates = Object.keys(dailyTotalsMap)
    .filter(d => dailyTotalsMap[d] > 0)
    .sort();
  const totalOperatingDays = operatingDates.length;

  // 3. Average Daily Crushing
  const avgDailyCrushing = totalOperatingDays > 0 ? Math.round((totalCrushing / totalOperatingDays) * 100) / 100 : 0;

  // 4. Peak & Lowest Daily Crushing (aggregated daily production)
  let highestDaily = { date: null, amount: 0, units: {} };
  let lowestDaily = { date: null, amount: Infinity, units: {} };

  operatingDates.forEach(date => {
    const amt = Math.round(dailyTotalsMap[date] * 100) / 100;
    if (amt > highestDaily.amount) {
      highestDaily = { date, amount: amt, units: dailyUnitMap[date] || {} };
    }
    if (amt < lowestDaily.amount) {
      lowestDaily = { date, amount: amt, units: dailyUnitMap[date] || {} };
    }
  });
  if (lowestDaily.amount === Infinity) lowestDaily.amount = 0;

  // 5. Today's Crushing & In-Progress / Coverage Logic
  const todayCalendarStr = new Date().toISOString().slice(0, 10);
  let todayDate = todayCalendarStr;
  let isCurrentCalendarToday = true;

  // If no records on current calendar date, show latest available operating date with clear indicator
  if (!dailyTotalsMap[todayCalendarStr]) {
    if (operatingDates.length > 0) {
      todayDate = operatingDates[operatingDates.length - 1];
      isCurrentCalendarToday = false;
    }
  }

  const todayRaw = dailyTotalsMap[todayDate] || 0;
  const todayCrushing = Math.round(todayRaw * 100) / 100;

  // Check reporting coverage for todayDate
  const unitsReportedToday = [];
  const unitsMissingToday = [];

  activeUnits.forEach(u => {
    const recVal = (dailyUnitMap[todayDate] && dailyUnitMap[todayDate][u.unit_number] !== undefined)
      ? dailyUnitMap[todayDate][u.unit_number]
      : null;
    if (recVal !== null) {
      unitsReportedToday.push({
        unitNumber: u.unit_number,
        unitName: u.unit_name,
        amount: Math.round(recVal * 100) / 100
      });
    } else {
      unitsMissingToday.push({
        unitNumber: u.unit_number,
        unitName: u.unit_name
      });
    }
  });

  const activeUnitsCount = activeUnits.length;
  const reportedCountToday = unitsReportedToday.length;
  const coveragePercent = activeUnitsCount > 0 ? Math.round((reportedCountToday / activeUnitsCount) * 100) : 0;
  const isTodayPartial = isCurrentCalendarToday || reportedCountToday < activeUnitsCount;

  // 6. Current Season Total Crushing
  const currentSeasonRecs = activeSeason
    ? (db.crushing_records || []).filter(r => r.season_id === activeSeason.id)
    : [];
  const currentSeasonCrushing = Math.round(
    currentSeasonRecs.reduce((acc, r) => acc + (r.total_crushing || 0), 0) * 100
  ) / 100;

  const seasonTargetTons = activeSeason ? (activeSeason.target_crushing_tons || 1500000) : 1500000;
  const seasonProgressPct = seasonTargetTons > 0 ? Math.round((currentSeasonCrushing / seasonTargetTons) * 1000) / 10 : 0;

  // 7. Unit-wise production performance
  const unitStatsMap = {};
  allUnits.forEach(u => {
    unitStatsMap[u.unit_number] = {
      unitNumber: u.unit_number,
      unitName: u.unit_name,
      capacityTcd: u.capacity_tcd || 3500,
      status: u.status,
      color: getUnitColor(u.unit_number),
      totalCrushing: 0,
      reportingDaysSet: new Set(),
      dailyRecords: []
    };
  });

  filteredRecords.forEach(r => {
    const entry = unitStatsMap[r.unit_number];
    if (entry) {
      entry.totalCrushing += (r.total_crushing || 0);
      if (r.total_crushing > 0) entry.reportingDaysSet.add(r.crushing_date);
      entry.dailyRecords.push(r.total_crushing);
    }
  });

  const unitPerformanceList = allUnits.map(u => {
    const item = unitStatsMap[u.unit_number];
    const total = Math.round(item.totalCrushing * 100) / 100;
    const rDays = item.reportingDaysSet.size;
    const avg = rDays > 0 ? Math.round((total / rDays) * 100) / 100 : 0;
    const share = totalCrushing > 0 ? Math.round((total / totalCrushing) * 1000) / 10 : 0;
    const peak = item.dailyRecords.length > 0 ? Math.round(Math.max(...item.dailyRecords) * 100) / 100 : 0;

    return {
      unitNumber: u.unit_number,
      unitName: u.unit_name,
      capacityTcd: u.capacity_tcd || 3500,
      status: u.status,
      color: item.color,
      totalCrushing: total,
      contributionPercentage: share,
      dailyAverage: avg,
      reportingDays: rDays,
      operatingDays: rDays,
      peakDay: peak
    };
  });

  // 8. Management Insights Generation (Directly from verified database facts)
  const insights = generateProductionInsights({
    activeSeason,
    totalCrushing,
    todayDate,
    todayCrushing,
    isTodayPartial,
    isCurrentCalendarToday,
    unitsReportedToday,
    unitsMissingToday,
    activeUnits,
    operatingDates,
    dailyTotalsMap,
    highestDaily,
    unitPerformanceList,
    totalOperatingDays,
    avgDailyCrushing
  });

  // 9. VISUALIZATION 1: Daily Crushing Trend
  const dailyTrendLabels = operatingDates;
  const dailyTrendValues = operatingDates.map(d => Math.round(dailyTotalsMap[d] * 100) / 100);

  // Unit breakdown per date for rich tooltip explanations
  const dailyBreakdownByUnit = {};
  allUnits.forEach(u => {
    dailyBreakdownByUnit[u.unit_number] = operatingDates.map(d => {
      const val = dailyUnitMap[d] && dailyUnitMap[d][u.unit_number] !== undefined ? dailyUnitMap[d][u.unit_number] : null;
      return val !== null ? Math.round(val * 100) / 100 : null;
    });
  });

  // 10. VISUALIZATION 2: Factory Unit Performance (Horizontal Bar Chart)
  const unitChartSortedHighest = [...unitPerformanceList].sort((a, b) => b.totalCrushing - a.totalCrushing);
  const unitChartSortedLowest = [...unitPerformanceList].sort((a, b) => a.totalCrushing - b.totalCrushing);
  const unitChartSortedByNum = [...unitPerformanceList].sort((a, b) => a.unitNumber - b.unitNumber);

  // 11. VISUALIZATION 3: Weekly Crushing Analysis
  const weeklyMap = {};
  filteredRecords.forEach(r => {
    const w = getWeekInfo(r.crushing_date);
    if (!weeklyMap[w.weekKey]) {
      weeklyMap[w.weekKey] = {
        label: w.label,
        dateRange: w.dateRange,
        startDate: w.startDate,
        endDate: w.endDate,
        total: 0,
        daysSet: new Set()
      };
    }
    weeklyMap[w.weekKey].total += (r.total_crushing || 0);
    if (r.total_crushing > 0) weeklyMap[w.weekKey].daysSet.add(r.crushing_date);
  });

  const weekKeys = Object.keys(weeklyMap).sort();
  const weeklyChartData = {
    labels: weekKeys.map(k => weeklyMap[k].label),
    ranges: weekKeys.map(k => weeklyMap[k].dateRange),
    values: weekKeys.map(k => Math.round(weeklyMap[k].total * 100) / 100),
    days: weekKeys.map(k => weeklyMap[k].daysSet.size),
    averages: weekKeys.map(k => {
      const dCount = weeklyMap[k].daysSet.size;
      return dCount > 0 ? Math.round((weeklyMap[k].total / dCount) * 100) / 100 : 0;
    }),
    incompleteFlags: weekKeys.map(k => weeklyMap[k].daysSet.size < 7)
  };

  // 12. VISUALIZATION 4: Monthly Crushing Trend
  const monthlyMap = {};
  filteredRecords.forEach(r => {
    const ym = r.crushing_date.slice(0, 7);
    if (!monthlyMap[ym]) {
      const [y, m] = ym.split('-');
      const dt = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
      monthlyMap[ym] = {
        name: dt.toLocaleString('en-US', { month: 'short', year: 'numeric' }),
        fullName: dt.toLocaleString('en-US', { month: 'long', year: 'numeric' }),
        total: 0,
        daysSet: new Set()
      };
    }
    monthlyMap[ym].total += (r.total_crushing || 0);
    if (r.total_crushing > 0) monthlyMap[ym].daysSet.add(r.crushing_date);
  });

  const monthKeys = Object.keys(monthlyMap).sort();
  const monthlyChartData = {
    labels: monthKeys.map(k => monthlyMap[k].name),
    values: monthKeys.map(k => Math.round(monthlyMap[k].total * 100) / 100),
    days: monthKeys.map(k => monthlyMap[k].daysSet.size),
    averages: monthKeys.map(k => {
      const dCount = monthlyMap[k].daysSet.size;
      return dCount > 0 ? Math.round((monthlyMap[k].total / dCount) * 100) / 100 : 0;
    }),
    isSingleMonth: monthKeys.length <= 1
  };

  // 13. VISUALIZATION 5: Multi-Season Comparison
  const seasonTotalsMap = {};
  const seasonDaysMap = {};
  seasons.forEach(s => {
    seasonTotalsMap[s.id] = 0;
    seasonDaysMap[s.id] = new Set();
  });

  (db.crushing_records || []).forEach(r => {
    if (seasonTotalsMap[r.season_id] !== undefined) {
      seasonTotalsMap[r.season_id] += (r.total_crushing || 0);
      if (r.total_crushing > 0) seasonDaysMap[r.season_id].add(r.crushing_date);
    }
  });

  const seasonComparisonData = {
    labels: seasons.map(s => s.season_name),
    seasons: seasons.map(s => {
      const total = Math.round((seasonTotalsMap[s.id] || 0) * 100) / 100;
      const opDays = seasonDaysMap[s.id] ? seasonDaysMap[s.id].size : 0;
      const avg = opDays > 0 ? Math.round((total / opDays) * 100) / 100 : 0;
      const hasData = total > 0;
      return {
        id: s.id,
        name: s.season_name,
        startDate: s.start_date,
        endDate: s.end_date,
        status: s.status,
        totalCrushing: total,
        operatingDays: opDays,
        dailyAverage: avg,
        hasData,
        displayLabel: hasData ? `${total.toLocaleString()} MT` : 'Historical Data Not Available'
      };
    })
  };

  // 14. VISUALIZATION 6: Cumulative Crushing Trajectory
  let cumulative = 0;
  const cumulativeValues = operatingDates.map(d => {
    cumulative += (dailyTotalsMap[d] || 0);
    return Math.round(cumulative * 100) / 100;
  });

  const cumulativeData = {
    labels: operatingDates,
    values: cumulativeValues,
    seasonTarget: seasonTargetTons,
    currentProgressPct: seasonProgressPct
  };

  // 15. VISUALIZATION 7: Recent Period Comparison (Last 7 Completed Days vs Previous 7 Completed Days)
  // Exclude current date if it is partial/in-progress to avoid distorted comparison
  const completedOperatingDates = isTodayPartial
    ? operatingDates.filter(d => d !== todayDate)
    : operatingDates;

  const current7Dates = completedOperatingDates.slice(-7);
  const previous7Dates = completedOperatingDates.slice(-14, -7);

  const current7Total = Math.round(current7Dates.reduce((s, d) => s + (dailyTotalsMap[d] || 0), 0) * 100) / 100;
  const previous7Total = Math.round(previous7Dates.reduce((s, d) => s + (dailyTotalsMap[d] || 0), 0) * 100) / 100;

  const current7Avg = current7Dates.length > 0 ? Math.round((current7Total / current7Dates.length) * 100) / 100 : 0;
  const previous7Avg = previous7Dates.length > 0 ? Math.round((previous7Total / previous7Dates.length) * 100) / 100 : 0;

  const diffAbsolute = Math.round((current7Total - previous7Total) * 100) / 100;
  const pctChange = previous7Total > 0
    ? Math.round(((current7Total - previous7Total) / previous7Total) * 1000) / 10
    : 0;
  const isGrowth = diffAbsolute >= 0;

  const compDayLabels = current7Dates.map((d, i) => `Day ${i + 1} (${d.slice(5)})`);
  const currentPeriodValues = current7Dates.map(d => Math.round((dailyTotalsMap[d] || 0) * 100) / 100);
  const previousPeriodValues = previous7Dates.map(d => Math.round((dailyTotalsMap[d] || 0) * 100) / 100);

  const recentPeriodComparison = {
    labels: compDayLabels,
    currentValues: currentPeriodValues,
    previousValues: previousPeriodValues,
    currentTotal: current7Total,
    previousTotal: previous7Total,
    currentAvg: current7Avg,
    previousAvg: previous7Avg,
    difference: diffAbsolute,
    percentageChange: pctChange,
    isGrowth,
    partialToday: isTodayPartial ? {
      date: todayDate,
      amount: todayCrushing,
      reportedUnits: reportedCountToday,
      totalUnits: activeUnitsCount,
      isPartial: true
    } : null
  };

  return {
    kpis: {
      totalCrushing,
      todayCrushing,
      todayDate,
      isTodayPartial,
      isCurrentCalendarToday,
      currentSeasonCrushing,
      activeSeasonName: activeSeason ? activeSeason.season_name : 'N/A',
      seasonProgressPct,
      seasonTargetTons,
      avgDailyCrushing,
      highestDaily,
      lowestDaily,
      totalOperatingDays,
      activeUnits: activeUnitsCount,
      unitStats: unitPerformanceList,
      reportingCoverage: {
        expectedUnitsCount: activeUnitsCount,
        reportedUnitsCount: reportedCountToday,
        coveragePercent,
        statusLabel: `${reportedCountToday} of ${activeUnitsCount} active units reported (${coveragePercent}%)`,
        unitsMissing: unitsMissingToday
      }
    },
    insights,
    charts: {
      dailyTrend: {
        labels: dailyTrendLabels,
        values: dailyTrendValues,
        peakDate: highestDaily.date,
        peakAmount: highestDaily.amount,
        unitBreakdown: dailyBreakdownByUnit,
        description: 'Shows how much sugarcane was crushed each day across all factory units.'
      },
      unitPerformance: {
        units: unitPerformanceList,
        sortedByHighest: unitChartSortedHighest,
        sortedByLowest: unitChartSortedLowest,
        sortedByName: unitChartSortedByNum,
        labels: unitChartSortedHighest.map(u => u.unitName),
        values: unitChartSortedHighest.map(u => u.totalCrushing),
        colors: unitChartSortedHighest.map(u => u.color),
        description: 'Production and contribution percentage by active factory unit.'
      },
      weeklyAnalysis: {
        labels: weeklyChartData.labels,
        ranges: weeklyChartData.ranges,
        values: weeklyChartData.values,
        averages: weeklyChartData.averages,
        days: weeklyChartData.days,
        incompleteFlags: weeklyChartData.incompleteFlags,
        description: 'Calendar week production volume and daily operational average.'
      },
      monthlyTrend: {
        labels: monthlyChartData.labels,
        values: monthlyChartData.values,
        averages: monthlyChartData.averages,
        days: monthlyChartData.days,
        isSingleMonth: monthlyChartData.isSingleMonth,
        description: 'Monthly production volume and operational days.'
      },
      seasonComparison: {
        labels: seasonComparisonData.labels,
        seasons: seasonComparisonData.seasons,
        values: seasonComparisonData.seasons.map(s => s.totalCrushing),
        description: 'Comparative production benchmark across factory crushing seasons.'
      },
      cumulativeCrushing: {
        labels: cumulativeData.labels,
        values: cumulativeData.values,
        targetTons: cumulativeData.seasonTarget,
        progressPct: cumulativeData.currentProgressPct,
        description: 'Shows how much sugarcane the factory has crushed since the season started.'
      },
      recentPeriodComparison: {
        labels: recentPeriodComparison.labels,
        current: recentPeriodComparison.currentValues,
        previous: recentPeriodComparison.previousValues,
        summary: recentPeriodComparison,
        description: 'Comparison of latest 7 completed operating days vs previous 7 completed days.'
      },
      dayWiseComparison: {
        labels: recentPeriodComparison.labels,
        current: recentPeriodComparison.currentValues,
        previous: recentPeriodComparison.previousValues,
        summary: recentPeriodComparison,
        description: 'Comparison of latest 7 completed operating days vs previous 7 completed days.'
      }
    },
    meta: {
      seasons,
      units: allUnits,
      activeUnits,
      reconciliation: {
        sourceRecordsCount: filteredRecords.length,
        totalAcceptedCrushing: totalCrushing,
        lastUpdated: new Date().toISOString()
      }
    }
  };
}

/**
 * Generate factual management insights based on verified mathematical facts.
 * Never creates fabricated or speculative insights.
 */
function generateProductionInsights(params) {
  const {
    activeSeason,
    totalCrushing,
    todayDate,
    todayCrushing,
    isTodayPartial,
    unitsMissingToday,
    operatingDates,
    dailyTotalsMap,
    highestDaily,
    unitPerformanceList
  } = params;

  const facts = [];
  const missingDataAlerts = [];
  const operationalNotices = [];

  // Fact 1: Top performing unit
  const activeReportedUnits = unitPerformanceList.filter(u => u.totalCrushing > 0);
  if (activeReportedUnits.length > 0) {
    const topUnit = [...activeReportedUnits].sort((a, b) => b.totalCrushing - a.totalCrushing)[0];
    facts.push({
      title: 'Top Performing Factory Unit',
      message: `${topUnit.unitName} recorded the highest crushing with ${topUnit.totalCrushing.toLocaleString()} MT (${topUnit.contributionPercentage}% of total production).`,
      type: 'success',
      unitNumber: topUnit.unitNumber
    });
  }

  // Fact 2: Peak production day
  if (highestDaily && highestDaily.date && highestDaily.amount > 0) {
    const dt = new Date(highestDaily.date + 'T00:00:00Z');
    const dateFormatted = dt.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });
    facts.push({
      title: 'Peak Production Day',
      message: `${dateFormatted} recorded the highest daily factory crushing with ${highestDaily.amount.toLocaleString()} MT.`,
      type: 'info'
    });
  }

  // Fact 3: Day-over-day production trend (compare latest 2 completed dates)
  if (operatingDates.length >= 2) {
    // Determine the latest two completed dates
    const completedDates = isTodayPartial ? operatingDates.filter(d => d !== todayDate) : operatingDates;
    if (completedDates.length >= 2) {
      const dLatest = completedDates[completedDates.length - 1];
      const dPrior = completedDates[completedDates.length - 2];
      const valLatest = dailyTotalsMap[dLatest] || 0;
      const valPrior = dailyTotalsMap[dPrior] || 0;

      if (valPrior > 0) {
        const diff = valLatest - valPrior;
        const changePct = Math.round((Math.abs(diff) / valPrior) * 1000) / 10;
        const dtLatest = new Date(dLatest + 'T00:00:00Z').toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
        const dtPrior = new Date(dPrior + 'T00:00:00Z').toLocaleDateString('en-US', { day: 'numeric', month: 'short' });

        if (diff > 0) {
          facts.push({
            title: 'Daily Production Momentum',
            message: `Daily crushing increased by ${changePct}% on ${dtLatest} (${valLatest.toLocaleString()} MT) compared with ${dtPrior} (${valPrior.toLocaleString()} MT).`,
            type: 'success'
          });
        } else if (diff < 0) {
          facts.push({
            title: 'Daily Production Dip',
            message: `Daily crushing decreased by ${changePct}% on ${dtLatest} (${valLatest.toLocaleString()} MT) compared with ${dtPrior} (${valPrior.toLocaleString()} MT).`,
            type: 'warning'
          });
        }
      }
    }
  }

  // Alert 1: Units missing today's report
  if (unitsMissingToday && unitsMissingToday.length > 0) {
    const unitNames = unitsMissingToday.map(u => u.unitName).join(', ');
    missingDataAlerts.push({
      title: 'Missing Daily Production Submission',
      message: `${unitNames} ${unitsMissingToday.length === 1 ? 'has' : 'have'} not submitted production data for ${todayDate}.`,
      severity: 'high'
    });
  }

  // Alert 2: Units with zero season production
  const zeroProductionUnits = unitPerformanceList.filter(u => u.status === 'active' && u.totalCrushing === 0);
  if (zeroProductionUnits.length > 0) {
    const names = zeroProductionUnits.map(u => u.unitName).join(', ');
    missingDataAlerts.push({
      title: 'No Recorded Production This Season',
      message: `${names} ${zeroProductionUnits.length === 1 ? 'has' : 'have'} no submitted production records for ${activeSeason ? activeSeason.season_name : 'the active season'}.`,
      severity: 'medium'
    });
  }

  // Operational Notice 1: Incomplete current day
  if (isTodayPartial) {
    operationalNotices.push({
      title: 'Current Day In-Progress',
      message: `Production for ${todayDate} (${todayCrushing.toLocaleString()} MT) is currently in-progress; final daily total is pending remaining unit reports.`,
      type: 'info'
    });
  }

  return {
    facts,
    missingDataAlerts,
    operationalNotices
  };
}

// =========================================================================
// 2. DETAILED REPORT GENERATION ENGINE (WITH EXPLICIT DATA STATES)
// =========================================================================

/**
 * Day-wise report distinguishing:
 * - 'reported' (>0 MT)
 * - 'zero_production' (confirmed 0 MT)
 * - 'no_data' (no submission)
 */
async function getDayWiseReport(filters = {}) {
  const db = await loadData();
  const allUnits = (db.crushing_units || []).sort((a, b) => a.unit_number - b.unit_number);
  const filteredDaily = filterRecords(db.crushing_records || [], filters);

  // Group records by date and unit
  const dateMap = {};
  filteredDaily.forEach(r => {
    if (!dateMap[r.crushing_date]) {
      dateMap[r.crushing_date] = {
        date: r.crushing_date,
        season_id: r.season_id,
        units: {},
        total: 0
      };
    }
    dateMap[r.crushing_date].units[r.unit_number] = r.total_crushing;
    dateMap[r.crushing_date].total += (r.total_crushing || 0);
  });

  const sortedDates = Object.keys(dateMap).sort().reverse();
  const rows = sortedDates.map(d => {
    const item = dateMap[d];
    const total = Math.round(item.total * 100) / 100;

    const unitCells = {};
    allUnits.forEach(u => {
      const val = item.units[u.unit_number];
      if (val !== undefined && val !== null) {
        if (val > 0) {
          unitCells[u.unit_number] = {
            value: Math.round(val * 100) / 100,
            status: 'reported',
            display: `${(Math.round(val * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`
          };
        } else {
          unitCells[u.unit_number] = {
            value: 0,
            status: 'zero_production',
            display: '0.00 MT (Zero)'
          };
        }
      } else {
        unitCells[u.unit_number] = {
          value: null,
          status: 'no_data',
          display: 'No Data'
        };
      }
    });

    return {
      date: d,
      units: unitCells,
      totalCrushing: total
    };
  });

  const totalSum = Math.round(rows.reduce((acc, r) => acc + r.totalCrushing, 0) * 100) / 100;
  const avg = rows.length > 0 ? Math.round((totalSum / rows.length) * 100) / 100 : 0;
  const max = rows.length > 0 ? Math.max(...rows.map(r => r.totalCrushing)) : 0;
  const min = rows.length > 0 ? Math.min(...rows.map(r => r.totalCrushing)) : 0;

  return {
    rows,
    units: allUnits,
    summary: {
      totalOperatingDays: rows.length,
      totalCrushing: totalSum,
      averageCrushing: avg,
      highestCrushing: max,
      lowestCrushing: min
    }
  };
}

/**
 * Week-wise report with explicit calendar date ranges and dynamic N units
 */
async function getWeekWiseReport(filters = {}) {
  const db = await loadData();
  const allUnits = (db.crushing_units || []).sort((a, b) => a.unit_number - b.unit_number);
  const filteredDaily = filterRecords(db.crushing_records || [], filters);

  const weekMap = {};
  filteredDaily.forEach(r => {
    const w = getWeekInfo(r.crushing_date);
    if (!weekMap[w.weekKey]) {
      weekMap[w.weekKey] = {
        weekKey: w.weekKey,
        weekNum: w.weekNum,
        weekYear: w.weekYear,
        label: w.label,
        dateRange: w.dateRange,
        startDate: w.startDate,
        endDate: w.endDate,
        totalCrushing: 0,
        dayMap: {},
        unitTotals: {}
      };
    }
    weekMap[w.weekKey].totalCrushing += (r.total_crushing || 0);
    weekMap[w.weekKey].dayMap[r.crushing_date] = (weekMap[w.weekKey].dayMap[r.crushing_date] || 0) + (r.total_crushing || 0);
    weekMap[w.weekKey].unitTotals[r.unit_number] = (weekMap[w.weekKey].unitTotals[r.unit_number] || 0) + (r.total_crushing || 0);
  });

  const sortedWeeks = Object.keys(weekMap).sort().reverse();
  const rows = sortedWeeks.map(k => {
    const item = weekMap[k];
    const operatingDays = Object.keys(item.dayMap).length;
    const total = Math.round(item.totalCrushing * 100) / 100;
    const dailyAvg = operatingDays > 0 ? Math.round((total / operatingDays) * 100) / 100 : 0;

    const unitValues = {};
    allUnits.forEach(u => {
      const val = item.unitTotals[u.unit_number];
      unitValues[u.unit_number] = val !== undefined ? Math.round(val * 100) / 100 : null;
    });

    return {
      weekKey: item.weekKey,
      label: item.label,
      dateRange: item.dateRange,
      startDate: item.startDate,
      endDate: item.endDate,
      operatingDays,
      isIncomplete: operatingDays < 7,
      totalCrushing: total,
      dailyAverage: dailyAvg,
      units: unitValues
    };
  });

  return { rows, units: allUnits };
}

/**
 * Month-wise report
 */
async function getMonthWiseReport(filters = {}) {
  const db = await loadData();
  const allUnits = (db.crushing_units || []).sort((a, b) => a.unit_number - b.unit_number);
  const filteredDaily = filterRecords(db.crushing_records || [], filters);

  const monthMap = {};
  filteredDaily.forEach(r => {
    const ym = r.crushing_date.slice(0, 7);
    if (!monthMap[ym]) {
      const [year, month] = ym.split('-');
      const dt = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
      monthMap[ym] = {
        monthKey: ym,
        monthName: dt.toLocaleString('en-US', { month: 'long', year: 'numeric' }),
        totalCrushing: 0,
        operatingDaysSet: new Set(),
        unitTotals: {}
      };
    }
    monthMap[ym].totalCrushing += (r.total_crushing || 0);
    if (r.total_crushing > 0) monthMap[ym].operatingDaysSet.add(r.crushing_date);
    monthMap[ym].unitTotals[r.unit_number] = (monthMap[ym].unitTotals[r.unit_number] || 0) + (r.total_crushing || 0);
  });

  const sortedMonths = Object.keys(monthMap).sort().reverse();
  const rows = sortedMonths.map(k => {
    const item = monthMap[k];
    const days = item.operatingDaysSet.size;
    const total = Math.round(item.totalCrushing * 100) / 100;
    const avg = days > 0 ? Math.round((total / days) * 100) / 100 : 0;

    const unitValues = {};
    allUnits.forEach(u => {
      const val = item.unitTotals[u.unit_number];
      unitValues[u.unit_number] = val !== undefined ? Math.round(val * 100) / 100 : null;
    });

    return {
      monthKey: item.monthKey,
      monthName: item.monthName,
      operatingDays: days,
      totalCrushing: total,
      dailyAverage: avg,
      units: unitValues
    };
  });

  return { rows, units: allUnits };
}

/**
 * Season-wise comparison report (handles missing data as "Historical Data Not Available")
 */
async function getSeasonWiseReport() {
  const db = await loadData();
  const seasons = db.crushing_seasons || [];
  const allUnits = (db.crushing_units || []).sort((a, b) => a.unit_number - b.unit_number);

  const seasonMap = {};
  seasons.forEach(s => {
    seasonMap[s.id] = {
      season: s,
      totalCrushing: 0,
      operatingDaysSet: new Set(),
      unitTotals: {},
      dailyTotals: {}
    };
  });

  (db.crushing_records || []).forEach(r => {
    if (seasonMap[r.season_id]) {
      const entry = seasonMap[r.season_id];
      entry.totalCrushing += (r.total_crushing || 0);
      if (r.total_crushing > 0) entry.operatingDaysSet.add(r.crushing_date);
      entry.unitTotals[r.unit_number] = (entry.unitTotals[r.unit_number] || 0) + (r.total_crushing || 0);
      entry.dailyTotals[r.crushing_date] = (entry.dailyTotals[r.crushing_date] || 0) + (r.total_crushing || 0);
    }
  });

  const rows = seasons.map(s => {
    const item = seasonMap[s.id];
    const days = item.operatingDaysSet.size;
    const total = Math.round(item.totalCrushing * 100) / 100;
    const avg = days > 0 ? Math.round((total / days) * 100) / 100 : 0;

    const dailyVals = Object.values(item.dailyTotals);
    const highest = dailyVals.length ? Math.round(Math.max(...dailyVals) * 100) / 100 : 0;
    const lowest = dailyVals.length ? Math.round(Math.min(...dailyVals) * 100) / 100 : 0;

    const unitValues = {};
    allUnits.forEach(u => {
      const val = item.unitTotals[u.unit_number];
      unitValues[u.unit_number] = val !== undefined ? Math.round(val * 100) / 100 : null;
    });

    return {
      seasonId: s.id,
      seasonName: s.season_name,
      startDate: s.start_date,
      endDate: s.end_date,
      status: s.status,
      hasData: total > 0,
      totalCrushing: total,
      operatingDays: days,
      dailyAverage: avg,
      highestDay: highest,
      lowestDay: lowest,
      units: unitValues
    };
  });

  return { rows, units: allUnits };
}

/**
 * Unit-wise crushing report
 */
async function getUnitWiseReport(filters = {}) {
  const db = await loadData();
  const allUnits = (db.crushing_units || []).sort((a, b) => a.unit_number - b.unit_number);
  const filteredDaily = filterRecords(db.crushing_records || [], filters);

  const totalAllUnits = filteredDaily.reduce((acc, r) => acc + (r.total_crushing || 0), 0);

  const unitStats = {};
  allUnits.forEach(u => {
    unitStats[u.unit_number] = {
      unitNumber: u.unit_number,
      unitName: u.unit_name,
      capacityTcd: u.capacity_tcd || 3500,
      status: u.status,
      totalCrushing: 0,
      operatingDaysSet: new Set(),
      dailyTotals: []
    };
  });

  filteredDaily.forEach(r => {
    if (unitStats[r.unit_number]) {
      unitStats[r.unit_number].totalCrushing += (r.total_crushing || 0);
      if (r.total_crushing > 0) unitStats[r.unit_number].operatingDaysSet.add(r.crushing_date);
      unitStats[r.unit_number].dailyTotals.push(r.total_crushing || 0);
    }
  });

  const rows = allUnits.map(u => {
    const item = unitStats[u.unit_number];
    const total = Math.round(item.totalCrushing * 100) / 100;
    const days = item.operatingDaysSet.size;
    const avg = days > 0 ? Math.round((total / days) * 100) / 100 : 0;
    const share = totalAllUnits > 0 ? Math.round((total / totalAllUnits) * 1000) / 10 : 0;
    const highest = item.dailyTotals.length ? Math.round(Math.max(...item.dailyTotals) * 100) / 100 : 0;

    return {
      unitNumber: u.unit_number,
      unitName: u.unit_name,
      capacityTcd: u.capacity_tcd || 3500,
      status: u.status,
      totalCrushing: total,
      operatingDays: days,
      dailyAverage: avg,
      contributionPercentage: share,
      highestDay: highest
    };
  });

  return {
    rows,
    factoryTotal: Math.round(totalAllUnits * 100) / 100
  };
}

// =========================================================================
// 3. EXCEL IMPORT & DATA RECONCILIATION ENGINE
// =========================================================================

async function previewExcelImport(buffer, filename) {
  const db = await loadData();
  const workbook = xlsx.read(buffer, { type: 'buffer', cellDates: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('The uploaded Excel workbook contains no sheets.');
  }

  const worksheet = workbook.Sheets[sheetName];
  const rows2D = xlsx.utils.sheet_to_json(worksheet, { header: 1, defval: '', raw: false });

  if (!rows2D || rows2D.length === 0) {
    throw new Error('The uploaded sheet is empty.');
  }

  const dateCandidates = ['date', 'crushingdate', 'crushdate', 'dt', 'day', 'operatingdate', 'tarikh'];
  const unitCandidates = ['unitnumber', 'unitno', 'unit', 'factoryunit', 'plant', 'karkhana', 'mill'];
  const crushingCandidates = ['totalcrushing', 'crushing', 'crush', 'crushqty', 'quantity', 'qty', 'tonnes', 'tonne', 'tons', 'ton', 'mt', 'canecrushed', 'cane', 'weight'];

  const matchCandidate = (val, candidates) => {
    if (!val) return false;
    const norm = String(val).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    return candidates.some(c => norm.includes(c));
  };

  // Find header row index
  let headerRowIdx = -1;
  let dateColIdx = -1;
  let unitColIdx = -1;
  let crushingColIdx = -1;

  for (let r = 0; r < Math.min(rows2D.length, 10); r++) {
    const row = rows2D[r];
    if (!Array.isArray(row)) continue;
    let dIdx = -1, uIdx = -1, cIdx = -1;
    row.forEach((cell, c) => {
      if (dIdx === -1 && matchCandidate(cell, dateCandidates)) dIdx = c;
      else if (uIdx === -1 && matchCandidate(cell, unitCandidates)) uIdx = c;
      else if (cIdx === -1 && matchCandidate(cell, crushingCandidates)) cIdx = c;
    });

    if (dIdx !== -1 && cIdx !== -1) {
      headerRowIdx = r;
      dateColIdx = dIdx;
      unitColIdx = uIdx; // can be -1 if only 1 unit or omitted
      crushingColIdx = cIdx;
      break;
    }
  }

  // Fallback: If 2D search didn't find headers, try standard sheet_to_json object keys
  let rawRows = [];
  let dateKey = null, unitKey = null, crushingKey = null;

  if (headerRowIdx !== -1) {
    const headerRow = rows2D[headerRowIdx];
    dateKey = String(headerRow[dateColIdx] || 'Date').trim();
    unitKey = unitColIdx !== -1 ? String(headerRow[unitColIdx] || 'Unit Number').trim() : 'Unit Number';
    crushingKey = String(headerRow[crushingColIdx] || 'Total Crushing').trim();

    for (let r = headerRowIdx + 1; r < rows2D.length; r++) {
      const row = rows2D[r];
      if (!Array.isArray(row) || row.every(c => c === '' || c === null || c === undefined)) continue;
      const obj = {};
      obj[dateKey] = row[dateColIdx];
      obj[unitKey] = unitColIdx !== -1 ? row[unitColIdx] : 1;
      obj[crushingKey] = row[crushingColIdx];
      rawRows.push(obj);
    }
  } else {
    rawRows = xlsx.utils.sheet_to_json(worksheet, { defval: '', raw: false });
    if (!rawRows || rawRows.length === 0) {
      throw new Error('The uploaded sheet is empty.');
    }
    const sample = rawRows[0];
    const keys = Object.keys(sample);

    const findKey = (candidates) => {
      return keys.find(k => {
        const normalized = k.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        return candidates.some(c => normalized.includes(c));
      });
    };

    dateKey = findKey(dateCandidates);
    unitKey = findKey(unitCandidates);
    crushingKey = findKey(crushingCandidates);

    if (!dateKey || !crushingKey) {
      throw new Error(
        `Invalid Excel format. Required columns: "Date", "Unit Number" (optional), "Total Crushing". Found columns: ${keys.join(', ')}`
      );
    }
  }

  const validRows = [];
  const duplicateRows = [];
  const errorRows = [];
  const fileSeen = new Set();
  const dbSeen = new Map();

  (db.crushing_records || []).forEach(r => {
    dbSeen.set(`${r.crushing_date}_${r.unit_number}`, r);
  });

  let totalProposedCrushing = 0;
  const parsedPreview = [];

  rawRows.forEach((row, idx) => {
    const rowNum = idx + (headerRowIdx !== -1 ? headerRowIdx + 2 : 2);
    const rawDate = row[dateKey];
    const rawUnit = unitKey ? row[unitKey] : 1;
    const rawCrushing = row[crushingKey];

    let formattedDate = null;
    if (rawDate !== undefined && rawDate !== null && rawDate !== '') {
      if (rawDate instanceof Date && !isNaN(rawDate)) {
        const y = rawDate.getFullYear();
        const m = String(rawDate.getMonth() + 1).padStart(2, '0');
        const d = String(rawDate.getDate()).padStart(2, '0');
        formattedDate = `${y}-${m}-${d}`;
      } else {
        const str = String(rawDate).trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
          formattedDate = str;
        } else if (/^\d{1,2}[-\/.]\d{1,2}[-\/.]\d{4}$/.test(str)) {
          const parts = str.split(/[-\/.]/);
          const d = parts[0].padStart(2, '0');
          const m = parts[1].padStart(2, '0');
          const y = parts[2];
          formattedDate = `${y}-${m}-${d}`;
        } else if (!isNaN(Number(str)) && Number(str) > 20000 && Number(str) < 70000) {
          // Excel serial date number
          const dateFromSerial = new Date(Math.round((Number(str) - 25569) * 86400 * 1000));
          if (!isNaN(dateFromSerial.getTime())) {
            const y = dateFromSerial.getUTCFullYear();
            const m = String(dateFromSerial.getUTCMonth() + 1).padStart(2, '0');
            const d = String(dateFromSerial.getUTCDate()).padStart(2, '0');
            formattedDate = `${y}-${m}-${d}`;
          }
        } else {
          const parsed = new Date(str);
          if (!isNaN(parsed.getTime())) {
            const y = parsed.getFullYear();
            const m = String(parsed.getMonth() + 1).padStart(2, '0');
            const d = String(parsed.getDate()).padStart(2, '0');
            formattedDate = `${y}-${m}-${d}`;
          }
        }
      }
    }

    let unitNum = 1;
    if (rawUnit !== undefined && rawUnit !== null && rawUnit !== '') {
      const match = String(rawUnit).match(/\d+/);
      if (match) unitNum = parseInt(match[0], 10);
    }

    let crushingVal = null;
    if (rawCrushing !== undefined && rawCrushing !== null && rawCrushing !== '') {
      const cleanNum = String(rawCrushing).replace(/,/g, '').trim();
      const num = parseFloat(cleanNum);
      if (!isNaN(num) && num >= 0) {
        crushingVal = Math.round(num * 100) / 100;
      }
    }

    const rowObj = {
      rowNumber: rowNum,
      date: formattedDate,
      unitNumber: unitNum,
      totalCrushing: crushingVal,
      status: 'valid',
      errorMessage: null,
      isDbDuplicate: false,
      existingRecord: null
    };

    const registeredUnits = (db.crushing_units || []).map(u => u.unit_number ?? u.unitNumber);

    if (!formattedDate) {
      rowObj.status = 'error';
      rowObj.errorMessage = `Invalid Date: "${rawDate}"`;
      errorRows.push(rowObj);
    } else if (unitNum === null || unitNum <= 0) {
      rowObj.status = 'error';
      rowObj.errorMessage = `Invalid Unit Number: "${rawUnit}"`;
      errorRows.push(rowObj);
    } else if (registeredUnits.length > 0 && !registeredUnits.includes(unitNum)) {
      rowObj.status = 'error';
      rowObj.errorMessage = `Unit Number ${unitNum} is not a registered factory unit. Valid units: ${registeredUnits.join(', ')}`;
      errorRows.push(rowObj);
    } else if (crushingVal === null || crushingVal < 0) {
      rowObj.status = 'error';
      rowObj.errorMessage = `Invalid Crushing Quantity: "${rawCrushing}"`;
      errorRows.push(rowObj);
    } else {
      const comboKey = `${formattedDate}_${unitNum}`;
      if (fileSeen.has(comboKey)) {
        rowObj.status = 'duplicate';
        rowObj.errorMessage = `Duplicate inside upload file for Date ${formattedDate} and Unit ${unitNum}`;
        duplicateRows.push(rowObj);
      } else {
        fileSeen.add(comboKey);
        if (dbSeen.has(comboKey)) {
          rowObj.status = 'duplicate';
          rowObj.isDbDuplicate = true;
          rowObj.existingRecord = dbSeen.get(comboKey);
          rowObj.errorMessage = `Record already exists in database with ${dbSeen.get(comboKey).total_crushing} MT`;
          duplicateRows.push(rowObj);
        } else {
          rowObj.status = 'valid';
          validRows.push(rowObj);
          totalProposedCrushing += crushingVal;
        }
      }
    }

    parsedPreview.push(rowObj);
  });

  return {
    filename,
    totalRows: rawRows.length,
    validRows,
    duplicateRows,
    errorRows,
    validCount: validRows.length,
    duplicateCount: duplicateRows.length,
    failedCount: errorRows.length,
    totalProposedCrushing: Math.round(totalProposedCrushing * 100) / 100,
    columns: { dateKey, unitKey, crushingKey },
    preview: parsedPreview.slice(0, 100),
    allRows: parsedPreview
  };
}

async function commitExcelImport({ allRows, filename, duplicateStrategy = 'skip', importedBy = 'admin' }) {
  const db = await loadData();
  const now = new Date().toISOString();
  const batchId = uuidv4();

  let successfulRows = 0;
  let duplicateCount = 0;
  let failedRows = 0;
  let totalImportedCrushing = 0;

  const recordsToInsert = [];
  const errorsToInsert = [];

  for (const row of allRows) {
    if (row.status === 'error') {
      failedRows++;
      errorsToInsert.push({
        id: uuidv4(),
        import_batch_id: batchId,
        row_number: row.rowNumber,
        row_data: { date: row.date, unit: row.unitNumber, crushing: row.totalCrushing },
        error_message: row.errorMessage
      });
      continue;
    }

    if (row.status === 'duplicate') {
      duplicateCount++;
      if (duplicateStrategy === 'overwrite' && row.isDbDuplicate) {
        const existingIdx = (db.crushing_records || []).findIndex(
          r => r.crushing_date === row.date && r.unit_number === row.unitNumber
        );
        if (existingIdx !== -1) {
          db.crushing_records[existingIdx].total_crushing = row.totalCrushing;
          db.crushing_records[existingIdx].updated_at = now;
          db.crushing_records[existingIdx].import_batch_id = batchId;
          successfulRows++;
          totalImportedCrushing += row.totalCrushing;
        }
      } else {
        errorsToInsert.push({
          id: uuidv4(),
          import_batch_id: batchId,
          row_number: row.rowNumber,
          row_data: { date: row.date, unit: row.unitNumber, crushing: row.totalCrushing },
          error_message: row.errorMessage || 'Duplicate record skipped'
        });
      }
      continue;
    }

    // Verify unit is a configured factory unit
    const existingUnit = (db.crushing_units || []).find(u => (u.unit_number ?? u.unitNumber) === row.unitNumber);
    if (!existingUnit) {
      failedRows++;
      errorsToInsert.push({
        id: uuidv4(),
        import_batch_id: batchId,
        row_number: row.rowNumber,
        row_data: { date: row.date, unit: row.unitNumber, crushing: row.totalCrushing },
        error_message: `Cannot import record: Unit ${row.unitNumber} is not a registered factory unit.`
      });
      continue;
    }

    const season = findSeasonForDate(row.date, db.crushing_seasons);
    recordsToInsert.push({
      id: uuidv4(),
      crushing_date: row.date,
      unit_number: row.unitNumber,
      total_crushing: row.totalCrushing,
      season_id: season ? season.id : 'season-2026-27',
      import_batch_id: batchId,
      created_at: now,
      updated_at: now
    });
    successfulRows++;
    totalImportedCrushing += row.totalCrushing;
  }

  db.crushing_records = db.crushing_records || [];
  db.crushing_records.push(...recordsToInsert);

  db.crushing_import_errors = db.crushing_import_errors || [];
  db.crushing_import_errors.push(...errorsToInsert);

  const batchRecord = {
    id: batchId,
    file_name: filename,
    total_rows: allRows.length,
    successful_rows: successfulRows,
    failed_rows: failedRows,
    duplicate_rows: duplicateCount,
    total_crushing_mt: Math.round(totalImportedCrushing * 100) / 100,
    imported_at: now,
    imported_by: importedBy
  };

  db.crushing_import_batches = db.crushing_import_batches || [];
  db.crushing_import_batches.unshift(batchRecord);

  try {
    await mongoDb.insertCrushingRecords(recordsToInsert);
    await mongoDb.saveCrushingBatch(batchRecord, errorsToInsert);
  } catch (e) {
    console.warn('[CRUSHING_DB] MongoDB batch commit error:', e.message);
  }
  await saveData();

  return batchRecord;
}

// Generate Excel Sample Template
function generateSampleTemplate() {
  const wb = xlsx.utils.book_new();
  const sampleData = [
    { 'Date': '2026-10-25', 'Unit Number': 1, 'Total Crushing': 4850.50 },
    { 'Date': '2026-10-25', 'Unit Number': 2, 'Total Crushing': 3320.25 },
    { 'Date': '2026-10-25', 'Unit Number': 4, 'Total Crushing': 3100.00 },
    { 'Date': '2026-10-25', 'Unit Number': 5, 'Total Crushing': 3020.65 }
  ];
  const ws = xlsx.utils.json_to_sheet(sampleData);
  xlsx.utils.book_append_sheet(wb, ws, 'Crushing Data');
  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

// Export Failed Records for a batch as Excel
async function exportBatchErrors(batchId) {
  const db = await loadData();
  const errors = (db.crushing_import_errors || []).filter(e => e.import_batch_id === batchId);

  const rows = errors.map(e => ({
    'Row Number': e.row_number,
    'Date': e.row_data ? e.row_data.date : '',
    'Unit Number': e.row_data ? e.row_data.unit : '',
    'Total Crushing': e.row_data ? e.row_data.crushing : '',
    'Error Message': e.error_message
  }));

  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.json_to_sheet(rows.length ? rows : [{ 'Message': 'No errors found for this batch.' }]);
  xlsx.utils.book_append_sheet(wb, ws, 'Failed Records');
  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

// Export All Filtered Crushing Data to Excel
async function exportFilteredDataExcel(filters = {}) {
  const db = await loadData();
  const filteredDaily = filterRecords(db.crushing_records || [], filters);

  const rows = filteredDaily.map(r => ({
    'Date': r.crushing_date,
    'Unit Number': r.unit_number,
    'Total Crushing (MT)': r.total_crushing,
    'Season': (db.crushing_seasons.find(s => s.id === r.season_id) || {}).season_name || r.season_id,
    'Import Batch': r.import_batch_id || 'Direct',
    'Created At': r.created_at
  }));

  const wb = xlsx.utils.book_new();
  const ws = xlsx.utils.json_to_sheet(rows);
  xlsx.utils.book_append_sheet(wb, ws, 'Crushing Report');
  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

// =========================================================================
// 4. FACTORY UNIT MANAGEMENT (DYNAMIC N UNITS)
// =========================================================================

async function getUnits() {
  const db = await loadData();
  return (db.crushing_units || []).sort((a, b) => a.unit_number - b.unit_number);
}

async function addUnit({ unit_number, unit_name, capacity_tcd, status = 'active' }) {
  const db = await loadData();
  const uNum = parseInt(unit_number, 10);
  if (isNaN(uNum) || uNum <= 0) {
    throw new Error('Unit number must be a positive integer (e.g., 1, 2, 3...)');
  }

  const existing = (db.crushing_units || []).find(u => u.unit_number === uNum);
  if (existing) {
    throw new Error(`Unit ${uNum} already exists in configuration.`);
  }

  const cap = parseFloat(capacity_tcd);
  const newUnit = {
    id: `unit-${uNum}`,
    unit_number: uNum,
    unit_name: unit_name && unit_name.trim() ? unit_name.trim() : `Unit ${uNum}`,
    capacity_tcd: !isNaN(cap) && cap > 0 ? cap : 3500,
    status: status || 'active'
  };

  db.crushing_units = db.crushing_units || [];
  db.crushing_units.push(newUnit);
  db.crushing_units.sort((a, b) => a.unit_number - b.unit_number);

  try {
    await mongoDb.saveCrushingUnit(newUnit);
  } catch (e) {
    console.warn('[CRUSHING_DB] MongoDB save unit warning:', e.message);
  }

  await saveData();
  return newUnit;
}

async function updateUnit(unitId, updates) {
  const db = await loadData();
  const idx = (db.crushing_units || []).findIndex(
    u => u.id === unitId || u.unit_number === parseInt(unitId, 10)
  );
  if (idx === -1) throw new Error('Unit not found');

  const unit = db.crushing_units[idx];
  if (updates.unit_name) unit.unit_name = updates.unit_name.trim();
  if (updates.status) unit.status = updates.status;
  if (updates.capacity_tcd !== undefined) {
    const c = parseFloat(updates.capacity_tcd);
    if (!isNaN(c) && c > 0) unit.capacity_tcd = c;
  }
  if (updates.unit_number) {
    const newNum = parseInt(updates.unit_number, 10);
    if (!isNaN(newNum) && newNum > 0) {
      unit.unit_number = newNum;
    }
  }

  try {
    await mongoDb.saveCrushingUnit(unit);
  } catch (e) {
    console.warn('[CRUSHING_DB] MongoDB update unit warning:', e.message);
  }

  await saveData();
  return unit;
}

async function deleteUnit(unitId) {
  const db = await loadData();
  const idx = (db.crushing_units || []).findIndex(
    u => u.id === unitId || u.unit_number === parseInt(unitId, 10)
  );
  if (idx === -1) throw new Error('Unit not found');

  const unit = db.crushing_units[idx];
  db.crushing_units.splice(idx, 1);

  try {
    await mongoDb.deleteCrushingUnit(unit.id);
  } catch (e) {
    console.warn('[CRUSHING_DB] MongoDB delete unit warning:', e.message);
  }

  await saveData();
  return { success: true, deletedUnit: unit };
}

async function clearCrushingData() {
  await mongoDb.clearCrushingTestData();
  if (cachedData) {
    cachedData.crushing_records = [];
    cachedData.records = [];
    cachedData.crushing_import_batches = [];
    cachedData.crushing_import_errors = [];
  }
  return true;
}

module.exports = {
  loadData,
  saveData,
  clearCrushingData,
  previewExcelImport,
  commitExcelImport,
  generateSampleTemplate,
  exportBatchErrors,
  getUnits,
  addUnit,
  updateUnit,
  deleteUnit,
  getDashboardAnalytics,
  getDayWiseReport,
  getWeekWiseReport,
  getMonthWiseReport,
  getSeasonWiseReport,
  getUnitWiseReport,
  exportFilteredDataExcel,
  getUnitColor
};
