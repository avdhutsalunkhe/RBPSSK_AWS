import React, { useState, useEffect } from 'react';
import { FileText } from 'lucide-react';
import { api } from '../../services/api';

export function GatePassReportsPage() {
  const [filters, setFilters] = useState({ startDate: '', endDate: '', department: 'all', status: 'all' });
  const [data, setData] = useState({ total: 0, insideCount: 0, outCount: 0, visitedCount: 0, departmentBreakdown: [], passes: [] });

  const loadReports = async (f = filters) => {
    try {
      const params = new URLSearchParams(f);
      const res = await api.get(`/api/gatepass/reports?${params.toString()}`);
      setData(res);
    } catch {}
  };

  useEffect(() => {
    loadReports();
  }, []);

  const handleExportPdf = () => {
    const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
    const params = new URLSearchParams(filters);
    window.open(`${apiBase}/api/gatepass/reports/pdf?${params.toString()}`, '_blank');
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-[clamp(1.25rem,2.5vw,2rem)] border border-surface-200/80 shadow-card flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-[clamp(1.2rem,2vw,1.5rem)] font-extrabold text-surface-900">Gatepass Analytics &amp; Reports</h1>
            <p className="text-xs sm:text-sm text-surface-500">Department-wise visitor summary and printable PDF reports.</p>
          </div>
        </div>
        <button type="button" onClick={handleExportPdf} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700">
          <FileText className="w-3.5 h-3.5" /> Export PDF Report
        </button>
      </div>

      <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
        <div className="flex flex-wrap gap-2.5">
          <input type="date" value={filters.startDate} onChange={(e) => { const f = { ...filters, startDate: e.target.value }; setFilters(f); loadReports(f); }} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
          <input type="date" value={filters.endDate} onChange={(e) => { const f = { ...filters, endDate: e.target.value }; setFilters(f); loadReports(f); }} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
          <select value={filters.status} onChange={(e) => { const f = { ...filters, status: e.target.value }; setFilters(f); loadReports(f); }} className="px-3 py-2 rounded-xl border border-surface-200 text-xs">
            <option value="all">All Status</option>
            <option value="IN">Inside</option>
            <option value="OUT">Checked Out</option>
          </select>
        </div>

        <div className="overflow-x-auto max-h-[60vh]">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-white border-b border-surface-200 text-surface-500">
              <tr>
                <th className="py-2.5 px-2">Token</th>
                <th className="py-2.5 px-2">Visitor</th>
                <th className="py-2.5 px-2">Mobile</th>
                <th className="py-2.5 px-2">From</th>
                <th className="py-2.5 px-2">Department</th>
                <th className="py-2.5 px-2">Dept Visit</th>
                <th className="py-2.5 px-2">In Time</th>
                <th className="py-2.5 px-2">Out Time</th>
                <th className="py-2.5 px-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.passes.map((p) => (
                <tr key={p._id} className="border-b border-surface-100">
                  <td className="py-2 px-2 font-mono font-bold text-sky-700">{p.passToken}</td>
                  <td className="py-2 px-2 font-semibold">{p.visitorName}</td>
                  <td className="py-2 px-2 font-mono">{p.visitorPhone}</td>
                  <td className="py-2 px-2">{p.comingFrom || '-'}</td>
                  <td className="py-2 px-2">{p.targetDepartment}</td>
                  <td className="py-2 px-2 font-semibold">{p.departmentVisitStatus}</td>
                  <td className="py-2 px-2">{new Date(p.inTime).toLocaleString('en-IN')}</td>
                  <td className="py-2 px-2">{p.outTime ? new Date(p.outTime).toLocaleString('en-IN') : '-'}</td>
                  <td className="py-2 px-2 font-bold">{p.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
