import React, { useState, useEffect } from 'react';
import { Car, Plus, Trash2, Send, MapPin } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';
import { VEHICLE_STATUS_BADGE } from './vehicleShared';

export function VehicleUserPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [bookingForm, setBookingForm] = useState({
    name: user?.displayName || user?.username || '',
    position: user?.department || '',
    work: '',
    passengerCount: 1,
    pickupLocation: '',
    requiredDate: '',
    endDate: '',
    requiredStartTime: '09:00',
    requiredEndTime: '18:00',
    useAccountEmail: Boolean(user?.email),
    notifyEmail: user?.email || ''
  });
  const [locations, setLocations] = useState(['']);
  const [myRequests, setMyRequests] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const loadMyRequests = async () => {
    try {
      const data = await api.get('/api/vehicles/requests/my');
      setMyRequests(data.requests || []);
    } catch {}
  };

  useEffect(() => {
    loadMyRequests();
  }, []);

  const handleBookVehicle = async (e) => {
    e.preventDefault();
    const cleanLocs = locations.map((l) => l.trim()).filter(Boolean);
    if (!cleanLocs.length) {
      showToast('Please enter at least one destination location.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/api/vehicles/requests', { ...bookingForm, locations: cleanLocs });
      showToast('Vehicle booking request submitted!', 'success');
      setBookingForm((p) => ({
        ...p,
        work: '',
        passengerCount: 1,
        pickupLocation: '',
        requiredDate: '',
        endDate: '',
        requiredStartTime: '09:00',
        requiredEndTime: '18:00'
      }));
      setLocations(['']);
      loadMyRequests();
    } catch (err) {
      showToast(err.message || 'Booking failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-[clamp(1.25rem,2.5vw,2rem)] border border-surface-200/80 shadow-card flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
          <Car className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-[clamp(1.2rem,2vw,1.5rem)] font-extrabold text-surface-900">Book Official Vehicle</h1>
          <p className="text-xs sm:text-sm text-surface-500">Submit vehicle requests and track your allotted vehicle.</p>
        </div>
      </div>

      <div className="auto-grid-portals gap-6">
        <form onSubmit={handleBookVehicle} className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
          <h3 className="text-sm font-bold text-surface-900">New Vehicle Request</h3>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-surface-600 mb-1">Pickup Location *</label>
              <input
                type="text"
                required
                placeholder="e.g. Factory Main Gate / Admin Office"
                value={bookingForm.pickupLocation}
                onChange={(e) => setBookingForm((p) => ({ ...p, pickupLocation: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-surface-600 mb-1">Passengers</label>
              <input
                type="number"
                min={1}
                max={50}
                value={bookingForm.passengerCount}
                onChange={(e) => setBookingForm((p) => ({ ...p, passengerCount: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-surface-600 mb-1">Start Date *</label>
              <input
                type="date"
                required
                value={bookingForm.requiredDate}
                onChange={(e) => setBookingForm((p) => ({ ...p, requiredDate: e.target.value, endDate: p.endDate || e.target.value }))}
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
              <label className="block text-[11px] font-bold text-surface-600 mb-1">End Date *</label>
              <input
                type="date"
                required
                min={bookingForm.requiredDate || undefined}
                value={bookingForm.endDate}
                onChange={(e) => setBookingForm((p) => ({ ...p, endDate: e.target.value }))}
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
          </div>

          <div className="p-3.5 rounded-2xl bg-surface-50 border border-surface-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-surface-800">Send travel info email to account email?</p>
                <p className="text-[11px] text-surface-500">{user?.email || 'No email saved on account'}</p>
              </div>
              <div className="inline-flex bg-white border border-surface-200 p-0.5 rounded-xl">
                <button
                  type="button"
                  onClick={() => setBookingForm((p) => ({ ...p, useAccountEmail: true, notifyEmail: user?.email || '' }))}
                  className={`px-3 py-1 rounded-lg text-xs font-bold ${bookingForm.useAccountEmail ? 'bg-emerald-600 text-white' : 'text-surface-600'}`}
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setBookingForm((p) => ({ ...p, useAccountEmail: false, notifyEmail: p.useAccountEmail ? '' : p.notifyEmail }))}
                  className={`px-3 py-1 rounded-lg text-xs font-bold ${!bookingForm.useAccountEmail ? 'bg-surface-900 text-white' : 'text-surface-600'}`}
                >
                  No (Other Email)
                </button>
              </div>
            </div>
            {(!bookingForm.useAccountEmail || !user?.email) && (
              <input
                type="email"
                required
                placeholder="Enter email address for travel details..."
                value={bookingForm.notifyEmail}
                onChange={(e) => setBookingForm((p) => ({ ...p, notifyEmail: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs bg-white"
              />
            )}
          </div>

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
                  placeholder={`Stop ${idx + 1} (Enter destination)`}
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

          <Button type="submit" loading={submitting} icon={Send} size="sm">Submit Request</Button>
        </form>

        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
          <h3 className="text-sm font-bold text-surface-900">My Vehicle Requests ({myRequests.length})</h3>
          <div className="space-y-3 max-h-[34rem] overflow-y-auto">
            {myRequests.length === 0 ? (
              <p className="text-xs text-surface-400">No vehicle requests submitted yet.</p>
            ) : (
              myRequests.map((r) => (
                <div key={r._id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-surface-900">{r.requestCode}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${VEHICLE_STATUS_BADGE[r.status] || 'bg-surface-200'}`}>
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

                  {r.dispatch?.vehicleNo && (
                    <div className="p-2.5 rounded-xl bg-white border border-surface-200 text-[11px] space-y-0.5">
                      <p className="font-bold text-surface-900">
                        Allotted Vehicle: {r.dispatch.vehicleNo} ({r.dispatch.vehicleModel})
                      </p>
                      {r.dispatch.driverName && (
                        <p className="text-surface-600">
                          Driver: {r.dispatch.driverName}{r.dispatch.driverPhone ? ` · ${r.dispatch.driverPhone}` : ''}
                        </p>
                      )}
                      {r.dispatch.outTime && (
                        <p className="text-surface-600">
                          Trip Start: <strong>{r.dispatch.outTime}</strong>
                          {r.dispatch.inTime ? <> · Trip End: <strong>{r.dispatch.inTime}</strong></> : null}
                        </p>
                      )}
                      {r.dispatch.totalDistanceKm !== null && r.dispatch.totalDistanceKm !== undefined && (
                        <p className="font-bold text-emerald-700">
                          Total Distance: {r.dispatch.totalDistanceKm} km
                          {r.dispatch.dieselLiters !== null && r.dispatch.dieselLiters !== undefined && (
                            <> · Diesel: {r.dispatch.dieselLiters} L{r.dispatch.mileageKmPerLiter ? ` (${r.dispatch.mileageKmPerLiter} km/L)` : ''}</>
                          )}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
