import React, { useState, useEffect } from 'react';
import { ShieldCheck, RefreshCw, Search, CheckCircle2, Clock, User } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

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

export function GatePassDepartmentPage() {
  const { showToast } = useToast();
  const [summary, setSummary] = useState({});
  const [passes, setPasses] = useState([]);
  const [activeTab, setActiveTab] = useState('IN');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await api.get('/api/gatepass/department');
      setSummary(data.summary || {});
      setPasses(data.passes || []);
    } catch {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleMark = async (id, status) => {
    try {
      await api.patch(`/api/gatepass/department/${id}/visit-status`, { status });
      showToast(status === 'VISITED' ? 'Visitor marked as Visited' : 'Visitor marked as Not Arrived', 'success');
      loadData();
    } catch (err) {
      showToast(err.message || 'Failed to update status', 'error');
    }
  };

  const filtered = passes.filter((p) => {
    if (p.status !== activeTab) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      String(p.visitorName || '').toLowerCase().includes(q) ||
      String(p.visitorPhone || '').includes(q) ||
      String(p.passToken || '').toLowerCase().includes(q) ||
      String(p.passNumber || '').includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-orange-700">
            <ShieldCheck className="w-3.5 h-3.5" /> DEPARTMENT VISITORS
          </p>
          <h1 className="text-[clamp(1.35rem,2.4vw,1.75rem)] font-extrabold text-surface-900 mt-0.5">
            Department Gate Pass Visitors
          </h1>
          <p className="text-xs sm:text-sm text-surface-500">
            Visitors assigned to you or your department. Optionally confirm whether they arrived at your department.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-surface-200 text-xs font-semibold text-surface-700 hover:bg-surface-50 shadow-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl p-4 border border-surface-200/80 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wide text-surface-500">TODAY&apos;S VISITORS</p>
          <p className="text-2xl font-extrabold text-surface-900 mt-1">{summary.todayTotalCount ?? 0}</p>
        </div>
        <div className="bg-emerald-50/80 rounded-2xl p-4 border border-emerald-200 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">CURRENTLY INSIDE</p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">{summary.insideCount ?? 0}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-surface-200/80 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wide text-surface-500">TOTAL VISITORS</p>
          <p className="text-2xl font-extrabold text-surface-900 mt-1">{summary.totalCount ?? 0}</p>
        </div>
        <div className="bg-orange-50/70 rounded-2xl p-4 border border-orange-200/80 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wide text-orange-700">VISITED / PENDING</p>
          <p className="text-2xl font-extrabold text-orange-700 mt-1">
            {summary.visitedCount ?? 0}{' '}
            <span className="text-xs font-semibold text-orange-600">({summary.pendingCount ?? 0} pending)</span>
          </p>
        </div>
      </div>

      {/* Tabs + Search + List */}
      <div className="bg-white rounded-3xl p-5 border border-surface-200/80 shadow-sm space-y-4">
        <div className="grid grid-cols-2 bg-surface-100/80 p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => setActiveTab('IN')}
            className={`py-2.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'IN' ? 'bg-white text-orange-700 shadow-sm' : 'text-surface-600 hover:text-surface-900'
            }`}
          >
            Active visitors (IN)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('OUT')}
            className={`py-2.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'OUT' ? 'bg-white text-orange-700 shadow-sm' : 'text-surface-600 hover:text-surface-900'
            }`}
          >
            Checked out (OUT)
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-surface-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search visitor name, phone, or pass ID"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-surface-200 text-xs focus:outline-none focus:border-orange-400"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="border border-dashed border-surface-200 rounded-2xl py-12 text-center space-y-1.5">
            <User className="w-7 h-7 text-surface-300 mx-auto" />
            <p className="text-xs font-bold text-surface-700">No visitors for your department</p>
            <p className="text-[11px] text-surface-400">Visitors directed to you or your department will appear here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((p) => (
              <div
                key={p._id}
                className="p-4 rounded-2xl bg-white border border-surface-200/90 flex flex-wrap items-center justify-between gap-4 hover:border-orange-200 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {p.visitorPhotoUrl ? (
                    <img src={p.visitorPhotoUrl} alt="" className="w-12 h-12 rounded-xl object-cover border border-surface-200 shrink-0" />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-surface-100 text-surface-400 flex items-center justify-center shrink-0">
                      <User className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-surface-900">{p.visitorName}</span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${p.status === 'IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-surface-100 text-surface-700'}`}>
                        {p.status}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        p.departmentVisitStatus === 'VISITED'
                          ? 'bg-emerald-100 text-emerald-700'
                          : p.departmentVisitStatus === 'NOT_VISITED'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                      }`}>
                        {p.departmentVisitStatus === 'VISITED'
                          ? 'Visited'
                          : p.departmentVisitStatus === 'NOT_VISITED'
                            ? 'Not Arrived'
                            : 'Pending Arrival'}
                      </span>
                    </div>
                    <p className="text-xs text-surface-600 font-medium">{p.visitorPhone}</p>
                    <p className="text-[11px] text-surface-500 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" /> In {fmtDateTime(p.inTime)}
                      </span>
                      {p.outTime && <span>Out {fmtDateTime(p.outTime)}</span>}
                      <span>Pass #{p.passNumber || p.passToken}</span>
                      <span>Dept: {p.targetDepartment}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleMark(p._id, 'VISITED')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                      p.departmentVisitStatus === 'VISITED'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-orange-600 text-white hover:bg-orange-700'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Mark Visited
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMark(p._id, 'NOT_VISITED')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      p.departmentVisitStatus === 'NOT_VISITED'
                        ? 'bg-rose-50 border-rose-300 text-rose-700'
                        : 'bg-white border-surface-200 text-surface-700 hover:bg-surface-50'
                    }`}
                  >
                    Not Arrived
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
