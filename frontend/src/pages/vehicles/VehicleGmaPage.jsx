import React, { useState, useEffect } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, FileText } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { VEHICLE_STATUS_BADGE, downloadVehiclePdfReport } from './vehicleShared';

export function VehicleGmaPage() {
  const { showToast } = useToast();
  const [gmaTab, setGmaTab] = useState('pending');
  const [requests, setRequests] = useState([]);
  const [reportFilter, setReportFilter] = useState({ status: 'all', startDate: '', endDate: '' });

  const loadRequests = async () => {
    try {
      const data = await api.get('/api/vehicles/requests');
      setRequests(data.requests || []);
    } catch {}
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const handleForward = async (id) => {
    try {
      await api.patch(`/api/vehicles/requests/${id}/ask-vi`, {});
      showToast('Requirement forwarded to VI!', 'success');
      loadRequests();
    } catch (err) {
      showToast(err.message || 'Failed to forward', 'error');
    }
  };

  const handleDecision = async (id, decision) => {
    const remarks = decision === 'REJECTED' ? window.prompt('Rejection reason (optional):', '') || '' : '';
    try {
      await api.patch(`/api/vehicles/requests/${id}/gma-decision`, { decision, remarks });
      showToast(`Request ${decision}!`, 'success');
      loadRequests();
    } catch (err) {
      showToast(err.message || 'Failed to update decision', 'error');
    }
  };

  const filtered = requests.filter((r) => {
    if (gmaTab === 'pending') return r.status === 'PENDING_GMA';
    if (gmaTab === 'waiting') return r.status === 'SENT_TO_VI';
    if (gmaTab === 'replied') return r.status === 'VI_YES' || r.status === 'VI_NO';
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-[clamp(1.25rem,2.5vw,2rem)] border border-surface-200/80 shadow-card flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-[clamp(1.2rem,2vw,1.5rem)] font-extrabold text-surface-900">GMA Vehicle Approval</h1>
            <p className="text-xs sm:text-sm text-surface-500">Review requests, forward to VI, issue final approval, and export PDF reports.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input type="date" value={reportFilter.startDate} onChange={(e) => setReportFilter((p) => ({ ...p, startDate: e.target.value }))} className="px-2.5 py-1.5 rounded-xl border border-surface-200 text-xs" />
          <input type="date" value={reportFilter.endDate} onChange={(e) => setReportFilter((p) => ({ ...p, endDate: e.target.value }))} className="px-2.5 py-1.5 rounded-xl border border-surface-200 text-xs" />
          <button
            type="button"
            onClick={() => downloadVehiclePdfReport(reportFilter)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
          >
            <FileText className="w-3.5 h-3.5" /> Export PDF Report
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'pending', label: 'Pending Review' },
            { id: 'waiting', label: 'Waiting for VI' },
            { id: 'replied', label: 'VI Replied (Action Needed)' },
            { id: 'all', label: 'All / History' }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setGmaTab(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                gmaTab === t.id ? 'bg-indigo-600 text-white' : 'bg-surface-50 text-surface-600 hover:bg-surface-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {filtered.length === 0 ? (
            <p className="text-xs text-surface-400 py-4">No requests in this queue.</p>
          ) : (
            filtered.map((r) => (
              <div key={r._id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-surface-900">{r.requestCode}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${VEHICLE_STATUS_BADGE[r.status] || ''}`}>
                      {r.status}
                    </span>
                  </div>
                  <p className="font-bold text-surface-900">
                    {r.requester?.name} ({r.requester?.position}) → {(r.locations || []).join(' → ')}
                  </p>
                  <p className="text-surface-500">
                    {r.requiredDate} · {r.requiredStartTime || r.requiredTime}{r.requiredEndTime ? `–${r.requiredEndTime}` : ''} · {r.requester?.passengerCount} pax · {r.requester?.work}
                  </p>
                  {r.viResponse?.availability && (
                    <p className={`font-bold ${r.viResponse.availability === 'YES' ? 'text-emerald-700' : 'text-rose-700'}`}>
                      VI Reply: {r.viResponse.availability}
                      {r.dispatch?.vehicleNo ? ` · Allotted: ${r.dispatch.vehicleNo} (${r.dispatch.vehicleModel})` : ''}
                      {r.viResponse.remarks ? ` (${r.viResponse.remarks})` : ''}
                    </p>
                  )}
                  {r.dispatch?.totalDistanceKm !== null && r.dispatch?.totalDistanceKm !== undefined && (
                    <p className="font-bold text-blue-700">
                      {r.dispatch.vehicleNo} · Distance: {r.dispatch.totalDistanceKm} km
                      {r.dispatch.dieselLiters !== null && r.dispatch.dieselLiters !== undefined && (
                        <> · Diesel: {r.dispatch.dieselLiters} L{r.dispatch.mileageKmPerLiter ? ` (${r.dispatch.mileageKmPerLiter} km/L)` : ''}</>
                      )}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {r.status === 'PENDING_GMA' && (
                    <button
                      type="button"
                      onClick={() => handleForward(r._id)}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-semibold"
                    >
                      Send Requirement to VI
                    </button>
                  )}
                  {['PENDING_GMA', 'SENT_TO_VI', 'VI_YES', 'VI_NO'].includes(r.status) && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDecision(r._id, 'APPROVED')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDecision(r._id, 'REJECTED')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 text-white font-semibold"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
