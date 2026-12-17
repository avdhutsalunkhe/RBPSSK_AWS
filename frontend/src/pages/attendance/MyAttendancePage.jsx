import React, { useState, useEffect, useMemo } from 'react';
import {
  CalendarCheck,
  Clock,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  UserCheck,
  Flame,
  Filter,
  Lock,
  Layers,
  FileText,
  Users,
  Building2,
  Printer,
  Search,
  Eye,
  Check
} from 'lucide-react';
import { attendanceService } from '../../services/attendanceService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { exportPersonalAttendancePdf, exportSuperAdminFullRegisterPdf } from '../../utils/attendancePdfGenerator';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function MyAttendancePage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  // Strictly SuperAdmin Only (Separate from 'admin')
  const isSuperAdmin = user?.role === 'superadmin';
  const isHOD = user?.role === 'admin';
  const canMonitor = isSuperAdmin || isHOD;

  const getCurrentMonth = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };

  const [month, setMonth] = useState(() => getCurrentMonth()); // Dynamic active month
  const [viewMode, setViewMode] = useState('CALENDAR'); // 'CALENDAR' | 'ALL_REGISTER'
  const [calendarData, setCalendarData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [selectedDay, setSelectedDay] = useState(null);
  const [filterMode, setFilterMode] = useState('ALL'); // 'ALL' | 'LATE' | 'SINGLE_PUNCH' | 'OVERTIME'

  // SuperAdmin & HOD Monitoring States
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(() => String(user?.employeeId || user?.username || ''));
  const [selectedUnit, setSelectedUnit] = useState('ALL');
  const [availableUnits, setAvailableUnits] = useState([]);
  const [employeesList, setEmployeesList] = useState([]);
  const [allUsersData, setAllUsersData] = useState(null);
  const [loadingAll, setLoadingAll] = useState(false);
  const [activeDateChunkIdx, setActiveDateChunkIdx] = useState(0);
  const [employeeSearchTerm, setEmployeeSearchTerm] = useState('');

  // 1. Fetch Dynamic Attendance Metadata (Units, Default Month) on Mount
  useEffect(() => {
    attendanceService.getMeta()
      .then((meta) => {
        if (Array.isArray(meta?.units) && meta.units.length > 0) {
          setAvailableUnits(meta.units);
        }
        if (meta?.defaultMonth) {
          setMonth(meta.defaultMonth);
        }
      })
      .catch(() => {});
  }, []);

  // 2. Fetch Distinct Employee List for SuperAdmin / HOD Selector
  useEffect(() => {
    if (!canMonitor) return;
    attendanceService.getEmployees()
      .then((res) => {
        if (Array.isArray(res.employees)) {
          setEmployeesList(res.employees);
        }
        if (Array.isArray(res.units) && res.units.length > 0) {
          setAvailableUnits((prev) => Array.from(new Set([...prev, ...res.units])));
        }
      })
      .catch(() => {});
  }, [canMonitor]);

  // 2. Fetch Single Employee Calendar
  const fetchCalendar = async (targetMonth, targetEmpId) => {
    setLoading(true);
    try {
      // SuperAdmin & HOD can pass targetEmpId, Allowed User is strictly forced to own by backend
      const res = await attendanceService.getMyCalendar(
        targetMonth,
        canMonitor ? (targetEmpId || selectedEmployeeId) : null
      );
      setCalendarData(res);
    } catch (err) {
      showToast(err.message || 'Failed to load attendance data', 'error');
    } finally {
      setLoading(false);
    }
  };

  // 3. Fetch Multi-User Report for SuperAdmin / HOD Register
  const fetchAllUsersReport = async (targetMonth, targetUnit) => {
    if (!canMonitor) return;
    setLoadingAll(true);
    try {
      const res = await attendanceService.getAllUsersReport(targetMonth, targetUnit);
      setAllUsersData(res);
      if (Array.isArray(res?.units) && res.units.length > 0) {
        setAvailableUnits((prev) => Array.from(new Set([...prev, ...res.units])));
      }
    } catch (err) {
      showToast(err.message || 'Failed to load all users report', 'error');
    } finally {
      setLoadingAll(false);
    }
  };

  useEffect(() => {
    if (viewMode === 'CALENDAR') {
      fetchCalendar(month, selectedEmployeeId);
    } else if (viewMode === 'ALL_REGISTER' && canMonitor) {
      fetchAllUsersReport(month, selectedUnit);
    }
  }, [month, viewMode, selectedEmployeeId, selectedUnit, canMonitor]);

  const handleSyncMssql = async () => {
    setSyncing(true);
    try {
      const res = await attendanceService.syncFromMssql(month);
      if (res.warning) {
        showToast(res.warning, 'info');
      } else {
        showToast(`Synced ${res.storedInMongo} records from MS SQL View`, 'success');
      }
      if (viewMode === 'CALENDAR') {
        await fetchCalendar(month, selectedEmployeeId);
      } else {
        await fetchAllUsersReport(month, selectedUnit);
      }
    } catch (err) {
      showToast(err.message || 'MS SQL sync failed', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const changeMonth = (offset) => {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + offset, 1);
    const nextMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    setMonth(nextMonth);
    setActiveDateChunkIdx(0);
  };

  // Map YYYY-MM-DD -> attendance record
  const recordsByDate = useMemo(() => {
    const map = {};
    (calendarData?.records || []).forEach((r) => {
      map[r.date] = r;
    });
    return map;
  }, [calendarData]);

  // Build 7-column calendar cells for the chosen month
  const calendarCells = useMemo(() => {
    const [year, mon] = month.split('-').map(Number);
    const firstDayOfWeek = new Date(year, mon - 1, 1).getDay(); // 0 (Sun) .. 6 (Sat)
    const daysInMonth = new Date(year, mon, 0).getDate();

    const cells = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ empty: true, key: `pad-${i}` });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      cells.push({
        empty: false,
        day,
        dateStr,
        record: recordsByDate[dateStr] || null
      });
    }
    return cells;
  }, [month, recordsByDate]);

  // Check if a record matches the active spotlight filter
  const matchesFilter = (rec) => {
    if (filterMode === 'ALL') return true;
    if (!rec) return false;
    if (filterMode === 'LATE') return rec.isLate === true;
    if (filterMode === 'SINGLE_PUNCH') return rec.status === 'SINGLE_PUNCH_ERROR';
    if (filterMode === 'OVERTIME') return rec.isOvertime === true || rec.durationHours > 10;
    return true;
  };

  // Helper to style dynamic IN and OUT punch badge pills
  const getPunchPillClasses = (color) => {
    switch (color) {
      case 'RED':
        return 'bg-rose-600 text-white font-extrabold px-1.5 py-0.5 rounded shadow-xs';
      case 'GREEN':
        return 'bg-emerald-600 text-white font-bold px-1.5 py-0.5 rounded shadow-xs';
      case 'AMBER':
        return 'bg-amber-500 text-white font-bold px-1.5 py-0.5 rounded shadow-xs';
      default:
        return 'bg-surface-200 text-surface-700 px-1.5 py-0.5 rounded';
    }
  };

  // Determine cell styling: Strict Color Hierarchy with RED for Late/Early!
  const getDayCellStyle = (rec) => {
    if (!rec || rec.status === 'ABSENT') {
      return 'bg-surface-50/60 border-surface-200/70 text-surface-400';
    }
    if (rec.cellColor === 'RED' || rec.isLate || rec.isEarlyOut) {
      return 'bg-rose-50 border-rose-300 text-rose-950 ring-1 ring-rose-200/80 hover:bg-rose-100/70 shadow-sm';
    }
    if (rec.cellColor === 'AMBER' || rec.status === 'SINGLE_PUNCH_ERROR') {
      return 'bg-amber-50/90 border-amber-300 text-amber-950 hover:bg-amber-100/70';
    }
    if (rec.cellColor === 'GREEN' || rec.status === 'VALID_DUAL') {
      return 'bg-emerald-50/60 border-emerald-200 text-emerald-950 hover:bg-emerald-100/60';
    }
    return 'bg-surface-100 border-surface-200 text-surface-500';
  };

  const summary = calendarData?.summary || {
    presentDays: 0,
    lateDays: 0,
    singlePunchDays: 0,
    totalHours: 0,
    avgHours: 0
  };

  const overTimeCount = useMemo(() => {
    return (calendarData?.records || []).filter((r) => r.isOvertime || r.durationHours > 10).length;
  }, [calendarData]);

  // 6-Day Chunking for All Users Register View
  const dateChunks = useMemo(() => {
    const dates = allUsersData?.dates || [];
    const chunks = [];
    for (let i = 0; i < dates.length; i += 6) {
      chunks.push(dates.slice(i, i + 6));
    }
    return chunks;
  }, [allUsersData]);

  // Filtered employees in All Users Register
  const filteredEmployees = useMemo(() => {
    const emps = allUsersData?.employees || [];
    if (!employeeSearchTerm) return emps;
    const term = employeeSearchTerm.toLowerCase();
    return emps.filter(
      (e) =>
        e.employeeName.toLowerCase().includes(term) ||
        String(e.employeeId).includes(term) ||
        (e.designation && e.designation.toLowerCase().includes(term))
    );
  }, [allUsersData, employeeSearchTerm]);

  return (
    <div className="space-y-6">
      {/* 1. Header Banner & Tier Controls */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-surface-200/80 shadow-card flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
        <div className="space-y-1.5">
          {/* Top Badge Row */}
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 text-[10px] font-bold uppercase tracking-wider">
              {isSuperAdmin
                ? 'Enterprise Attendance Control Center'
                : isHOD
                ? 'Department Attendance Monitor'
                : 'Personal Biometric Calendar'}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-surface-100 text-surface-700 border border-surface-200 text-[10px] font-mono font-bold">
              {canMonitor && viewMode === 'ALL_REGISTER'
                ? `Assigned Users: ${filteredEmployees.length}`
                : `Emp ID: ${calendarData?.employeeId || user?.employeeId || user?.username}`}
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1.5 border ${
                isSuperAdmin
                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                  : isHOD
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              <Lock className="w-3 h-3" />
              {isSuperAdmin
                ? 'SuperAdmin Full Access'
                : isHOD
                ? `HOD Scoped Access (${user?.department || 'Department'})`
                : 'Private Isolated View'}
            </span>
          </div>

          {/* Standardized Title & Subtitle */}
          <h1 className="text-xl sm:text-2xl font-extrabold text-surface-900 tracking-tight">
            {canMonitor && viewMode === 'ALL_REGISTER'
              ? isSuperAdmin
                ? 'Factory Attendance Register'
                : `${user?.department || 'Department'} Attendance Register`
              : `${calendarData?.employeeName || user?.displayName || `User ${user?.username}`} — Attendance Calendar`}
          </h1>
          <p className="text-xs sm:text-sm text-surface-500">
            {canMonitor && viewMode === 'ALL_REGISTER'
              ? isSuperAdmin
                ? 'Consolidated biometric punches across all factory units in 6-day date registers'
                : `Supervising attendance logs for employees assigned to ${user?.department || 'your department'}`
              : `${calendarData?.designation ? `${calendarData.designation} • ` : ''}${
                  calendarData?.unitName || calendarData?.department || user?.department || 'RBPSSK Enterprise'
                }`}
          </p>
        </div>

        {/* Month Selector, PDF Export & Action Controls (Standardized Heights & Spacing) */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0 self-start sm:self-center">
          {/* Month Selector Stepper */}
          <div className="flex items-center bg-surface-50 rounded-xl p-1 border border-surface-200 h-10 shadow-2xs">
            <button
              type="button"
              onClick={() => changeMonth(-1)}
              className="p-1.5 rounded-lg hover:bg-white text-surface-600 transition-colors"
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="bg-transparent text-xs sm:text-sm font-bold text-surface-900 px-2 py-0.5 focus:outline-none cursor-pointer"
            />
            <button
              type="button"
              onClick={() => changeMonth(1)}
              className="p-1.5 rounded-lg hover:bg-white text-surface-600 transition-colors"
              title="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Standardized Primary PDF Export Button */}
          {canMonitor && viewMode === 'ALL_REGISTER' ? (
            <button
              type="button"
              onClick={() => exportSuperAdminFullRegisterPdf(allUsersData, month)}
              disabled={!allUsersData || filteredEmployees.length === 0}
              className="h-10 flex items-center gap-2 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-bold shadow-soft transition-all shrink-0"
              title="Print official landscape multi-page register"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isSuperAdmin ? 'Export Factory Register PDF' : 'Department Register PDF'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => exportPersonalAttendancePdf(calendarData)}
              disabled={!calendarData}
              className="h-10 flex items-center gap-2 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-bold shadow-soft transition-all shrink-0"
              title="Print personal A4 portrait report"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{canMonitor ? 'Export Employee PDF' : 'Download My PDF'}</span>
            </button>
          )}

          {/* Standardized Secondary Sync Button */}
          <button
            type="button"
            onClick={handleSyncMssql}
            disabled={syncing}
            className="h-10 flex items-center gap-2 px-3.5 rounded-xl bg-surface-100 hover:bg-surface-200 border border-surface-300 disabled:opacity-50 text-surface-800 text-xs font-bold shadow-2xs transition-all shrink-0"
            title="Synchronize punches with external MS SQL biometric database"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing...' : 'Sync Punches'}</span>
          </button>
        </div>
      </div>

      {/* 2. SUPERADMIN / HOD CONTROL BAR: View Switcher, Employee Selector & Unit/Search Filters */}
      {canMonitor && (
        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-surface-200/80 shadow-card flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          {/* View Switcher Pills */}
          <div className="flex items-center bg-surface-100 p-1 rounded-2xl border border-surface-200/80">
            <button
              type="button"
              onClick={() => setViewMode('CALENDAR')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                viewMode === 'CALENDAR'
                  ? 'bg-white text-brand-700 shadow-soft-sm'
                  : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <CalendarCheck className="w-3.5 h-3.5 text-brand-600" />
              <span>Single Employee Calendar</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('ALL_REGISTER')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                viewMode === 'ALL_REGISTER'
                  ? 'bg-white text-brand-700 shadow-soft-sm'
                  : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-brand-600" />
              <span>{isSuperAdmin ? 'All Users Factory Register' : 'Department Register'}</span>
            </button>
          </div>

          {/* Dynamic Selectors depending on viewMode */}
          <div className="flex flex-wrap items-center gap-3">
            {viewMode === 'CALENDAR' ? (
              /* SuperAdmin & HOD Employee Selector Dropdown */
              <div className="flex items-center gap-2 bg-surface-50 px-3 py-1.5 rounded-xl border border-surface-200">
                <Users className="w-3.5 h-3.5 text-surface-400" />
                <label className="text-xs font-bold text-surface-600">Inspect User:</label>
                <select
                  value={selectedEmployeeId}
                  onChange={(e) => setSelectedEmployeeId(e.target.value)}
                  className="bg-transparent text-xs font-bold text-surface-900 focus:outline-none cursor-pointer"
                >
                  <option value={String(user?.employeeId || user?.username)}>
                    {isSuperAdmin ? 'Logged-in SuperAdmin' : 'Logged-in HOD'} ({user?.displayName || user?.username})
                  </option>
                  {employeesList
                    .filter((e) => String(e.employeeId) !== String(user?.employeeId || user?.username))
                    .map((e) => (
                      <option key={e.employeeId} value={e.employeeId}>
                        {e.employeeName} ({e.employeeId}) {e.unitName ? `— ${e.unitName}` : ''}
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              /* Unit Filter (SuperAdmin) or Department Badge (HOD), plus Employee Search */
              <>
                {isSuperAdmin ? (
                  <div className="flex items-center gap-2 bg-surface-50 px-3 py-1.5 rounded-xl border border-surface-200">
                    <Building2 className="w-3.5 h-3.5 text-surface-400" />
                    <select
                      value={selectedUnit}
                      onChange={(e) => setSelectedUnit(e.target.value)}
                      className="bg-transparent text-xs font-bold text-surface-900 focus:outline-none cursor-pointer"
                    >
                      <option value="ALL">All Factory Units</option>
                      {availableUnits.map((unitName) => (
                        <option key={unitName} value={unitName}>
                          {unitName}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 bg-indigo-50 px-3 py-1.5 rounded-xl border border-indigo-200 text-indigo-900 text-xs font-bold">
                    <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Dept: {user?.department || 'Assigned Scope'}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 bg-surface-50 px-3 py-1.5 rounded-xl border border-surface-200">
                  <Search className="w-3.5 h-3.5 text-surface-400" />
                  <input
                    type="text"
                    placeholder="Search name or ID..."
                    value={employeeSearchTerm}
                    onChange={(e) => setEmployeeSearchTerm(e.target.value)}
                    className="bg-transparent text-xs text-surface-900 focus:outline-none w-36"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW MODE 1: MULTI-USER REGISTER (SUPERADMIN & HOD)                       */}
      {/* ========================================================================= */}
      {canMonitor && viewMode === 'ALL_REGISTER' ? (
        <div className="space-y-6">
          {/* 6-Day Date Chunk Stepper Tabs */}
          <div className="bg-white p-4 rounded-3xl border border-surface-200/80 shadow-card flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-surface-600 flex items-center gap-1.5 mr-2">
                <Layers className="w-3.5 h-3.5 text-surface-400" />
                6-Day Date Registers:
              </span>
              {dateChunks.map((chunk, idx) => {
                const isActive = activeDateChunkIdx === idx;
                const firstDate = chunk[0]?.slice(8, 10);
                const lastDate = chunk[chunk.length - 1]?.slice(8, 10);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveDateChunkIdx(idx)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      isActive
                        ? 'bg-brand-600 text-white shadow-soft-sm'
                        : 'bg-surface-100 text-surface-600 hover:bg-surface-200'
                    }`}
                  >
                    Days {firstDate} – {lastDate}
                  </button>
                );
              })}
            </div>

            <div className="text-xs text-surface-500 font-medium">
              Showing <strong className="text-surface-900">{filteredEmployees.length}</strong> Employees
            </div>
          </div>

          {/* Consolidated 6-Day Block Register Table */}
          <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card overflow-x-auto">
            {loadingAll ? (
              <div className="py-24 flex flex-col items-center justify-center">
                <div className="w-10 h-10 rounded-full border-4 border-brand-200 border-t-brand-600 animate-spin mb-3"></div>
                <p className="text-xs font-bold uppercase tracking-wider text-surface-400">
                  Loading {isSuperAdmin ? 'Factory Register' : 'Department Register'}...
                </p>
              </div>
            ) : filteredEmployees.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-sm font-bold text-surface-700">No employee punches found for {month}.</p>
                <p className="text-xs text-surface-400 mt-1">
                  Click &ldquo;Sync Punches&rdquo; above once your MS SQL view is active.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-surface-200 bg-surface-50/50">
                    <th className="py-3 px-3 font-extrabold text-surface-600 text-center w-12">#</th>
                    <th className="py-3 px-3 font-extrabold text-surface-900 min-w-[160px]">Employee Name</th>
                    <th className="py-3 px-3 font-extrabold text-surface-700 min-w-[120px]">Designation</th>
                    <th className="py-3 px-3 font-extrabold text-surface-700 min-w-[110px]">Shift</th>
                    {(dateChunks[activeDateChunkIdx] || []).map((date) => (
                      <th
                        key={date}
                        className="py-3 px-2 font-extrabold text-center text-surface-800 border-l border-surface-200 min-w-[110px]"
                      >
                        <div className="text-[11px] font-bold">{date.split('-').reverse().join('/')}</div>
                        <div className="text-[9px] font-medium text-surface-400">IN / OUT</div>
                      </th>
                    ))}
                    <th className="py-3 px-3 font-extrabold text-center text-surface-900 w-24 border-l border-surface-200">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-100">
                  {filteredEmployees.map((emp, idx) => (
                    <tr key={emp.employeeId} className="hover:bg-surface-50/60 transition-colors">
                      <td className="py-2.5 px-3 text-center font-mono text-surface-400">{idx + 1}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-surface-900 leading-tight">{emp.employeeName}</div>
                        <div className="text-[10px] font-mono text-surface-400">ID: {emp.employeeId}</div>
                      </td>
                      <td className="py-2.5 px-3 text-surface-600">{emp.designation || '—'}</td>
                      <td className="py-2.5 px-3">
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-surface-100 text-surface-700 border border-black/5">
                          {emp.shiftLabel || '09:00 to 17:00'}
                        </span>
                      </td>

                      {/* Date Cells for Active Chunk */}
                      {(dateChunks[activeDateChunkIdx] || []).map((d) => {
                        const rec = emp.logsByDate?.[d];
                        return (
                          <td key={d} className="py-2 px-2 text-center border-l border-surface-100">
                            {rec ? (
                              <div className="space-y-1 text-[10px] font-mono">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[9px] font-sans opacity-60">I:</span>
                                  <span className={getPunchPillClasses(rec.inPunchColor)}>
                                    {rec.inPunch?.slice(0, 5) || '—'}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[9px] font-sans opacity-60">O:</span>
                                  <span className={getPunchPillClasses(rec.outPunchColor)}>
                                    {rec.status === 'SINGLE_PUNCH_ERROR' ? 'Miss' : rec.outPunch?.slice(0, 5) || '—'}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <span className="text-[10px] text-surface-300">—</span>
                            )}
                          </td>
                        );
                      })}

                      {/* Action: Inspect Calendar */}
                      <td className="py-2.5 px-3 text-center border-l border-surface-100">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedEmployeeId(emp.employeeId);
                            setViewMode('CALENDAR');
                          }}
                          className="p-1.5 rounded-lg bg-surface-100 hover:bg-brand-50 hover:text-brand-700 text-surface-600 transition-colors"
                          title="Open Monthly Calendar"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : (
        /* ========================================================================= */
        /* VIEW MODE 2: SINGLE EMPLOYEE MONTHLY CALENDAR (TIER 1 & TIER 2)            */
        /* ========================================================================= */
        <div className="space-y-6">
          {/* 5 KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {/* Card 1: Present Days */}
            <div className="bg-white p-5 rounded-2xl border border-surface-200/80 shadow-soft-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-surface-500">Present Days</span>
                <UserCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-extrabold text-surface-900 mt-2">{summary.presentDays}</p>
              <p className="text-[11px] text-surface-400 mt-0.5">{summary.validDualDays} valid dual punches</p>
            </div>

            {/* Card 2: LATE PUNCH DAYS (RED ALERT CARD) */}
            <div className="bg-rose-50/70 p-5 rounded-2xl border border-rose-200 shadow-soft-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-rose-700">Late Punch Days</span>
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              </div>
              <p className="text-2xl font-extrabold text-rose-700 mt-2">{summary.lateDays} Days</p>
              <p className="text-[11px] text-rose-600/80 mt-0.5 font-medium">Marked RED in calendar</p>
            </div>

            {/* Card 3: Total Logged Hours */}
            <div className="bg-white p-5 rounded-2xl border border-surface-200/80 shadow-soft-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-surface-500">Total Logged Hours</span>
                <Clock className="w-4 h-4 text-brand-600" />
              </div>
              <p className="text-2xl font-extrabold text-surface-900 mt-2">{summary.totalHours} hrs</p>
              <p className="text-[11px] text-surface-400 mt-0.5">Avg {summary.avgHours} hrs / day</p>
            </div>

            {/* Card 4: Single-Punch Errors */}
            <div className="bg-white p-5 rounded-2xl border border-surface-200/80 shadow-soft-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-surface-500">Single-Punch Errors</span>
                <ShieldAlert className="w-4 h-4 text-amber-600" />
              </div>
              <p className="text-2xl font-extrabold text-amber-600 mt-2">{summary.singlePunchDays} Days</p>
              <p className="text-[11px] text-surface-400 mt-0.5">In = Out / Missed swipe</p>
            </div>

            {/* Card 5: Overtime Days */}
            <div className="bg-white p-5 rounded-2xl border border-surface-200/80 shadow-soft-sm col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-surface-500">Overtime Days (&gt;10h)</span>
                <Flame className="w-4 h-4 text-indigo-600" />
              </div>
              <p className="text-2xl font-extrabold text-indigo-600 mt-2">{overTimeCount} Days</p>
              <p className="text-[11px] text-surface-400 mt-0.5">Extended shift duration</p>
            </div>
          </div>

          {/* Quick-Filter Pills & Legend Bar */}
          <div className="bg-white px-6 py-4 rounded-3xl border border-surface-200/80 shadow-card flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            {/* Quick Spotlight Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-surface-600 flex items-center gap-1.5 mr-1">
                <Filter className="w-3.5 h-3.5 text-surface-400" />
                Spotlight:
              </span>
              {[
                { id: 'ALL', label: 'All Days', count: calendarCells.filter((c) => !c.empty).length },
                { id: 'LATE', label: 'Late In-Punches', count: summary.lateDays, alert: true },
                { id: 'SINGLE_PUNCH', label: 'Single Swipes', count: summary.singlePunchDays },
                { id: 'OVERTIME', label: 'Overtime', count: overTimeCount }
              ].map((f) => {
                const isActive = filterMode === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterMode(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      isActive
                        ? f.alert
                          ? 'bg-rose-600 text-white shadow-soft-sm'
                          : 'bg-brand-600 text-white shadow-soft-sm'
                        : 'bg-surface-100 text-surface-600 hover:bg-surface-200'
                    }`}
                  >
                    <span>{f.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                        isActive ? 'bg-white/20 text-white' : 'bg-surface-200 text-surface-700'
                      }`}
                    >
                      {f.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Visual Legend */}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-rose-700">
                <span className="w-2.5 h-2.5 rounded bg-rose-500 inline-block"></span>
                Late In / Early Out
              </span>
              <span className="flex items-center gap-1.5 font-semibold text-emerald-700">
                <span className="w-2.5 h-2.5 rounded bg-emerald-500 inline-block"></span>
                On-Time Dual
              </span>
              <span className="flex items-center gap-1.5 font-semibold text-amber-700">
                <span className="w-2.5 h-2.5 rounded bg-amber-400 inline-block"></span>
                1-Swipe Error
              </span>
              <span className="flex items-center gap-1.5 font-medium text-surface-400">
                <span className="w-2.5 h-2.5 rounded bg-surface-200 inline-block"></span>
                Off / No Punch
              </span>
            </div>
          </div>

          {/* Interactive 7-Column Monthly Calendar Grid */}
          <div className="bg-white rounded-3xl p-4 sm:p-6 border border-surface-200/80 shadow-card">
            {loading ? (
              <div className="py-24 flex flex-col items-center justify-center">
                <div className="w-10 h-10 rounded-full border-4 border-brand-100 border-t-brand-600 animate-spin mb-3"></div>
                <p className="text-xs font-bold uppercase tracking-wider text-surface-400">Loading Calendar...</p>
              </div>
            ) : (
              <>
                {/* Informational Banner when no live records have been synced */}
                {(!calendarData?.records || calendarData.records.length === 0) && (
                  <div className="mb-4 p-4 rounded-2xl bg-surface-50 border border-surface-200 text-center">
                    <p className="text-xs font-bold text-surface-700">
                      No biometric attendance records found for {month}.
                    </p>
                    <p className="text-[11px] text-surface-500 mt-0.5">
                      Connect your organization&apos;s biometric MS SQL Server database and click &ldquo;Sync Punches&rdquo; to import live records.
                    </p>
                  </div>
                )}

                {/* Weekday Headers */}
                <div className="grid grid-cols-7 gap-2 mb-2">
                  {WEEKDAYS.map((dayName, idx) => (
                    <div
                      key={dayName}
                      className={`text-center py-2 text-xs font-extrabold uppercase tracking-wider ${
                        idx === 0 ? 'text-rose-500' : 'text-surface-500'
                      }`}
                    >
                      {dayName}
                    </div>
                  ))}
                </div>

                {/* Calendar Days */}
                <div className="grid grid-cols-7 gap-2">
                  {calendarCells.map((cell) => {
                    if (cell.empty) {
                      return <div key={cell.key} className="min-h-[125px] rounded-2xl bg-surface-50/30" />;
                    }

                    const rec = cell.record;
                    const isFiltered = matchesFilter(rec);
                    const cellStyle = getDayCellStyle(rec);

                    return (
                      <div
                        key={cell.dateStr}
                        onClick={() => rec && setSelectedDay(rec)}
                        className={`min-h-[125px] p-2.5 rounded-2xl border transition-all flex flex-col justify-between ${cellStyle} ${
                          rec ? 'cursor-pointer' : ''
                        } ${
                          !isFiltered ? 'opacity-25 grayscale-[30%] pointer-events-none' : 'hover:scale-[1.01]'
                        }`}
                      >
                        {/* Top Row: Day Number + Status/Late Badge */}
                        <div className="flex items-start justify-between gap-1">
                          <span className={`text-sm font-extrabold ${rec?.isLate ? 'text-rose-700' : ''}`}>
                            {cell.day}
                          </span>

                          {/* LATE BADGE: Pulsing RED */}
                          {rec?.isLate && (
                            <span className="px-1.5 py-0.5 text-[10px] font-extrabold rounded-md bg-rose-600 text-white animate-pulse">
                              LATE {rec.lateByMinutes ? `+${rec.lateByMinutes}m` : ''}
                            </span>
                          )}

                          {/* 1-SWIPE BADGE */}
                          {!rec?.isLate && rec?.status === 'SINGLE_PUNCH_ERROR' && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-md bg-amber-500 text-white">
                              1-SWIPE
                            </span>
                          )}

                          {/* ON-TIME CHECKMARK */}
                          {!rec?.isLate && rec?.status === 'VALID_DUAL' && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                          )}
                        </div>

                        {/* Middle: Dynamic Shift Pill + Punch Timings */}
                        {rec && rec.status !== 'ABSENT' ? (
                          <div className="my-1.5 space-y-1">
                            {/* Dynamic Shift Pill & Calculated Cutoffs from DB */}
                            <div
                              className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/90 text-surface-700 border border-black/5 truncate"
                              title={`Shift: ${rec.shiftLabel} | Grace Cutoff: ${rec.morningCutoff || 'Dynamic'} | Mid-Shift: ${rec.midShiftCutoff || 'Dynamic'}`}
                            >
                              {rec.shiftLabel}
                            </div>

                            {/* IN: Timestamp with Dynamic Color Badge */}
                            <div className="flex items-center justify-between text-[10px] font-mono">
                              <span className="font-sans font-semibold opacity-75">IN:</span>
                              <span className={getPunchPillClasses(rec.inPunchColor)}>
                                {rec.inPunch || '—'}
                              </span>
                            </div>

                            {/* OUT: Timestamp with Dynamic Color Badge */}
                            <div className="flex items-center justify-between text-[10px] font-mono">
                              <span className="font-sans font-semibold opacity-75">OUT:</span>
                              <span className={getPunchPillClasses(rec.outPunchColor)}>
                                {rec.status === 'SINGLE_PUNCH_ERROR' ? '1-Swipe' : (rec.outPunch || '—')}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="my-auto text-center">
                            <span className="text-[10px] font-medium opacity-60">No Punch</span>
                          </div>
                        )}

                        {/* Footer Row: Worked Hours + Badges */}
                        <div className="pt-1 border-t border-black/5 flex items-center justify-between text-[10px]">
                          {rec?.status === 'VALID_DUAL' ? (
                            <>
                              <span className="font-bold">{rec.durationHours}h</span>
                              <div className="flex items-center gap-1">
                                {rec.isOvertime && (
                                  <span className="px-1 rounded bg-indigo-100 text-indigo-800 font-bold text-[9px]">
                                    OT
                                  </span>
                                )}
                                {rec.durationHours > 0 && rec.durationHours < 6 && (
                                  <span className="px-1 rounded bg-amber-100 text-amber-800 font-bold text-[9px]">
                                    Short
                                  </span>
                                )}
                              </div>
                            </>
                          ) : rec?.status === 'SINGLE_PUNCH_ERROR' ? (
                            <span className="text-amber-800 font-bold text-[10px]">Incomplete</span>
                          ) : (
                            <span>—</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 3. Day Inspection Modal (selectedDay) */}
      {selectedDay && (
        <div
          className="fixed inset-0 z-50 bg-surface-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setSelectedDay(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 border border-surface-200 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-surface-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-surface-900">
                  Punch Inspection — {selectedDay.date}
                </h3>
                <p className="text-xs text-surface-500 mt-0.5">
                  Assigned Shift: <span className="font-bold text-surface-800">{selectedDay.shiftLabel}</span>
                  {selectedDay.shiftStart ? ` (${selectedDay.shiftStart} to ${selectedDay.shiftEnd})` : ''}
                </p>
                <p className="text-[11px] text-surface-400 mt-0.5">
                  Grace Cutoff: <span className="font-semibold text-surface-700">{selectedDay.morningCutoff || '—'}</span> • Mid-Shift / Half-Day: <span className="font-semibold text-surface-700">{selectedDay.midShiftCutoff || '—'}</span>
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                {selectedDay.isLate && (
                  <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-rose-600 text-white">
                    Late +{selectedDay.lateByMinutes}m
                  </span>
                )}
                {selectedDay.isSecondHalf && (
                  <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-600 text-white">
                    2nd Half Session
                  </span>
                )}
                {selectedDay.isEarlyOut && (
                  <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-rose-600 text-white">
                    Early Departure
                  </span>
                )}
              </div>
            </div>

            {/* Side-by-Side In/Out Punch Cards */}
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div
                className={`p-3.5 rounded-2xl border ${
                  selectedDay.inPunchColor === 'RED'
                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                    : 'bg-surface-50 border-surface-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold opacity-70">In Punch</p>
                  <span className={getPunchPillClasses(selectedDay.inPunchColor)}>
                    {selectedDay.inPunchColor === 'RED' ? 'Late' : selectedDay.isSecondHalf ? '2nd Half' : 'On Time'}
                  </span>
                </div>
                <p className="text-lg font-mono font-bold mt-1">{selectedDay.inPunch || '—'}</p>
                {selectedDay.isLate && (
                  <p className="text-[10px] font-extrabold text-rose-700 mt-1">
                    Exceeded shift start by {selectedDay.lateByMinutes} minutes (Cutoff: {selectedDay.morningCutoff})
                  </p>
                )}
                {selectedDay.isSecondHalf && (
                  <p className="text-[10px] font-bold text-emerald-700 mt-1">
                    Arrived after mid-shift cutoff ({selectedDay.midShiftCutoff})
                  </p>
                )}
              </div>

              <div
                className={`p-3.5 rounded-2xl border ${
                  selectedDay.outPunchColor === 'RED'
                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                    : 'bg-surface-50 border-surface-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold text-surface-500">Out Punch</p>
                  <span className={getPunchPillClasses(selectedDay.outPunchColor)}>
                    {selectedDay.outPunchColor === 'RED' ? 'Early Out' : selectedDay.status === 'SINGLE_PUNCH_ERROR' ? '1-Swipe' : 'Completed'}
                  </span>
                </div>
                <p className="text-lg font-mono font-bold text-surface-900 mt-1">
                  {selectedDay.status === 'SINGLE_PUNCH_ERROR' ? 'Missed' : selectedDay.outPunch || '—'}
                </p>
                {selectedDay.isEarlyOut && (
                  <p className="text-[10px] font-extrabold text-rose-700 mt-1">
                    Left before mid-shift ({selectedDay.midShiftCutoff})
                  </p>
                )}
                {selectedDay.status === 'SINGLE_PUNCH_ERROR' && (
                  <p className="text-[10px] font-bold text-amber-700 mt-1">
                    Missing closing punch
                  </p>
                )}
              </div>
            </div>

            {/* Shift & Duration Metadata */}
            <div className="p-3.5 rounded-2xl bg-surface-50 border border-surface-200 text-xs space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-surface-500">Biometric Status:</span>
                <span className="font-bold text-surface-800">
                  {selectedDay.status === 'VALID_DUAL'
                    ? 'Valid Dual Punch'
                    : selectedDay.status === 'SINGLE_PUNCH_ERROR'
                    ? 'Single / Identical Punch Error'
                    : 'Absent / No Swipes'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-surface-500">Total Worked Duration:</span>
                <span className="font-bold text-surface-800">{selectedDay.durationHours} hours</span>
              </div>
              {selectedDay.isOvertime && (
                <div className="flex justify-between items-center text-indigo-700 font-semibold">
                  <span>Overtime Extended Shift:</span>
                  <span>Yes (&gt;10 hrs)</span>
                </div>
              )}
            </div>

            {/* Close Button */}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className="px-5 py-2.5 rounded-xl bg-surface-900 hover:bg-surface-800 text-white text-xs font-bold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
