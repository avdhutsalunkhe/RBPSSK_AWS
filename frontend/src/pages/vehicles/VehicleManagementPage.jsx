import React, { useState, useEffect } from 'react';
import {
  Car,
  UserCheck,
  Wrench,
  Plus,
  Trash2,
  Send,
  CheckCircle2,
  XCircle,
  MapPin,
  Camera,
  Navigation,
  ShieldCheck,
  Users,
  X
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';

const STATUS_BADGE = {
  PENDING_GMA: 'bg-amber-100 text-amber-800',
  SENT_TO_VI: 'bg-indigo-100 text-indigo-800',
  VI_YES: 'bg-emerald-100 text-emerald-800',
  VI_NO: 'bg-rose-100 text-rose-800',
  APPROVED: 'bg-teal-100 text-teal-800',
  REJECTED: 'bg-rose-100 text-rose-800',
  IN_PROGRESS: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-slate-200 text-slate-800'
};

const STEPPER_STEPS = [
  { key: 'PENDING_GMA', label: 'User' },
  { key: 'SENT_TO_VI', label: 'GMA → VI' },
  { key: 'VI_YES', label: 'VI Reply' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'IN_PROGRESS', label: 'Dispatched' },
  { key: 'COMPLETED', label: 'Completed' }
];

function getStepIndex(status) {
  if (status === 'PENDING_GMA') return 0;
  if (status === 'SENT_TO_VI') return 1;
  if (status === 'VI_YES' || status === 'VI_NO') return 2;
  if (status === 'APPROVED' || status === 'REJECTED') return 3;
  if (status === 'IN_PROGRESS') return 4;
  if (status === 'COMPLETED') return 5;
  return 0;
}

export function VehicleManagementPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const isSuperAdmin = user?.role === 'superadmin' || user?.username === '2668';
  const roles = isSuperAdmin
    ? ['user', 'gma', 'vi']
    : (Array.isArray(user?.vehicleRoles) ? user.vehicleRoles : (user?.role === 'admin' ? ['user', 'gma', 'vi'] : ['user']));

  const canUser = roles.includes('user');
  const canGma = roles.includes('gma');
  const canVi = roles.includes('vi');

  const moduleTabs = [
    ...(canUser ? [{ id: 'user', label: 'Module 1: Book Vehicle', icon: Car }] : []),
    ...(canGma ? [{ id: 'gma', label: 'Module 2: GMA Approval', icon: ShieldCheck }] : []),
    ...(canVi ? [{ id: 'vi', label: 'Module 3: VI Operations', icon: Wrench }] : [])
  ];

  const [activeModule, setActiveModule] = useState(moduleTabs[0]?.id || 'user');

  // Module 1 State
  const [bookingForm, setBookingForm] = useState({
    name: user?.displayName || user?.username || '',
    position: user?.department || '',
    work: '',
    passengerCount: 1,
    requiredDate: '',
    requiredStartTime: '09:00',
    requiredEndTime: '18:00'
  });
  const [locations, setLocations] = useState(['']);
  const [myRequests, setMyRequests] = useState([]);
  const [submittingBooking, setSubmittingBooking] = useState(false);

  // Module 2 (GMA) State
  const [gmaTab, setGmaTab] = useState('pending');
  const [gmaRequests, setGmaRequests] = useState([]);

  // Module 3 (VI) State
  const [viTab, setViTab] = useState('requirements');
  const [viQueue, setViQueue] = useState([]);
  const [vehicleMasters, setVehicleMasters] = useState([]);
  const [driverMasters, setDriverMasters] = useState([]);
  const [maintRecords, setMaintRecords] = useState([]);
  const [maintVehicleFilter, setMaintVehicleFilter] = useState('all');

  // VI Modals & Forms
  const [startModal, setStartModal] = useState(null);
  const [startForm, setStartForm] = useState({ vehicleId: '', driverId: '', startMeterReading: '', outTime: '', photo: null });
  const [endModal, setEndModal] = useState(null);
  const [endForm, setEndForm] = useState({ endMeterReading: '', inTime: '', photo: null });

  const [newVehicle, setNewVehicle] = useState({ vehicleNo: '', typeModel: '', sittingCapacity: 4 });
  const [newDriver, setNewDriver] = useState({ driverName: '', phoneNumber: '', licenseNo: '' });
  const [newMaint, setNewMaint] = useState({
    vehicleId: '',
    serviceDate: '',
    maintenanceType: 'Servicing',
    description: '',
    cost: '',
    odometerReading: '',
    nextServiceDate: '',
    nextServiceKm: '',
    billPhoto: null
  });

  useEffect(() => {
    if (moduleTabs.length > 0 && !moduleTabs.some((m) => m.id === activeModule)) {
      setActiveModule(moduleTabs[0].id);
    }
  }, [activeModule, moduleTabs.length]);

  const loadMyRequests = async () => {
    if (!canUser) return;
    try {
      const data = await api.get('/api/vehicles/requests/my');
      setMyRequests(data.requests || []);
    } catch {}
  };

  const loadGmaRequests = async () => {
    if (!canGma) return;
    try {
      const data = await api.get('/api/vehicles/requests');
      setGmaRequests(data.requests || []);
    } catch {}
  };

  const loadViAll = async () => {
    if (!canVi) return;
    try {
      const [q, vm, dm, mn] = await Promise.all([
        api.get('/api/vehicles/requests/vi-queue'),
        api.get('/api/vehicles/masters'),
        api.get('/api/vehicles/drivers'),
        api.get(`/api/vehicles/maintenance?vehicleId=${maintVehicleFilter}`)
      ]);
      setViQueue(q.requests || []);
      setVehicleMasters(vm.vehicles || []);
      setDriverMasters(dm.drivers || []);
      setMaintRecords(mn.records || []);
    } catch {}
  };

  useEffect(() => {
    if (activeModule === 'user') loadMyRequests();
    if (activeModule === 'gma') loadGmaRequests();
    if (activeModule === 'vi') loadViAll();
  }, [activeModule, maintVehicleFilter]);

  const handleBookVehicle = async (e) => {
    e.preventDefault();
    const cleanLocs = locations.map((l) => l.trim()).filter(Boolean);
    if (!cleanLocs.length) {
      showToast('Please enter at least one destination location.', 'error');
      return;
    }
    setSubmittingBooking(true);
    try {
      await api.post('/api/vehicles/requests', { ...bookingForm, locations: cleanLocs });
      showToast('Vehicle booking request submitted to GMA!', 'success');
      setBookingForm((p) => ({ ...p, work: '', passengerCount: 1, requiredDate: '', requiredStartTime: '09:00', requiredEndTime: '18:00' }));
      setLocations(['']);
      loadMyRequests();
    } catch (err) {
      showToast(err.message || 'Booking failed', 'error');
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleGmaForward = async (id) => {
    try {
      await api.patch(`/api/vehicles/requests/${id}/ask-vi`, {});
      showToast('Requirement forwarded to VI!', 'success');
      loadGmaRequests();
    } catch (err) {
      showToast(err.message || 'Failed to forward', 'error');
    }
  };

  const handleGmaDecision = async (id, decision) => {
    const remarks = decision === 'REJECTED' ? window.prompt('Rejection reason (optional):', '') || '' : '';
    try {
      await api.patch(`/api/vehicles/requests/${id}/gma-decision`, { decision, remarks });
      showToast(`Request ${decision}!`, 'success');
      loadGmaRequests();
    } catch (err) {
      showToast(err.message || 'Failed to update decision', 'error');
    }
  };

  const handleViReply = async (id, availability) => {
    const remarks = availability === 'NO'
      ? window.prompt('Reason for unavailability:', '') || 'Vehicle not available'
      : (window.prompt('Remarks (optional):', '') || '');
    try {
      await api.patch(`/api/vehicles/requests/${id}/vi-reply`, { availability, remarks });
      showToast(`Replied ${availability} to GMA!`, 'success');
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

  const filteredGma = gmaRequests.filter((r) => {
    if (gmaTab === 'pending') return r.status === 'PENDING_GMA';
    if (gmaTab === 'waiting') return r.status === 'SENT_TO_VI';
    if (gmaTab === 'replied') return r.status === 'VI_YES' || r.status === 'VI_NO';
    return true;
  });

  const totalMaintCost = maintRecords.reduce((acc, m) => acc + (Number(m.cost) || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header + 3-Module Switcher */}
      <div className="bg-white rounded-3xl p-[clamp(1.25rem,2.5vw,2rem)] border border-surface-200/80 shadow-card">
        <h1 className="text-[clamp(1.25rem,2vw,1.625rem)] font-extrabold text-surface-900">
          Vehicle Management &amp; Dispatch System
        </h1>
        <p className="text-xs sm:text-sm text-surface-500 mt-1">
          3-Module Workflow: User Booking → GMA Approval → VI Dispatch, Meter Proof &amp; Maintenance
        </p>

        <div className="mt-5 pt-4 border-t border-surface-100 flex flex-wrap gap-2">
          {moduleTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeModule === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveModule(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                  active
                    ? 'bg-emerald-600 text-white shadow-soft'
                    : 'bg-surface-50 text-surface-600 hover:bg-surface-100 hover:text-surface-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ==========================================
          MODULE 1: USER BOOKING
         ========================================== */}
      {activeModule === 'user' && canUser && (
        <div className="auto-grid-portals gap-6">
          <form onSubmit={handleBookVehicle} className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
            <h3 className="text-sm font-bold text-surface-900">Book Official Vehicle</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Person Name"
                value={bookingForm.name}
                onChange={(e) => setBookingForm((p) => ({ ...p, name: e.target.value }))}
                className="px-3 py-2 rounded-xl border border-surface-200 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Position / Department"
                value={bookingForm.position}
                onChange={(e) => setBookingForm((p) => ({ ...p, position: e.target.value }))}
                className="px-3 py-2 rounded-xl border border-surface-200 text-xs"
              />
            </div>
            <input
              type="text"
              required
              placeholder="Official Work / Purpose"
              value={bookingForm.work}
              onChange={(e) => setBookingForm((p) => ({ ...p, work: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-surface-600 mb-1">Date *</label>
                <input
                  type="date"
                  required
                  value={bookingForm.requiredDate}
                  onChange={(e) => setBookingForm((p) => ({ ...p, requiredDate: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-surface-600 mb-1">Start Time *</label>
                <input
                  type="time"
                  required
                  value={bookingForm.requiredStartTime}
                  onChange={(e) => setBookingForm((p) => ({ ...p, requiredStartTime: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-surface-600 mb-1">End Time *</label>
                <input
                  type="time"
                  required
                  value={bookingForm.requiredEndTime}
                  onChange={(e) => setBookingForm((p) => ({ ...p, requiredEndTime: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-surface-600 mb-1">Passengers</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  placeholder="Passengers"
                  value={bookingForm.passengerCount}
                  onChange={(e) => setBookingForm((p) => ({ ...p, passengerCount: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
                />
              </div>
            </div>

            {/* Multiple Locations */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-surface-700">Destination Locations</label>
                <button
                  type="button"
                  onClick={() => setLocations((p) => [...p, ''])}
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Location
                </button>
              </div>
              {locations.map((loc, idx) => (
                <div key={idx} className="flex gap-2">
                  <input
                    type="text"
                    required
                    placeholder={`Stop ${idx + 1} (e.g. Islampur / Kolhapur)`}
                    value={loc}
                    onChange={(e) => {
                      const next = [...locations];
                      next[idx] = e.target.value;
                      setLocations(next);
                    }}
                    className="flex-1 px-3 py-2 rounded-xl border border-surface-200 text-xs"
                  />
                  {locations.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLocations((p) => p.filter((_, i) => i !== idx))}
                      className="p-2 rounded-xl bg-rose-50 text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <Button type="submit" loading={submittingBooking} icon={Send} size="sm">Submit Request</Button>
          </form>

          {/* My Requests + Live Status Stepper */}
          <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
            <h3 className="text-sm font-bold text-surface-900">My Vehicle Requests ({myRequests.length})</h3>
            <div className="space-y-3 max-h-[34rem] overflow-y-auto">
              {myRequests.length === 0 ? (
                <p className="text-xs text-surface-400">No vehicle requests submitted yet.</p>
              ) : (
                myRequests.map((r) => {
                  const activeStep = getStepIndex(r.status);
                  return (
                    <div key={r._id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-surface-900">{r.requestCode}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${STATUS_BADGE[r.status] || 'bg-surface-200'}`}>
                          {r.status}
                        </span>
                      </div>
                      <p className="font-bold text-surface-900 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{(r.locations || []).join(' → ')}</span>
                      </p>
                      <p className="text-surface-500">
                        {r.requiredDate} · Start: <strong>{r.requiredStartTime || r.requiredTime}</strong>
                        {r.requiredEndTime ? <> · End: <strong>{r.requiredEndTime}</strong></> : null}
                        {' '}· {r.requester?.passengerCount} pax · {r.requester?.work}
                      </p>

                      {/* Status Stepper */}
                      <div className="grid grid-cols-6 gap-1 pt-1">
                        {STEPPER_STEPS.map((st, idx) => (
                          <div key={st.key} className="text-center">
                            <div className={`h-1.5 rounded-full ${idx <= activeStep ? 'bg-emerald-600' : 'bg-surface-200'}`} />
                            <span className="text-[9px] text-surface-500 block mt-0.5 truncate">{st.label}</span>
                          </div>
                        ))}
                      </div>

                      {r.dispatch?.vehicleNo && (
                        <div className="p-2.5 rounded-xl bg-white border border-surface-200 text-[11px] space-y-0.5">
                          <p className="font-bold text-surface-900">
                            Vehicle: {r.dispatch.vehicleNo} ({r.dispatch.vehicleModel})
                          </p>
                          <p className="text-surface-600">
                            Driver: {r.dispatch.driverName} · {r.dispatch.driverPhone}
                          </p>
                          {r.dispatch.outTime && (
                            <p className="text-surface-600">
                              Start Time: <strong>{r.dispatch.outTime}</strong>
                              {r.dispatch.inTime ? <> · End Time: <strong>{r.dispatch.inTime}</strong></> : null}
                            </p>
                          )}
                          {r.dispatch.totalDistanceKm !== null && r.dispatch.totalDistanceKm !== undefined && (
                            <p className="font-bold text-emerald-700">Total Distance: {r.dispatch.totalDistanceKm} km</p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          MODULE 2: GMA APPROVAL AUTHORITY
         ========================================== */}
      {activeModule === 'gma' && canGma && (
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
            {filteredGma.length === 0 ? (
              <p className="text-xs text-surface-400 py-4">No requests in this queue.</p>
            ) : (
              filteredGma.map((r) => (
                <div key={r._id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-surface-900">{r.requestCode}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${STATUS_BADGE[r.status] || ''}`}>
                        {r.status}
                      </span>
                    </div>
                    <p className="font-bold text-surface-900">
                      {r.requester?.name} ({r.requester?.position}) → {(r.locations || []).join(' → ')}
                    </p>
                    <p className="text-surface-500">
                      {r.requiredDate} {r.requiredTime} · {r.requester?.passengerCount} pax · Work: {r.requester?.work}
                    </p>
                    {r.viResponse?.availability && (
                      <p className={`font-bold ${r.viResponse.availability === 'YES' ? 'text-emerald-700' : 'text-rose-700'}`}>
                        VI Reply: {r.viResponse.availability} {r.viResponse.remarks ? `(${r.viResponse.remarks})` : ''}
                      </p>
                    )}
                    {r.dispatch?.totalDistanceKm !== null && r.dispatch?.totalDistanceKm !== undefined && (
                      <p className="font-bold text-blue-700">
                        {r.dispatch.vehicleNo} · Distance: {r.dispatch.totalDistanceKm} km
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {r.status === 'PENDING_GMA' && (
                      <button
                        type="button"
                        onClick={() => handleGmaForward(r._id)}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-semibold"
                      >
                        Send Requirement to VI
                      </button>
                    )}
                    {['PENDING_GMA', 'SENT_TO_VI', 'VI_YES', 'VI_NO'].includes(r.status) && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleGmaDecision(r._id, 'APPROVED')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleGmaDecision(r._id, 'REJECTED')}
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
      )}

      {/* ==========================================
          MODULE 3: VI OPERATIONS
         ========================================== */}
      {activeModule === 'vi' && canVi && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-4 border border-surface-200/80 shadow-card flex flex-wrap gap-2">
            {[
              { id: 'requirements', label: 'GMA Requirements' },
              { id: 'dispatch', label: 'Dispatch & Active Trips' },
              { id: 'vehicles', label: 'Vehicle Master' },
              { id: 'drivers', label: 'Driver Master' },
              { id: 'maintenance', label: 'Vehicle-Wise Maintenance' }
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

          {/* VI: GMA Requirements */}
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
                      <p className="text-surface-500">{r.requiredDate} {r.requiredTime} · {r.requester?.passengerCount} pax</p>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => handleViReply(r._id, 'YES')} className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold">
                        Reply YES (Available)
                      </button>
                      <button type="button" onClick={() => handleViReply(r._id, 'NO')} className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-semibold">
                        Reply NO
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* VI: Dispatch & Active Trips */}
          {viTab === 'dispatch' && (
            <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
              <h3 className="text-sm font-bold text-surface-900">Dispatch &amp; Trip Meter Tracking</h3>
              {viQueue.filter((r) => ['APPROVED', 'IN_PROGRESS', 'COMPLETED'].includes(r.status)).map((r) => (
                <div key={r._id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold">{r.requestCode}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${STATUS_BADGE[r.status]}`}>{r.status}</span>
                    </div>
                    <p className="font-bold text-surface-900">{r.requester?.name} → {(r.locations || []).join(' → ')}</p>
                    <p className="text-surface-500">{r.requiredDate} {r.requiredTime}</p>
                    {r.dispatch?.vehicleNo && (
                      <p className="text-surface-700 font-semibold">
                        {r.dispatch.vehicleNo} · Driver: {r.dispatch.driverName} · Start Meter: {r.dispatch.startMeterReading}
                        {r.dispatch.outTime && ` (${r.dispatch.outTime})`}
                        {r.dispatch.endMeterReading !== null && ` → End Meter: ${r.dispatch.endMeterReading}${r.dispatch.inTime ? ` (${r.dispatch.inTime})` : ''} (${r.dispatch.totalDistanceKm} km)`}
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
                          setStartForm({ vehicleId: '', driverId: '', startMeterReading: '', outTime: nowTime, photo: null });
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

          {/* VI: Vehicle Master */}
          {viTab === 'vehicles' && (
            <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
              <h3 className="text-sm font-bold text-surface-900">Vehicle Master ({vehicleMasters.length})</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await api.post('/api/vehicles/masters', newVehicle);
                    setNewVehicle({ vehicleNo: '', typeModel: '', sittingCapacity: 4 });
                    showToast('Vehicle added!', 'success');
                    loadViAll();
                  } catch (err) { showToast(err.message || 'Failed', 'error'); }
                }}
                className="flex flex-wrap gap-2"
              >
                <input type="text" required placeholder="Vehicle No (MH-10-XX-0001)" value={newVehicle.vehicleNo} onChange={(e) => setNewVehicle((p) => ({ ...p, vehicleNo: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
                <input type="text" required placeholder="Type / Model (e.g. Bolero)" value={newVehicle.typeModel} onChange={(e) => setNewVehicle((p) => ({ ...p, typeModel: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
                <input type="number" min={1} required placeholder="Seats" value={newVehicle.sittingCapacity} onChange={(e) => setNewVehicle((p) => ({ ...p, sittingCapacity: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs w-24" />
                <Button type="submit" size="sm" icon={Plus}>Add Vehicle</Button>
              </form>
              <div className="auto-grid-cards gap-3">
                {vehicleMasters.map((v) => (
                  <div key={v._id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-surface-900">{v.vehicleNo} · {v.typeModel}</p>
                      <p className="text-surface-500">Seats: {v.sittingCapacity} · Status: <strong>{v.status}</strong></p>
                    </div>
                    <button type="button" onClick={async () => { await api.delete(`/api/vehicles/masters/${v._id}`); loadViAll(); }} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* VI: Driver Master */}
          {viTab === 'drivers' && (
            <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
              <h3 className="text-sm font-bold text-surface-900">Driver Master ({driverMasters.length})</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await api.post('/api/vehicles/drivers', newDriver);
                    setNewDriver({ driverName: '', phoneNumber: '', licenseNo: '' });
                    showToast('Driver added!', 'success');
                    loadViAll();
                  } catch (err) { showToast(err.message || 'Failed', 'error'); }
                }}
                className="flex flex-wrap gap-2"
              >
                <input type="text" required placeholder="Driver Name" value={newDriver.driverName} onChange={(e) => setNewDriver((p) => ({ ...p, driverName: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
                <input type="text" required placeholder="Phone Number" value={newDriver.phoneNumber} onChange={(e) => setNewDriver((p) => ({ ...p, phoneNumber: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
                <input type="text" placeholder="License No" value={newDriver.licenseNo} onChange={(e) => setNewDriver((p) => ({ ...p, licenseNo: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
                <Button type="submit" size="sm" icon={Plus}>Add Driver</Button>
              </form>
              <div className="auto-grid-cards gap-3">
                {driverMasters.map((d) => (
                  <div key={d._id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-surface-900">{d.driverName}</p>
                      <p className="text-surface-500">{d.phoneNumber} · {d.status}</p>
                    </div>
                    <button type="button" onClick={async () => { await api.delete(`/api/vehicles/drivers/${d._id}`); loadViAll(); }} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* VI: Vehicle-Wise Maintenance */}
          {viTab === 'maintenance' && (
            <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-surface-900">Vehicle-Wise Maintenance ({maintRecords.length})</h3>
                  <p className="text-xs text-surface-500">Total Cost (Filtered): <strong>₹{totalMaintCost.toLocaleString('en-IN')}</strong></p>
                </div>
                <select value={maintVehicleFilter} onChange={(e) => setMaintVehicleFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-surface-200 text-xs">
                  <option value="all">All Vehicles</option>
                  {vehicleMasters.map((v) => <option key={v._id} value={v._id}>{v.vehicleNo} ({v.typeModel})</option>)}
                </select>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fd = new FormData();
                  Object.entries(newMaint).forEach(([k, val]) => {
                    if (val !== null && val !== '') fd.append(k, val);
                  });
                  try {
                    await api.post('/api/vehicles/maintenance', fd);
                    setNewMaint({ vehicleId: '', serviceDate: '', maintenanceType: 'Servicing', description: '', cost: '', odometerReading: '', nextServiceDate: '', nextServiceKm: '', billPhoto: null });
                    showToast('Maintenance record saved!', 'success');
                    loadViAll();
                  } catch (err) { showToast(err.message || 'Failed', 'error'); }
                }}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 p-4 rounded-2xl bg-surface-50 border border-surface-200"
              >
                <select required value={newMaint.vehicleId} onChange={(e) => setNewMaint((p) => ({ ...p, vehicleId: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs">
                  <option value="">Select Vehicle *</option>
                  {vehicleMasters.map((v) => <option key={v._id} value={v._id}>{v.vehicleNo}</option>)}
                </select>
                <input type="date" required value={newMaint.serviceDate} onChange={(e) => setNewMaint((p) => ({ ...p, serviceDate: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
                <input type="text" required placeholder="Type (Oil Change, Tire, Repair)" value={newMaint.maintenanceType} onChange={(e) => setNewMaint((p) => ({ ...p, maintenanceType: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
                <input type="number" placeholder="Cost (₹)" value={newMaint.cost} onChange={(e) => setNewMaint((p) => ({ ...p, cost: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
                <input type="number" placeholder="Odometer (km)" value={newMaint.odometerReading} onChange={(e) => setNewMaint((p) => ({ ...p, odometerReading: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
                <input type="text" placeholder="Description / Work done" value={newMaint.description} onChange={(e) => setNewMaint((p) => ({ ...p, description: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs sm:col-span-2" />
                <Button type="submit" size="sm">Log Maintenance</Button>
              </form>

              <div className="space-y-2">
                {maintRecords.map((m) => (
                  <div key={m._id} className="p-3 rounded-xl bg-surface-50 border border-surface-200 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-surface-900">{m.vehicleNo} · {m.maintenanceType} ({m.serviceDate})</p>
                      <p className="text-surface-500">{m.description || '-'} · Odometer: {m.odometerReading} km</p>
                    </div>
                    <span className="font-bold text-emerald-700">₹{m.cost}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* START TRIP MODAL */}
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

      {/* END TRIP MODAL */}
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
