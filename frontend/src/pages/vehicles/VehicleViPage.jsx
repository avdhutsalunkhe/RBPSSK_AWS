import React, { useState, useEffect } from 'react';
import { Wrench, Plus, Trash2, CheckCircle2, Navigation, FileText, X } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';
import { VEHICLE_STATUS_BADGE, downloadVehiclePdfReport } from './vehicleShared';

export function VehicleViPage() {
  const { showToast } = useToast();
  const [viTab, setViTab] = useState('requirements');
  const [viQueue, setViQueue] = useState([]);
  const [vehicleMasters, setVehicleMasters] = useState([]);
  const [driverMasters, setDriverMasters] = useState([]);
  const [reportFilter, setReportFilter] = useState({ status: 'all', startDate: '', endDate: '' });

  const [viYesModal, setViYesModal] = useState(null);
  const [viYesForm, setViYesForm] = useState({ vehicleId: '', driverId: '', remarks: '' });
  const [startModal, setStartModal] = useState(null);
  const [startForm, setStartForm] = useState({ vehicleId: '', driverId: '', startMeterReading: '', outTime: '', photo: null });
  const [endModal, setEndModal] = useState(null);
  const [endForm, setEndForm] = useState({ endMeterReading: '', inTime: '', photo: null });

  const [newVehicle, setNewVehicle] = useState({
    vehicleNo: '',
    typeModel: '',
    sittingCapacity: 4,
    policyNumber: '',
    policyProvider: '',
    policyExpiryDate: '',
    pucNumber: '',
    pucExpiryDate: ''
  });
  const [newDriver, setNewDriver] = useState({
    driverName: '',
    phoneNumber: '',
    licenseNo: '',
    licenseExpiryDate: '',
    badgeOrPolicyNo: '',
    policyExpiryDate: ''
  });

  const loadViAll = async () => {
    try {
      const [q, vm, dm] = await Promise.all([
        api.get('/api/vehicles/requests/vi-queue'),
        api.get('/api/vehicles/masters'),
        api.get('/api/vehicles/drivers')
      ]);
      setViQueue(q.requests || []);
      setVehicleMasters(vm.vehicles || []);
      setDriverMasters(dm.drivers || []);
    } catch {}
  };

  useEffect(() => {
    loadViAll();
  }, []);

  const handleViReplyNo = async (id) => {
    const remarks = window.prompt('Reason for unavailability:', '') || 'Vehicle not available';
    try {
      await api.patch(`/api/vehicles/requests/${id}/vi-reply`, { availability: 'NO', remarks });
      showToast('Replied NO to GMA!', 'success');
      loadViAll();
    } catch (err) {
      showToast(err.message || 'Failed to send reply', 'error');
    }
  };

  const handleViReplyYesSubmit = async (e) => {
    e.preventDefault();
    if (!viYesModal) return;
    try {
      await api.patch(`/api/vehicles/requests/${viYesModal._id}/vi-reply`, {
        availability: 'YES',
        vehicleId: viYesForm.vehicleId,
        driverId: viYesForm.driverId,
        remarks: viYesForm.remarks
      });
      showToast('Replied YES with allotted vehicle!', 'success');
      setViYesModal(null);
      setViYesForm({ vehicleId: '', driverId: '', remarks: '' });
      loadViAll();
    } catch (err) {
      showToast(err.message || 'Failed to send reply', 'error');
    }
  };

  const handleStartTrip = async (e) => {
    e.preventDefault();
    if (!startModal) return;
    const fd = new FormData();
    fd.append('vehicleId', startForm.vehicleId);
    fd.append('driverId', startForm.driverId);
    fd.append('startMeterReading', startForm.startMeterReading);
    if (startForm.outTime) fd.append('outTime', startForm.outTime);
    if (startForm.photo) fd.append('startMeterPhoto', startForm.photo);

    try {
      await api.patch(`/api/vehicles/requests/${startModal._id}/start-trip`, fd);
      showToast('Trip started and vehicle dispatched!', 'success');
      setStartModal(null);
      setStartForm({ vehicleId: '', driverId: '', startMeterReading: '', outTime: '', photo: null });
      loadViAll();
    } catch (err) {
      showToast(err.message || 'Failed to start trip', 'error');
    }
  };

  const handleEndTrip = async (e) => {
    e.preventDefault();
    if (!endModal) return;
    const fd = new FormData();
    fd.append('endMeterReading', endForm.endMeterReading);
    if (endForm.inTime) fd.append('inTime', endForm.inTime);
    if (endForm.photo) fd.append('endMeterPhoto', endForm.photo);

    try {
      const res = await api.patch(`/api/vehicles/requests/${endModal._id}/end-trip`, fd);
      showToast(`Trip completed! Distance: ${res.totalDistanceKm} km`, 'success');
      setEndModal(null);
      setEndForm({ endMeterReading: '', inTime: '', photo: null });
      loadViAll();
    } catch (err) {
      showToast(err.message || 'Failed to end trip', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-[clamp(1.25rem,2.5vw,2rem)] border border-surface-200/80 shadow-card flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-[clamp(1.2rem,2vw,1.5rem)] font-extrabold text-surface-900">VI Vehicle Operations</h1>
            <p className="text-xs sm:text-sm text-surface-500">Allot vehicles, dispatch trips with meter proof, manage masters, and export PDF reports.</p>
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

      <div className="bg-white rounded-3xl p-4 border border-surface-200/80 shadow-card flex flex-wrap gap-2">
        {[
          { id: 'requirements', label: 'GMA Requirements' },
          { id: 'dispatch', label: 'Dispatch & Active Trips' },
          { id: 'vehicles', label: 'Vehicle Master' },
          { id: 'drivers', label: 'Driver Master' }
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setViTab(t.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
              viTab === t.id ? 'bg-emerald-600 text-white' : 'bg-surface-50 text-surface-600 hover:bg-surface-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {viTab === 'requirements' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
          <h3 className="text-sm font-bold text-surface-900">Requirements from GMA</h3>
          {viQueue.filter((r) => r.status === 'SENT_TO_VI').length === 0 ? (
            <p className="text-xs text-surface-400">No pending requirements from GMA.</p>
          ) : (
            viQueue.filter((r) => r.status === 'SENT_TO_VI').map((r) => (
              <div key={r._id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-surface-900">{r.requestCode} · {r.requester?.name} → {(r.locations || []).join(' → ')}</p>
                  <p className="text-surface-500">
                    {r.requiredDate} · {r.requiredStartTime || r.requiredTime}{r.requiredEndTime ? `–${r.requiredEndTime}` : ''} · {r.requester?.passengerCount} pax
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setViYesModal(r);
                      setViYesForm({ vehicleId: '', driverId: '', remarks: '' });
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold"
                  >
                    Reply YES &amp; Allot Vehicle
                  </button>
                  <button type="button" onClick={() => handleViReplyNo(r._id)} className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-semibold">
                    Reply NO
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {viTab === 'dispatch' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
          <h3 className="text-sm font-bold text-surface-900">Dispatch &amp; Trip Meter Tracking</h3>
          {viQueue.filter((r) => ['APPROVED', 'IN_PROGRESS', 'COMPLETED'].includes(r.status)).map((r) => (
            <div key={r._id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold">{r.requestCode}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${VEHICLE_STATUS_BADGE[r.status]}`}>{r.status}</span>
                </div>
                <p className="font-bold text-surface-900">{r.requester?.name} → {(r.locations || []).join(' → ')}</p>
                <p className="text-surface-500">{r.requiredDate} · {r.requiredStartTime || r.requiredTime}{r.requiredEndTime ? `–${r.requiredEndTime}` : ''}</p>
                {r.dispatch?.vehicleNo && (
                  <p className="text-surface-700 font-semibold">
                    {r.dispatch.vehicleNo} · Driver: {r.dispatch.driverName || '-'} · Start Meter: {r.dispatch.startMeterReading ?? '-'}
                    {r.dispatch.outTime && ` (${r.dispatch.outTime})`}
                    {r.dispatch.endMeterReading !== null && ` → End Meter: ${r.dispatch.endMeterReading}${r.dispatch.inTime ? ` (${r.dispatch.inTime})` : ''} (${r.dispatch.totalDistanceKm} km)`}
                    {r.dispatch.dieselLiters !== null && r.dispatch.dieselLiters !== undefined && (
                      <> · Diesel: {r.dispatch.dieselLiters} L{r.dispatch.mileageKmPerLiter ? ` (${r.dispatch.mileageKmPerLiter} km/L)` : ''}</>
                    )}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                {r.status === 'APPROVED' && (
                  <button
                    type="button"
                    onClick={() => {
                      setStartModal(r);
                      const nowTime = new Date().toTimeString().slice(0, 5);
                      setStartForm({
                        vehicleId: r.dispatch?.vehicleId || '',
                        driverId: r.dispatch?.driverId || '',
                        startMeterReading: '',
                        outTime: nowTime,
                        photo: null
                      });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 text-white font-semibold"
                  >
                    <Navigation className="w-3.5 h-3.5" /> Start Trip
                  </button>
                )}
                {r.status === 'IN_PROGRESS' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEndModal(r);
                      const nowTime = new Date().toTimeString().slice(0, 5);
                      setEndForm({ endMeterReading: '', inTime: nowTime, photo: null });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> End Trip
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {viTab === 'vehicles' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
          <h3 className="text-sm font-bold text-surface-900">Vehicle Master ({vehicleMasters.length})</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.post('/api/vehicles/masters', newVehicle);
                setNewVehicle({
                  vehicleNo: '',
                  typeModel: '',
                  sittingCapacity: 4,
                  policyNumber: '',
                  policyProvider: '',
                  policyExpiryDate: '',
                  pucNumber: '',
                  pucExpiryDate: ''
                });
                showToast('Vehicle added!', 'success');
                loadViAll();
              } catch (err) { showToast(err.message || 'Failed', 'error'); }
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5"
          >
            <input type="text" required placeholder="Vehicle No (MH-10-XX-0001)" value={newVehicle.vehicleNo} onChange={(e) => setNewVehicle((p) => ({ ...p, vehicleNo: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <input type="text" required placeholder="Type / Model (e.g. Bolero)" value={newVehicle.typeModel} onChange={(e) => setNewVehicle((p) => ({ ...p, typeModel: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <input type="number" min={1} required placeholder="Seats" value={newVehicle.sittingCapacity} onChange={(e) => setNewVehicle((p) => ({ ...p, sittingCapacity: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <input type="text" placeholder="Insurance Policy No" value={newVehicle.policyNumber} onChange={(e) => setNewVehicle((p) => ({ ...p, policyNumber: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <input type="text" placeholder="Policy Provider (e.g. New India)" value={newVehicle.policyProvider} onChange={(e) => setNewVehicle((p) => ({ ...p, policyProvider: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <div>
              <label className="block text-[10px] text-surface-500 mb-0.5">Policy Expiry</label>
              <input type="date" value={newVehicle.policyExpiryDate} onChange={(e) => setNewVehicle((p) => ({ ...p, policyExpiryDate: e.target.value }))} className="w-full px-3 py-1.5 rounded-xl border border-surface-200 text-xs" />
            </div>
            <input type="text" placeholder="PUC Certificate No" value={newVehicle.pucNumber} onChange={(e) => setNewVehicle((p) => ({ ...p, pucNumber: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <div>
              <label className="block text-[10px] text-surface-500 mb-0.5">PUC Expiry</label>
              <input type="date" value={newVehicle.pucExpiryDate} onChange={(e) => setNewVehicle((p) => ({ ...p, pucExpiryDate: e.target.value }))} className="w-full px-3 py-1.5 rounded-xl border border-surface-200 text-xs" />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <Button type="submit" size="sm" icon={Plus}>Add Vehicle</Button>
            </div>
          </form>
          <div className="auto-grid-cards gap-3">
            {vehicleMasters.map((v) => {
              const today = new Date().toISOString().slice(0, 10);
              const policyExpired = Boolean(v.policyExpiryDate && v.policyExpiryDate < today);
              const pucExpired = Boolean(v.pucExpiryDate && v.pucExpiryDate < today);
              return (
                <div key={v._id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <p className="font-bold text-surface-900">{v.vehicleNo} · {v.typeModel}</p>
                    <p className="text-surface-500">Seats: {v.sittingCapacity} · Status: <strong>{v.status}</strong></p>
                    {(v.policyNumber || v.policyExpiryDate) && (
                      <p className={policyExpired ? 'text-rose-700 font-semibold' : 'text-surface-600'}>
                        Policy: {v.policyNumber || '-'} {v.policyProvider ? `(${v.policyProvider})` : ''} · Exp: {v.policyExpiryDate || '-'} {policyExpired ? '· EXPIRED' : ''}
                      </p>
                    )}
                    {(v.pucNumber || v.pucExpiryDate) && (
                      <p className={pucExpired ? 'text-rose-700 font-semibold' : 'text-surface-600'}>
                        PUC: {v.pucNumber || '-'} · Exp: {v.pucExpiryDate || '-'} {pucExpired ? '· EXPIRED' : ''}
                      </p>
                    )}
                  </div>
                  <button type="button" onClick={async () => { await api.delete(`/api/vehicles/masters/${v._id}`); loadViAll(); }} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 shrink-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {viTab === 'drivers' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
          <h3 className="text-sm font-bold text-surface-900">Driver Master ({driverMasters.length})</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.post('/api/vehicles/drivers', newDriver);
                setNewDriver({
                  driverName: '',
                  phoneNumber: '',
                  licenseNo: '',
                  licenseExpiryDate: '',
                  badgeOrPolicyNo: '',
                  policyExpiryDate: ''
                });
                showToast('Driver added!', 'success');
                loadViAll();
              } catch (err) { showToast(err.message || 'Failed', 'error'); }
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5"
          >
            <input type="text" required placeholder="Driver Name" value={newDriver.driverName} onChange={(e) => setNewDriver((p) => ({ ...p, driverName: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <input type="text" required placeholder="Phone Number" value={newDriver.phoneNumber} onChange={(e) => setNewDriver((p) => ({ ...p, phoneNumber: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <input type="text" placeholder="License No" value={newDriver.licenseNo} onChange={(e) => setNewDriver((p) => ({ ...p, licenseNo: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <div>
              <label className="block text-[10px] text-surface-500 mb-0.5">License Expiry</label>
              <input type="date" value={newDriver.licenseExpiryDate} onChange={(e) => setNewDriver((p) => ({ ...p, licenseExpiryDate: e.target.value }))} className="w-full px-3 py-1.5 rounded-xl border border-surface-200 text-xs" />
            </div>
            <input type="text" placeholder="Driver Policy / Badge No" value={newDriver.badgeOrPolicyNo} onChange={(e) => setNewDriver((p) => ({ ...p, badgeOrPolicyNo: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <div>
              <label className="block text-[10px] text-surface-500 mb-0.5">Driver Policy Expiry</label>
              <input type="date" value={newDriver.policyExpiryDate} onChange={(e) => setNewDriver((p) => ({ ...p, policyExpiryDate: e.target.value }))} className="w-full px-3 py-1.5 rounded-xl border border-surface-200 text-xs" />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Button type="submit" size="sm" icon={Plus}>Add Driver</Button>
            </div>
          </form>
          <div className="auto-grid-cards gap-3">
            {driverMasters.map((d) => {
              const today = new Date().toISOString().slice(0, 10);
              const licExpired = Boolean(d.licenseExpiryDate && d.licenseExpiryDate < today);
              const polExpired = Boolean(d.policyExpiryDate && d.policyExpiryDate < today);
              return (
                <div key={d._id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <p className="font-bold text-surface-900">{d.driverName}</p>
                    <p className="text-surface-500">{d.phoneNumber} · {d.status}</p>
                    {(d.licenseNo || d.licenseExpiryDate) && (
                      <p className={licExpired ? 'text-rose-700 font-semibold' : 'text-surface-600'}>
                        License: {d.licenseNo || '-'} · Exp: {d.licenseExpiryDate || '-'} {licExpired ? '· EXPIRED' : ''}
                      </p>
                    )}
                    {(d.badgeOrPolicyNo || d.policyExpiryDate) && (
                      <p className={polExpired ? 'text-rose-700 font-semibold' : 'text-surface-600'}>
                        Policy/Badge: {d.badgeOrPolicyNo || '-'} · Exp: {d.policyExpiryDate || '-'} {polExpired ? '· EXPIRED' : ''}
                      </p>
                    )}
                  </div>
                  <button type="button" onClick={async () => { await api.delete(`/api/vehicles/drivers/${d._id}`); loadViAll(); }} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 shrink-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {viYesModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleViReplyYesSubmit} className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 my-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-surface-900">Allot Vehicle &amp; Reply YES: {viYesModal.requestCode}</h3>
              <button type="button" onClick={() => setViYesModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-surface-600 mb-1">Allot Vehicle *</label>
              <select required value={viYesForm.vehicleId} onChange={(e) => setViYesForm((p) => ({ ...p, vehicleId: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs">
                <option value="">Select Vehicle *</option>
                {vehicleMasters.map((v) => (
                  <option key={v._id} value={v._id}>{v.vehicleNo} — {v.typeModel} ({v.sittingCapacity} seats) [{v.status}]</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-surface-600 mb-1">Driver (Optional)</label>
              <select value={viYesForm.driverId} onChange={(e) => setViYesForm((p) => ({ ...p, driverId: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs">
                <option value="">Select Driver (Optional)</option>
                {driverMasters.map((d) => (
                  <option key={d._id} value={d._id}>{d.driverName} ({d.phoneNumber}) [{d.status}]</option>
                ))}
              </select>
            </div>
            <input type="text" placeholder="Remarks (optional)" value={viYesForm.remarks} onChange={(e) => setViYesForm((p) => ({ ...p, remarks: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <Button type="submit" size="sm">Confirm YES &amp; Allot Vehicle</Button>
          </form>
        </div>
      )}

      {startModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleStartTrip} className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 my-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-surface-900">Start Trip: {startModal.requestCode}</h3>
              <button type="button" onClick={() => setStartModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <select required value={startForm.vehicleId} onChange={(e) => setStartForm((p) => ({ ...p, vehicleId: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs">
              <option value="">Select Vehicle *</option>
              {vehicleMasters.map((v) => <option key={v._id} value={v._id}>{v.vehicleNo} — {v.typeModel} ({v.sittingCapacity} seats) [{v.status}]</option>)}
            </select>
            <select required value={startForm.driverId} onChange={(e) => setStartForm((p) => ({ ...p, driverId: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs">
              <option value="">Select Driver *</option>
              {driverMasters.map((d) => <option key={d._id} value={d._id}>{d.driverName} ({d.phoneNumber}) [{d.status}]</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-surface-600 mb-1">Starting Time *</label>
                <input type="time" required value={startForm.outTime} onChange={(e) => setStartForm((p) => ({ ...p, outTime: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs" />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-surface-600 mb-1">Start Meter (km) *</label>
                <input type="number" required placeholder="e.g. 45200" value={startForm.startMeterReading} onChange={(e) => setStartForm((p) => ({ ...p, startMeterReading: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">Start Odometer Photo</label>
              <input type="file" accept="image/*" capture="environment" onChange={(e) => setStartForm((p) => ({ ...p, photo: e.target.files?.[0] || null }))} className="text-xs" />
            </div>
            <Button type="submit" size="sm">Confirm Dispatch &amp; Start Trip</Button>
          </form>
        </div>
      )}

      {endModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleEndTrip} className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 my-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-surface-900">End Trip: {endModal.requestCode}</h3>
              <button type="button" onClick={() => setEndModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-surface-500">Start Meter: <strong>{endModal.dispatch?.startMeterReading} km</strong></p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-surface-600 mb-1">End Time *</label>
                <input type="time" required value={endForm.inTime} onChange={(e) => setEndForm((p) => ({ ...p, inTime: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs" />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-surface-600 mb-1">End Meter (km) *</label>
                <input type="number" required min={endModal.dispatch?.startMeterReading || 0} placeholder="e.g. 45285" value={endForm.endMeterReading} onChange={(e) => setEndForm((p) => ({ ...p, endMeterReading: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs" />
              </div>
            </div>
            {endForm.endMeterReading && Number(endForm.endMeterReading) >= Number(endModal.dispatch?.startMeterReading || 0) && (
              <p className="text-xs font-bold text-emerald-700">
                Calculated Distance: {(Number(endForm.endMeterReading) - Number(endModal.dispatch?.startMeterReading || 0)).toFixed(2)} km
              </p>
            )}
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">End Odometer Photo</label>
              <input type="file" accept="image/*" capture="environment" onChange={(e) => setEndForm((p) => ({ ...p, photo: e.target.files?.[0] || null }))} className="text-xs" />
            </div>
            <Button type="submit" size="sm">Complete Trip</Button>
          </form>
        </div>
      )}
    </div>
  );
}
