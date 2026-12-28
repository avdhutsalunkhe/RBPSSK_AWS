import React, { useState, useEffect } from 'react';
import { ClipboardList, Download, RefreshCw, Search, Building2, Users, FileText, User } from 'lucide-react';
import { api } from '../../services/api';

function fmtDateTime(val) {
  if (!val) return '-';
  return new Date(val).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

export function GatePassReportsPage() {
  const [departments, setDepartments] = useState([]);
  const [filters, setFilters] = useState({
    department: 'all',
    status: 'all',
    startDate: '',
    endDate: '',
    filter: 'all',
    search: ''
  });
  const [data, setData] = useState({
    total: 0,
    insideCount: 0,
    outCount: 0,
    visitedCount: 0,
    departmentBreakdown: [],
    passes: []
  });
  const [loading, setLoading] = useState(false);

  const loadReports = async (f = filters) => {
    setLoading(true);
    try {
      const params = new URLSearchParams(f);
      const res = await api.get(`/api/gatepass/reports?${params.toString()}`);
      setData(res);
    } catch {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.get('/api/gatepass/meta').then((m) => setDepartments(m.departments || [])).catch(() => {});
    loadReports();
  }, []);

  const updateFilter = (patch) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    loadReports(next);
  };

  const handleExportPdf = () => {
    const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
    const params = new URLSearchParams(filters);
    window.open(`${apiBase}/api/gatepass/reports/pdf?${params.toString()}`, '_blank');
  };

  const handleExportCsv = () => {
    const headers = ['Pass', 'Token', 'Visitor', 'Phone', 'Extra Persons', 'Vehicle', 'Helmet', 'From', 'Reason', 'Department', 'HOD', 'In Time', 'Out Time', 'Gate Status', 'Dept Visit'];
    const rows = data.passes.map((p) => [
      p.passNumber ? `#${p.passNumber}` : p.passToken,
      p.passToken,
      p.visitorName,
      p.visitorPhone,
      p.extraPersons || 0,
      p.vehicleNumber || (p.hasVehicle ? 'Yes' : 'No'),
      p.helmetIssued ? 'Yes' : 'No',
      p.comingFrom || '',
      p.visitReason || '',
      p.targetDepartment || '',
      p.targetHodName || '',
      fmtDateTime(p.inTime),
      fmtDateTime(p.outTime),
      p.status,
      p.departmentVisitStatus || 'PENDING'
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gatepass-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-orange-700">
            <ClipboardList className="w-3.5 h-3.5" /> SUPERADMIN REPORT
          </p>
          <h1 className="text-[clamp(1.35rem,2.4vw,1.75rem)] font-extrabold text-surface-900 mt-0.5">
            Department-Wise Gate Pass Report
          </h1>
          <p className="text-xs sm:text-sm text-surface-500">
            Track which visitors visited which department, their reason for visit, and arrival status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-surface-200 text-xs font-semibold text-surface-700 hover:bg-surface-50 shadow-sm"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-surface-200 text-xs font-semibold text-surface-700 hover:bg-surface-50 shadow-sm"
          >
            <FileText className="w-3.5 h-3.5" /> Export PDF
          </button>
          <button
            type="button"
            onClick={() => loadReports()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 shadow-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'all', label: 'All Passes' },
          { id: 'helmet_yes', label: 'Helmet Issued (Yes)' },
          { id: 'helmet_no', label: 'No Helmet (No)' },
          { id: 'vehicle_yes', label: 'Vehicle Passes (Yes)' }
        ].map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => updateFilter({ filter: pill.id })}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
              filters.filter === pill.id
                ? 'bg-orange-600 text-white shadow-sm'
                : 'bg-white border border-surface-200 text-surface-700 hover:bg-orange-50'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Filter Controls */}
      <div className="bg-white rounded-2xl p-4 border border-surface-200/80 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-surface-500 mb-1">Department</label>
          <select
            value={filters.department}
            onChange={(e) => updateFilter({ department: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs bg-white"
          >
            <option value="all">All Departments</option>
            {departments.map((d) => (
              <option key={d.name} value={d.name}>{d.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-surface-500 mb-1">Gate Status</label>
          <select
            value={filters.status}
            onChange={(e) => updateFilter({ status: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs bg-white"
          >
            <option value="all">All (IN &amp; OUT)</option>
            <option value="IN">Inside (IN)</option>
            <option value="OUT">Checked Out (OUT)</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-surface-500 mb-1">From Date</label>
          <input
            type="date"
            value={filters.startDate}
            onChange={(e) => updateFilter({ startDate: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-surface-500 mb-1">To Date</label>
          <input
            type="date"
            value={filters.endDate}
            onChange={(e) => updateFilter({ endDate: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-surface-500 mb-1">Search</label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-surface-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => updateFilter({ search: e.target.value })}
              placeholder="Name, phone, reason..."
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-surface-200 text-xs"
            />
          </div>
        </div>
      </div>

      {/* 3 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-surface-200/80 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wide text-surface-500">TOTAL PASSES</p>
          <p className="text-2xl font-extrabold text-surface-900 mt-1">{data.total}</p>
        </div>
        <div className="bg-emerald-50/80 rounded-2xl p-4 border border-emerald-200 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">CURRENTLY INSIDE</p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">{data.insideCount}</p>
        </div>
        <div className="bg-orange-50/70 rounded-2xl p-4 border border-orange-200/80 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wide text-orange-700">CONFIRMED VISITED DEPT</p>
          <p className="text-2xl font-extrabold text-orange-700 mt-1">{data.visitedCount}</p>
        </div>
      </div>

      {/* Department-Wise Visitor Summary */}
      <div className="bg-white rounded-3xl p-5 border border-surface-200/80 shadow-sm space-y-3">
        <h3 className="text-sm font-extrabold text-surface-900 flex items-center gap-2">
          <Building2 className="w-4 h-4 text-orange-600" /> Department-Wise Visitor Summary
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-surface-200 text-[11px] uppercase text-surface-500">
              <tr>
                <th className="py-2.5 px-3">DEPARTMENT</th>
                <th className="py-2.5 px-3">TOTAL</th>
                <th className="py-2.5 px-3">INSIDE (IN)</th>
                <th className="py-2.5 px-3">CHECKED OUT</th>
                <th className="py-2.5 px-3">VISITED DEPT</th>
                <th className="py-2.5 px-3">PENDING / NOT ARRIVED</th>
              </tr>
            </thead>
            <tbody>
              {(data.departmentBreakdown || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-surface-400">No department data for selected filters.</td>
                </tr>
              ) : (
                data.departmentBreakdown.map((d) => (
                  <tr key={d.departmentName} className="border-b border-surface-100 last:border-0">
                    <td className="py-3 px-3 font-bold text-surface-900">{d.departmentName}</td>
                    <td className="py-3 px-3 font-bold">{d.total}</td>
                    <td className="py-3 px-3 font-semibold text-emerald-700">{d.inside}</td>
                    <td className="py-3 px-3">{d.checkedOut}</td>
                    <td className="py-3 px-3 font-semibold text-orange-700">{d.visited}</td>
                    <td className="py-3 px-3">{d.pending}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Visitor Log */}
      <div className="bg-white rounded-3xl p-5 border border-surface-200/80 shadow-sm space-y-3">
        <h3 className="text-sm font-extrabold text-surface-900 flex items-center gap-2">
          <Users className="w-4 h-4 text-orange-600" /> Detailed Visitor Log
        </h3>
        <div className="overflow-x-auto max-h-[60vh]">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-white border-b border-surface-200 text-[11px] uppercase text-surface-500">
              <tr>
                <th className="py-2.5 px-3">PASS</th>
                <th className="py-2.5 px-3">VISITOR</th>
                <th className="py-2.5 px-3">FROM (WHERE)</th>
                <th className="py-2.5 px-3">SUBJECT / REASON (WHY)</th>
                <th className="py-2.5 px-3">DEPARTMENT / HOD</th>
                <th className="py-2.5 px-3">IN / OUT TIME</th>
                <th className="py-2.5 px-3">STATUS</th>
              </tr>
            </thead>
            <tbody>
              {data.passes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-surface-400">No gate passes found.</td>
                </tr>
              ) : (
                data.passes.map((p) => (
                  <tr key={p._id} className="border-b border-surface-100 last:border-0">
                    <td className="py-3 px-3 font-bold text-surface-700">
                      {p.passNumber ? `#${p.passNumber}` : p.passToken}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        {p.visitorPhotoUrl ? (
                          <img src={p.visitorPhotoUrl} alt="" className="w-9 h-9 rounded-lg object-cover border border-surface-200 shrink-0" />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-surface-100 text-surface-400 flex items-center justify-center shrink-0">
                            <User className="w-4 h-4" />
                          </div>
                        )}
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-surface-900">{p.visitorName}</span>
                            {Number(p.extraPersons) > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 text-[10px] font-bold">
                                +{p.extraPersons}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-surface-500">{p.visitorPhone}</div>
                          {p.vehicleNumber && (
                            <div className="text-[10px] text-surface-500 font-medium">Vehicle: {p.vehicleNumber}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-surface-600">{p.comingFrom || '—'}</td>
                    <td className="py-3 px-3 text-surface-600">{p.visitReason || '—'}</td>
                    <td className="py-3 px-3 font-semibold text-surface-800">
                      {p.targetDepartment}
                      {p.targetHodName ? <div className="text-[11px] font-normal text-surface-500">{p.targetHodName}</div> : null}
                    </td>
                    <td className="py-3 px-3 text-[11px] text-surface-600 whitespace-nowrap">
                      <div>In: {fmtDateTime(p.inTime)}</div>
                      {p.outTime && <div>Out: {fmtDateTime(p.outTime)}</div>}
                    </td>
                    <td className="py-3 px-3 space-y-1">
                      <div>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${p.status === 'IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-surface-100 text-surface-700'}`}>
                          {p.status}
                        </span>
                      </div>
                      <div>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          p.departmentVisitStatus === 'VISITED'
                            ? 'bg-emerald-100 text-emerald-700'
                            : p.departmentVisitStatus === 'NOT_VISITED'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}>
                          {p.departmentVisitStatus || 'PENDING'}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
