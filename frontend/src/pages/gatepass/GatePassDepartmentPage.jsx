import React, { useState, useEffect } from 'react';
import { Users, CheckCircle2, XCircle } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

export function GatePassDepartmentPage() {
  const { showToast } = useToast();
  const [summary, setSummary] = useState({});
  const [passes, setPasses] = useState([]);

  const loadData = async () => {
    try {
      const data = await api.get('/api/gatepass/department');
      setSummary(data.summary || {});
      setPasses(data.passes || []);
    } catch {}
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleMark = async (id, status) => {
    try {
      await api.patch(`/api/gatepass/department/${id}/visit-status`, { status });
      showToast(`Marked ${status}!`, 'success');
      loadData();
    } catch (err) {
      showToast(err.message || 'Failed to update status', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-[clamp(1.25rem,2.5vw,2rem)] border border-surface-200/80 shadow-card flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
          <Users className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-[clamp(1.2rem,2vw,1.5rem)] font-extrabold text-surface-900">Department Visitor Desk</h1>
          <p className="text-xs sm:text-sm text-surface-500">Verify visitors assigned to your department and mark visit status.</p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Today Total', val: summary.todayTotalCount ?? 0, color: 'text-surface-900' },
          { label: 'Inside Now', val: summary.insideCount ?? 0, color: 'text-sky-600' },
          { label: 'Checked Out', val: summary.checkedOutCount ?? 0, color: 'text-surface-600' },
          { label: 'Visited', val: summary.visitedCount ?? 0, color: 'text-emerald-600' },
          { label: 'Pending', val: summary.pendingCount ?? 0, color: 'text-amber-600' }
        ].map((k) => (
          <div key={k.label} className="bg-white rounded-2xl p-4 border border-surface-200/80 shadow-card">
            <p className="text-[11px] font-semibold text-surface-500">{k.label}</p>
            <p className={`text-xl font-extrabold mt-0.5 ${k.color}`}>{k.val}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
        <h3 className="text-sm font-bold text-surface-900">Assigned Visitors ({passes.length})</h3>
        {passes.length === 0 ? (
          <p className="text-xs text-surface-400 py-4">No visitors assigned to your department.</p>
        ) : (
          <div className="space-y-2.5">
            {passes.map((p) => (
              <div key={p._id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {p.visitorPhotoUrl && <img src={p.visitorPhotoUrl} alt="" className="w-11 h-11 rounded-xl object-cover border border-surface-200" />}
                  <div>
                    <p className="font-bold text-surface-900">{p.visitorName} ({p.visitorPhone}) · <span className="font-mono text-sky-700">{p.passToken}</span></p>
                    <p className="text-surface-500">From: {p.comingFrom || '-'} · Reason: {p.visitReason || '-'} · Dept Status: <strong>{p.departmentVisitStatus}</strong></p>
                  </div>
                </div>
                {p.departmentVisitStatus === 'PENDING' && (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => handleMark(p._id, 'VISITED')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Visited
                    </button>
                    <button type="button" onClick={() => handleMark(p._id, 'NOT_VISITED')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 text-white font-semibold">
                      <XCircle className="w-3.5 h-3.5" /> Not Visited
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
