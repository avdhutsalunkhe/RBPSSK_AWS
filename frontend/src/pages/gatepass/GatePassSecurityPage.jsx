import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck, QrCode, Printer, CheckCircle2, Camera, Search, X, RefreshCw, Video, User, Car, Gauge
} from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

async function compressVisitorPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
    });
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 480 / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.72);
  } finally {
    URL.revokeObjectURL(url);
  }
}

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

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function printThermalPass(p) {
  if (!p) return;
  const oldFrame = document.getElementById('rbpssk-thermal-print-frame');
  if (oldFrame) oldFrame.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'rbpssk-thermal-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const passId = p.passNumber ? `GP-${p.passNumber}` : p.passToken;
  const isHod = p.assignType === 'HOD' && Boolean(p.targetHodName);
  const toLine = isHod
    ? `To (HOD): ${escapeHtml(p.targetHodName)}`
    : `To (DEPARTMENT): ${escapeHtml(p.targetDepartment || 'GENERAL')}`;
  const extraCount = Number(p.extraPersons ?? p.additionalPersons ?? 0);
  const showVehicle = Boolean(p.hasVehicle && p.vehicleNumber);
  const helmetText = p.helmetIssued
    ? `HELMET: YES (${Number(p.helmetCount) || 1})`
    : 'HELMET: NO';

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Visitor Gate Pass ${escapeHtml(passId)}</title>
  <style>
    @page { size: 80mm auto; margin: 0; }
    * {
      box-sizing: border-box;
      font-family: Arial, Helvetica, sans-serif;
      color: #000000 !important;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    .slip {
      width: 72mm;
      max-width: 72mm;
      box-sizing: border-box;
      padding: 1.5mm 2mm;
      margin: 0 auto;
      background: #ffffff;
    }
    @media print {
      html, body {
        margin: 0;
        padding: 0;
        width: 80mm;
        height: auto;
      }
      .slip {
        margin: 0;
      }
    }
    .center { text-align: center; }
    .title { font-size: 13pt; font-weight: 900; letter-spacing: 0.2px; margin: 0; line-height: 1.15; }
    .sub { font-size: 8.5pt; font-weight: 800; margin: 1mm 0 0; }
    hr { border: 0; border-top: 1.5px solid #000000; margin: 1.5mm 0; }
    .row { display: flex; gap: 2mm; align-items: flex-start; }
    .photo { width: 17mm; height: 21mm; object-fit: cover; border: 1px solid #000000; flex-shrink: 0; }
    .meta { font-size: 8.5pt; font-weight: 700; line-height: 1.3; min-width: 0; word-break: break-word; }
    .meta b { font-weight: 900; }
    .details { font-size: 8.5pt; font-weight: 800; line-height: 1.35; }
    .helmet {
      border: 1.5px solid #000000;
      text-align: center;
      font-size: 9.5pt;
      font-weight: 900;
      padding: 1mm 1.5mm;
      margin: 1.8mm 0;
      ${p.helmetIssued ? 'background: #ffeb00;' : 'background: #ffffff;'}
    }
    .qr { display: block; width: 23mm; height: 23mm; margin: 1.5mm auto 1mm; }
    .token { font-size: 7.5pt; font-weight: 800; text-align: center; word-break: break-all; margin: 0 0 2.5mm; }
    .sign {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 2mm;
      font-size: 8pt;
      font-weight: 800;
      white-space: nowrap;
      margin-top: 2.5mm;
    }
  </style>
</head>
<body>
  <div class="slip">
    <div class="center">
      <p class="title">VISITOR GATE PASS</p>
      <p class="sub">RBPSSK &bull; Pass ID: ${escapeHtml(passId)}</p>
    </div>
    <hr />
    <div class="row">
      ${p.visitorPhotoUrl ? `<img class="photo" src="${p.visitorPhotoUrl}" alt="" />` : ''}
      <div class="meta">
        <div><b>Name:</b> ${escapeHtml(p.visitorName)}${extraCount > 0 ? ` (+${extraCount})` : ''}</div>
        <div><b>Phone:</b> ${escapeHtml(p.visitorPhone)}</div>
        <div><b>In:</b> ${escapeHtml(fmtDateTime(p.inTime))}</div>
      </div>
    </div>
    <hr />
    <div class="details">
      <div>${toLine}</div>
      ${showVehicle ? `<div>Vehicle: ${escapeHtml(p.vehicleNumber)}</div>` : ''}
      ${p.comingFrom ? `<div>From: ${escapeHtml(p.comingFrom)}</div>` : ''}
      ${isHod && p.targetDepartment ? `<div>Dept: ${escapeHtml(p.targetDepartment)}</div>` : ''}
    </div>
    <div class="helmet">${helmetText}</div>
    ${p.qrDataUrl ? `<img class="qr" src="${p.qrDataUrl}" alt="QR" />` : ''}
    <div class="token">Token: ${escapeHtml(p.passToken)}</div>
    <div class="sign">
      <span>Security: _______</span>
      <span>HOD/Dept: _______</span>
    </div>
  </div>
</body>
</html>`;

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      setTimeout(() => iframe.remove(), 1500);
    }
  };

  const imgs = Array.from(doc.images || []);
  if (imgs.length === 0 || imgs.every((img) => img.complete)) {
    setTimeout(triggerPrint, 80);
  } else {
    let loaded = 0;
    const done = () => {
      loaded += 1;
      if (loaded >= imgs.length) setTimeout(triggerPrint, 80);
    };
    imgs.forEach((img) => {
      img.onload = done;
      img.onerror = done;
    });
  }
}

export function GatePassSecurityPage() {
  const { showToast } = useToast();
  const [deskMode, setDeskMode] = useState('visitors'); // 'visitors' | 'vehicle_meter'
  const [meta, setMeta] = useState({ departments: [], hods: [], recentComingFrom: [] });
  const [passes, setPasses] = useState([]);
  const [vehicleTrips, setVehicleTrips] = useState([]);
  const [meterTripModal, setMeterTripModal] = useState(null); // { mode: 'start' | 'end', trip }
  const [meterReading, setMeterReading] = useState('');
  const [meterTime, setMeterTime] = useState('');
  const [meterPhoto, setMeterPhoto] = useState(null);
  const [meterSubmitting, setMeterSubmitting] = useState(false);
  const [allActiveCount, setAllActiveCount] = useState({ helmets: 0 });
  const [filterStatus, setFilterStatus] = useState('IN');
  const [search, setSearch] = useState('');
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [checkoutToken, setCheckoutToken] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(false);

  // Live camera modal
  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  const [form, setForm] = useState({
    visitorName: '',
    visitorPhone: '',
    comingFrom: '',
    visitReason: '',
    assignType: '', // '' | 'HOD' | 'DEPARTMENT'
    targetDepartment: '',
    targetHodId: '',
    targetHodName: '',
    extraPersons: 0,
    hasVehicle: false,
    vehicleNumber: '',
    helmetIssued: null, // null | true | false
    helmetNumber: '',
    visitorPhotoUrl: ''
  });

  const loadPasses = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: filterStatus, search });
      const data = await api.get(`/api/gatepass?${params.toString()}`);
      setPasses(data.passes || []);

      const activeData = await api.get('/api/gatepass?status=IN');
      const outstanding = (activeData.passes || []).filter((p) => p.helmetIssued && !p.helmetReturned).length;
      setAllActiveCount({ helmets: outstanding });
    } catch {
    } finally {
      setLoading(false);
    }
  };

  const loadVehicleTrips = async () => {
    try {
      const data = await api.get('/api/vehicles/requests/security-queue');
      setVehicleTrips(data.requests || []);
    } catch {}
  };

  useEffect(() => {
    api.get('/api/gatepass/meta').then(setMeta).catch(() => {});
    loadVehicleTrips();
  }, []);

  const openMeterModal = (mode, trip) => {
    const nowLocal = new Date();
    const hh = String(nowLocal.getHours()).padStart(2, '0');
    const mm = String(nowLocal.getMinutes()).padStart(2, '0');
    setMeterTripModal({ mode, trip });
    setMeterReading('');
    setMeterTime(`${hh}:${mm}`);
    setMeterPhoto(null);
  };

  const handleMeterSubmit = async (e) => {
    e.preventDefault();
    if (!meterTripModal) return;
    const { mode, trip } = meterTripModal;
    const num = Number(meterReading);
    if (meterReading === '' || Number.isNaN(num) || num < 0) {
      showToast('Enter a valid meter reading (km)', 'error');
      return;
    }
    if (mode === 'end' && num < Number(trip.dispatch?.startMeterReading || 0)) {
      showToast(`End meter (${num}) cannot be less than Start meter (${trip.dispatch?.startMeterReading})`, 'error');
      return;
    }
    setMeterSubmitting(true);
    try {
      const fd = new FormData();
      if (mode === 'start') {
        fd.append('startMeterReading', String(num));
        if (meterTime) fd.append('outTime', meterTime);
        if (meterPhoto) fd.append('startMeterPhoto', meterPhoto);
        await api.patch(`/api/vehicles/requests/${trip._id}/start-trip`, fd);
        showToast(`Journey started for ${trip.requestCode} (Start: ${num} km)`, 'success');
      } else {
        fd.append('endMeterReading', String(num));
        if (meterTime) fd.append('inTime', meterTime);
        if (meterPhoto) fd.append('endMeterPhoto', meterPhoto);
        const res = await api.patch(`/api/vehicles/requests/${trip._id}/end-trip`, fd);
        showToast(`Journey ended for ${trip.requestCode} — Distance: ${res.totalDistanceKm} km`, 'success');
      }
      setMeterTripModal(null);
      loadVehicleTrips();
    } catch (err) {
      showToast(err.message || 'Failed to save meter reading', 'error');
    } finally {
      setMeterSubmitting(false);
    }
  };

  useEffect(() => {
    loadPasses();
  }, [filterStatus, search]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const openCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 100);
    } catch {
      showToast('Camera permission denied or unavailable on this device', 'error');
    }
  };

  const closeCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 480 / Math.max(video.videoWidth || 480, video.videoHeight || 480));
    canvas.width = Math.max(1, Math.round((video.videoWidth || 480) * scale));
    canvas.height = Math.max(1, Math.round((video.videoHeight || 360) * scale));
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    setForm((p) => ({ ...p, visitorPhotoUrl: canvas.toDataURL('image/jpeg', 0.72) }));
    closeCamera();
  };

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressVisitorPhoto(file);
      setForm((p) => ({ ...p, visitorPhotoUrl: compressed }));
    } catch {
      showToast('Failed to process photo', 'error');
    }
  };

  const cleanPhone = String(form.visitorPhone || '').replace(/\D/g, '').slice(0, 10);
  const phoneValid = /^[6-9]\d{9}$/.test(cleanPhone);
  const assignValid =
    (form.assignType === 'DEPARTMENT' && Boolean(form.targetDepartment)) ||
    (form.assignType === 'HOD' && Boolean(form.targetHodId));
  const helmetValid = form.helmetIssued === true || form.helmetIssued === false;
  const canSubmit = Boolean(form.visitorName.trim()) && phoneValid && Boolean(form.visitorPhotoUrl) && assignValid && helmetValid;

  const handleIssue = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const res = await api.post('/api/gatepass', {
        ...form,
        visitorPhone: cleanPhone
      });
      showToast(`Gate Pass #${res.pass.passNumber || res.pass.passToken} issued!`, 'success');
      setReceipt(res.pass);
      setForm({
        visitorName: '',
        visitorPhone: '',
        comingFrom: '',
        visitReason: '',
        assignType: '',
        targetDepartment: '',
        targetHodId: '',
        targetHodName: '',
        extraPersons: 0,
        hasVehicle: false,
        vehicleNumber: '',
        helmetIssued: null,
        helmetNumber: '',
        visitorPhotoUrl: ''
      });
      loadPasses();
    } catch (err) {
      showToast(err.message || 'Failed to issue pass', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckout = async (idOrToken) => {
    if (!idOrToken) return;
    try {
      await api.patch(`/api/gatepass/${idOrToken}/checkout`, { helmetReturned: true });
      showToast('Visitor checked out!', 'success');
      setCheckoutToken('');
      setScanModalOpen(false);
      loadPasses();
    } catch (err) {
      showToast(err.message || 'Checkout failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-orange-700">
            <ShieldCheck className="w-3.5 h-3.5" /> GATE SECURITY
          </p>
          <h1 className="text-[clamp(1.35rem,2.4vw,1.75rem)] font-extrabold text-surface-900 mt-0.5">
            Visitor Gate Passes
          </h1>
          <p className="text-xs sm:text-sm text-surface-500">
            Issue visitor receipts, record helmet returns, and close visits at the gate.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex bg-white border border-surface-200 p-1 rounded-xl shadow-sm">
            <button
              type="button"
              onClick={() => setDeskMode('visitors')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                deskMode === 'visitors' ? 'bg-orange-600 text-white' : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              Visitor Gate Passes
            </button>
            <button
              type="button"
              onClick={() => { setDeskMode('vehicle_meter'); loadVehicleTrips(); }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                deskMode === 'vehicle_meter' ? 'bg-orange-600 text-white' : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" /> Vehicle Meter ({vehicleTrips.filter((t) => t.status === 'APPROVED' || t.status === 'IN_PROGRESS').length})
            </button>
          </div>
          <span className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800">
            {allActiveCount.helmets} helmets outstanding
          </span>
          <button
            type="button"
            onClick={() => setScanModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-surface-200 text-xs font-bold text-surface-800 hover:bg-surface-50 shadow-sm"
          >
            <QrCode className="w-4 h-4 text-orange-600" /> Scan return QR
          </button>
        </div>
      </div>

      {deskMode === 'vehicle_meter' ? (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-surface-900 flex items-center gap-2">
                <Car className="w-4 h-4 text-orange-600" /> Security Gate Vehicle Meter Reading
              </h2>
              <p className="text-xs text-surface-500">
                Record Start Meter Reading before journey starts and End Meter Reading when the vehicle returns.
              </p>
            </div>
            <button
              type="button"
              onClick={loadVehicleTrips}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-surface-200 text-xs font-semibold text-surface-700 hover:bg-surface-50"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>

          {vehicleTrips.length === 0 ? (
            <div className="border border-dashed border-surface-200 rounded-2xl py-12 text-center text-xs text-surface-400">
              No approved or active vehicle journeys awaiting meter reading.
            </div>
          ) : (
            <div className="space-y-3">
              {vehicleTrips.map((t) => (
                <div key={t._id} className="p-4 rounded-2xl bg-surface-50/70 border border-surface-200 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-orange-700">{t.requestCode}</span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        t.status === 'APPROVED'
                          ? 'bg-amber-100 text-amber-800'
                          : t.status === 'IN_PROGRESS'
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-emerald-100 text-emerald-700'
                      }`}>
                        {t.status === 'APPROVED' ? 'READY FOR START METER' : t.status === 'IN_PROGRESS' ? 'ON JOURNEY (AWAITING END METER)' : 'COMPLETED'}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-surface-900">
                      {t.requester?.name} · {(t.locations || []).join(' → ')} ({t.requiredDate})
                    </p>
                    <p className="text-[11px] text-surface-600">
                      Vehicle: <strong>{t.dispatch?.vehicleNo || 'Not assigned'}</strong> ({t.dispatch?.vehicleModel || '-'}) · Driver: <strong>{t.dispatch?.driverName || '-'}</strong> {t.dispatch?.driverPhone ? `(${t.dispatch.driverPhone})` : ''}
                    </p>
                    {(t.dispatch?.startMeterReading !== null && t.dispatch?.startMeterReading !== undefined) && (
                      <p className="text-[11px] text-surface-700 font-medium">
                        Start Meter: <strong>{t.dispatch.startMeterReading} km</strong> (Out: {t.dispatch.outTime || '-'})
                        {t.dispatch?.endMeterReading !== null && t.dispatch?.endMeterReading !== undefined && (
                          <> → End Meter: <strong>{t.dispatch.endMeterReading} km</strong> (In: {t.dispatch.inTime || '-'}) · <span className="text-emerald-700 font-extrabold">Total: {t.dispatch.totalDistanceKm} km</span></>
                        )}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {t.status === 'APPROVED' && (
                      <button
                        type="button"
                        onClick={() => openMeterModal('start', t)}
                        className="px-3.5 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 shadow-sm"
                      >
                        Log Start Meter
                      </button>
                    )}
                    {t.status === 'IN_PROGRESS' && (
                      <button
                        type="button"
                        onClick={() => openMeterModal('end', t)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 shadow-sm"
                      >
                        Log End Meter
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
      /* Main 2-column layout */
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Visitor entry */}
        <form onSubmit={handleIssue} className="lg:col-span-6 bg-white rounded-3xl p-6 border border-surface-200/80 shadow-sm space-y-4">
          <div>
            <h2 className="text-sm font-extrabold text-surface-900">Visitor entry</h2>
            <p className="text-[11px] text-surface-500">Fields marked * are required to issue a pass.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">Visitor name *</label>
              <input
                type="text"
                required
                value={form.visitorName}
                onChange={(e) => setForm({ ...form, visitorName: e.target.value })}
                placeholder="Full name"
                className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 text-xs focus:outline-none focus:border-orange-400"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">Phone number *</label>
              <input
                type="tel"
                required
                value={form.visitorPhone}
                onChange={(e) => setForm({ ...form, visitorPhone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                placeholder="Enter phone number"
                className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 text-xs font-mono focus:outline-none focus:border-orange-400"
              />
            </div>
          </div>

          {/* Visitor photo */}
          <div className="p-3.5 rounded-2xl bg-surface-50/80 border border-surface-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-surface-800">Visitor photo *</p>
                <p className="text-[11px] text-surface-500">Live capture is compressed and stored with the pass.</p>
              </div>
              {form.visitorPhotoUrl && (
                <img src={form.visitorPhotoUrl} alt="Visitor" className="w-12 h-12 rounded-xl object-cover border border-orange-300" />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 shadow-sm"
              >
                <Camera className="w-3.5 h-3.5" /> Take / choose photo
              </button>
              <button
                type="button"
                onClick={openCamera}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-surface-200 text-surface-700 text-xs font-bold hover:bg-surface-100"
              >
                <Video className="w-3.5 h-3.5" /> Live camera
              </button>
            </div>
          </div>

          {/* Assign to */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-surface-700">Assign to *</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setForm({ ...form, assignType: 'HOD' })}
                className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${
                  form.assignType === 'HOD'
                    ? 'bg-orange-50 border-orange-500 text-orange-700'
                    : 'bg-white border-surface-200 text-surface-700 hover:bg-surface-50'
                }`}
              >
                HOD
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, assignType: 'DEPARTMENT' })}
                className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${
                  form.assignType === 'DEPARTMENT'
                    ? 'bg-orange-50 border-orange-500 text-orange-700'
                    : 'bg-white border-surface-200 text-surface-700 hover:bg-surface-50'
                }`}
              >
                Department
              </button>
            </div>

            {form.assignType === 'DEPARTMENT' && (
              <select
                value={form.targetDepartment}
                onChange={(e) => setForm({ ...form, targetDepartment: e.target.value, targetHodId: '', targetHodName: '' })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 text-xs bg-white"
              >
                <option value="">Select Department</option>
                {(meta.departments || []).map((d) => (
                  <option key={d.name} value={d.name}>{d.name}</option>
                ))}
              </select>
            )}

            {form.assignType === 'HOD' && (
              <select
                value={form.targetHodId}
                onChange={(e) => {
                  const hod = (meta.hods || []).find((h) => String(h.id) === e.target.value);
                  setForm({
                    ...form,
                    targetHodId: e.target.value,
                    targetHodName: hod?.fullName || '',
                    targetDepartment: hod?.departmentName || form.targetDepartment || 'GENERAL'
                  });
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 text-xs bg-white"
              >
                <option value="">Select HOD / Staff</option>
                {(meta.hods || []).map((h) => (
                  <option key={h.id} value={h.id}>{h.fullName} ({h.departmentName})</option>
                ))}
              </select>
            )}
          </div>

          {/* Where & Why */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">Where coming from (optional)</label>
              <input
                type="text"
                value={form.comingFrom}
                onChange={(e) => setForm({ ...form, comingFrom: e.target.value })}
                placeholder="Company, village, or organization"
                className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">Subject / reason for visit (optional)</label>
              <input
                type="text"
                value={form.visitReason}
                onChange={(e) => setForm({ ...form, visitReason: e.target.value })}
                placeholder="e.g. Meeting, Material delivery, Audit"
                className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 text-xs"
              />
            </div>
          </div>

          {/* Extra persons & Vehicle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">
                Extra persons (+N) <span className="text-surface-400 font-normal">(Total: {1 + (Number(form.extraPersons) || 0)})</span>
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, extraPersons: Math.max(0, (Number(p.extraPersons) || 0) - 1) }))}
                  className="w-10 h-10 rounded-xl border border-surface-200 bg-white text-sm font-bold hover:bg-surface-50"
                >
                  -
                </button>
                <input
                  type="number"
                  min={0}
                  value={form.extraPersons}
                  onChange={(e) => setForm({ ...form, extraPersons: Math.max(0, Number(e.target.value) || 0) })}
                  className="flex-1 text-center py-2.5 rounded-xl border border-surface-200 text-xs font-bold"
                />
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, extraPersons: (Number(p.extraPersons) || 0) + 1 }))}
                  className="w-10 h-10 rounded-xl border border-surface-200 bg-white text-sm font-bold hover:bg-surface-50"
                >
                  +
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">Vehicle?</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, hasVehicle: false, vehicleNumber: '' })}
                  className={`py-2.5 rounded-xl text-xs font-bold border ${
                    !form.hasVehicle ? 'bg-surface-100 border-surface-400 text-surface-900' : 'bg-white border-surface-200 text-surface-600'
                  }`}
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, hasVehicle: true })}
                  className={`py-2.5 rounded-xl text-xs font-bold border ${
                    form.hasVehicle ? 'bg-orange-50 border-orange-500 text-orange-700' : 'bg-white border-surface-200 text-surface-600'
                  }`}
                >
                  Yes
                </button>
              </div>
              {form.hasVehicle && (
                <input
                  type="text"
                  value={form.vehicleNumber}
                  onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value.toUpperCase() })}
                  placeholder="Vehicle No. (e.g. MH10AB1234)"
                  className="w-full mt-2 px-3 py-2 rounded-xl border border-surface-200 text-xs uppercase"
                />
              )}
            </div>
          </div>

          {/* Safety helmet */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-surface-700">Safety helmet taken? *</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setForm({ ...form, helmetIssued: true })}
                className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${
                  form.helmetIssued === true
                    ? 'bg-orange-50 border-orange-500 text-orange-700'
                    : 'bg-white border-surface-200 text-surface-700 hover:bg-surface-50'
                }`}
              >
                Yes — issued
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, helmetIssued: false, helmetNumber: '' })}
                className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${
                  form.helmetIssued === false
                    ? 'bg-surface-100 border-surface-400 text-surface-900'
                    : 'bg-white border-surface-200 text-surface-700 hover:bg-surface-50'
                }`}
              >
                No helmet
              </button>
            </div>
            {form.helmetIssued === true && (
              <input
                type="text"
                value={form.helmetNumber}
                onChange={(e) => setForm({ ...form, helmetNumber: e.target.value })}
                placeholder="Helmet No. (optional)"
                className="w-full px-3.5 py-2 rounded-xl border border-surface-200 text-xs"
              />
            )}
          </div>

          <button
            type="submit"
            disabled={!canSubmit || submitting}
            className={`w-full py-3 rounded-2xl text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-all ${
              canSubmit && !submitting
                ? 'bg-orange-600 text-white hover:bg-orange-700 shadow-sm'
                : 'bg-surface-200 text-surface-400 cursor-not-allowed'
            }`}
          >
            <Printer className="w-4 h-4" />
            {submitting ? 'Generating Pass...' : 'Generate & Print Gate Pass'}
          </button>

          {!canSubmit && (
            <p className="text-[11px] text-amber-700 font-medium leading-relaxed">
              Required before generating: Visitor name · 10-digit phone ({cleanPhone.length}/10) · Visitor photo · Assign to (HOD or Department) · Safety helmet (Yes/No)
            </p>
          )}
        </form>

        {/* Right: Visitor register */}
        <div className="lg:col-span-6 bg-white rounded-3xl p-6 border border-surface-200/80 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-surface-900">Visitor register</h2>
              <p className="text-[11px] text-surface-500">
                {filterStatus === 'IN' ? 'Visitors currently inside' : 'Checked out visitors'}
              </p>
            </div>
            <button
              type="button"
              onClick={loadPasses}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-surface-200 text-xs font-semibold text-surface-700 hover:bg-surface-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>

          <div className="grid grid-cols-2 bg-surface-100/80 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setFilterStatus('IN')}
              className={`py-2 rounded-xl text-xs font-bold transition-all ${
                filterStatus === 'IN' ? 'bg-white text-orange-700 shadow-sm' : 'text-surface-600'
              }`}
            >
              Active visitors
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('OUT')}
              className={`py-2 rounded-xl text-xs font-bold transition-all ${
                filterStatus === 'OUT' ? 'bg-white text-orange-700 shadow-sm' : 'text-surface-600'
              }`}
            >
              Checked out
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-surface-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, pass ID, or token"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-surface-200 text-xs focus:outline-none focus:border-orange-400"
            />
          </div>

          <div className="space-y-2.5 max-h-[60vh] overflow-y-auto">
            {passes.length === 0 ? (
              <div className="border border-dashed border-surface-200 rounded-2xl py-14 text-center space-y-1">
                <User className="w-7 h-7 text-surface-300 mx-auto" />
                <p className="text-xs font-bold text-surface-700">No matching passes</p>
                <p className="text-[11px] text-surface-400">Try another search or switch register status.</p>
              </div>
            ) : (
              passes.map((p) => (
                <div key={p._id} className="p-3.5 rounded-2xl bg-surface-50/70 border border-surface-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {p.visitorPhotoUrl ? (
                      <img src={p.visitorPhotoUrl} alt="" className="w-11 h-11 rounded-xl object-cover border border-surface-200 shrink-0" />
                    ) : (
                      <div className="w-11 h-11 rounded-xl bg-surface-200 text-surface-400 flex items-center justify-center shrink-0">
                        <User className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-surface-900 truncate">
                        {p.visitorName} <span className="text-surface-500 font-normal">({p.visitorPhone})</span>
                        {Number(p.extraPersons) > 0 && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 text-[10px]">+{p.extraPersons}</span>
                        )}
                      </p>
                      <p className="text-[11px] text-surface-500 truncate">
                        {p.passNumber ? `#${p.passNumber}` : p.passToken} · {p.targetDepartment} · Dept: {p.departmentVisitStatus}
                      </p>
                      <p className="text-[10px] text-surface-400">In: {fmtDateTime(p.inTime)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setReceipt(p)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-surface-200 text-[11px] font-bold text-surface-700 hover:bg-surface-50"
                    >
                      Pass
                    </button>
                    {p.status === 'IN' && (
                      <button
                        type="button"
                        onClick={() => handleCheckout(p._id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Checkout
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      )}

      {/* Vehicle Start / End Meter Modal */}
      {meterTripModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleMeterSubmit} className="bg-white rounded-3xl p-6 max-w-md w-full max-h-[90dvh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-surface-900">
                {meterTripModal.mode === 'start' ? 'Start Journey — Log Start Meter' : 'End Journey — Log End Meter'}
              </h3>
              <button type="button" onClick={() => setMeterTripModal(null)} className="p-1 rounded-lg hover:bg-surface-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-surface-50 border border-surface-200 text-xs space-y-0.5">
              <p className="font-bold text-orange-700">{meterTripModal.trip.requestCode} · {meterTripModal.trip.dispatch?.vehicleNo}</p>
              <p className="text-surface-600">{meterTripModal.trip.requester?.name} → {(meterTripModal.trip.locations || []).join(' → ')}</p>
              {meterTripModal.mode === 'end' && (
                <p className="text-surface-700 font-semibold">Start Meter: {meterTripModal.trip.dispatch?.startMeterReading} km</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">
                {meterTripModal.mode === 'start' ? 'Start Meter Reading (km) *' : 'End Meter Reading (km) *'}
              </label>
              <input
                type="number"
                step="0.1"
                required
                autoFocus
                value={meterReading}
                onChange={(e) => setMeterReading(e.target.value)}
                placeholder="e.g. 45210"
                className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 text-xs font-mono"
              />
              {meterTripModal.mode === 'end' && meterReading !== '' && !Number.isNaN(Number(meterReading)) && (
                <p className="text-[11px] font-bold text-emerald-700 mt-1">
                  Calculated Distance: {Math.max(0, Number(meterReading) - Number(meterTripModal.trip.dispatch?.startMeterReading || 0)).toFixed(2)} km
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-surface-700 mb-1">
                  {meterTripModal.mode === 'start' ? 'Out Time' : 'In Time'}
                </label>
                <input
                  type="time"
                  value={meterTime}
                  onChange={(e) => setMeterTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-surface-700 mb-1">Odometer Photo</label>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => setMeterPhoto(e.target.files?.[0] || null)}
                  className="w-full text-[11px] py-1.5"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={meterSubmitting}
              className="w-full py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 disabled:opacity-60"
            >
              {meterSubmitting ? 'Saving...' : meterTripModal.mode === 'start' ? 'Save Start Meter & Start Journey' : 'Save End Meter & Complete Journey'}
            </button>
          </form>
        </div>
      )}

      {/* Scan Return QR Modal */}
      {scanModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-surface-900">Scan / Enter Return QR Token</h3>
              <button type="button" onClick={() => setScanModalOpen(false)} className="p-1 rounded-lg hover:bg-surface-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={checkoutToken}
              onChange={(e) => setCheckoutToken(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCheckout(checkoutToken)}
              placeholder="Scan QR or enter GP-2026-..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 text-xs"
            />
            <button
              type="button"
              onClick={() => handleCheckout(checkoutToken)}
              className="w-full py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
            >
              Confirm Checkout
            </button>
          </div>
        </div>
      )}

      {/* Live Camera Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-5 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-surface-900">Live Visitor Camera</h3>
              <button type="button" onClick={closeCamera} className="p-1 rounded-lg hover:bg-surface-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <video ref={videoRef} autoPlay playsInline className="w-full rounded-2xl bg-black aspect-video object-cover" />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={captureFromCamera}
                className="flex-1 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
              >
                Capture Photo
              </button>
              <button
                type="button"
                onClick={closeCamera}
                className="px-4 py-2.5 rounded-xl bg-surface-100 text-surface-700 text-xs font-bold"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable QR Pass Receipt Modal */}
      {receipt && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-5 max-w-xs w-full max-h-[90dvh] overflow-y-auto space-y-3 text-black">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-orange-700">THERMAL PASS PREVIEW</span>
              <button type="button" onClick={() => setReceipt(null)} className="p-1 rounded-lg hover:bg-surface-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="border border-surface-300 rounded-xl p-3 bg-white space-y-2 text-left text-black">
              <div className="text-center border-b border-black pb-1.5">
                <p className="text-sm font-black tracking-wide">VISITOR GATE PASS</p>
                <p className="text-[11px] font-bold">
                  RBPSSK • Pass ID: {receipt.passNumber ? `GP-${receipt.passNumber}` : receipt.passToken}
                </p>
              </div>
              <div className="flex gap-2.5 items-start border-b border-black pb-2">
                {receipt.visitorPhotoUrl && (
                  <img src={receipt.visitorPhotoUrl} alt="" className="w-14 h-[4.375rem] object-cover border border-black shrink-0" />
                )}
                <div className="text-[11px] font-bold leading-snug space-y-0.5">
                  <p><strong>Name:</strong> {receipt.visitorName}{Number(receipt.extraPersons) > 0 ? ` (+${receipt.extraPersons})` : ''}</p>
                  <p><strong>Phone:</strong> {receipt.visitorPhone}</p>
                  <p><strong>In:</strong> {fmtDateTime(receipt.inTime)}</p>
                </div>
              </div>
              <div className="text-[11px] font-extrabold leading-snug space-y-0.5">
                <p>
                  {receipt.assignType === 'HOD' && receipt.targetHodName
                    ? `To (HOD): ${receipt.targetHodName}`
                    : `To (DEPARTMENT): ${receipt.targetDepartment || 'GENERAL'}`}
                </p>
                {receipt.hasVehicle && receipt.vehicleNumber && <p>Vehicle: {receipt.vehicleNumber}</p>}
                {receipt.comingFrom && <p>From: {receipt.comingFrom}</p>}
                {receipt.assignType === 'HOD' && receipt.targetDepartment && <p>Dept: {receipt.targetDepartment}</p>}
              </div>
              <div className={`border-2 border-black text-center py-1 text-xs font-black ${receipt.helmetIssued ? 'bg-[#ffeb00]' : 'bg-white'}`}>
                {receipt.helmetIssued ? `HELMET: YES (${Number(receipt.helmetCount) || 1})` : 'HELMET: NO'}
              </div>
              {receipt.qrDataUrl && <img src={receipt.qrDataUrl} alt="QR" className="w-24 h-24 mx-auto" />}
              <p className="text-[10px] font-mono font-bold text-center break-all">Token: {receipt.passToken}</p>
              <div className="flex justify-between text-[10px] font-extrabold pt-1 whitespace-nowrap">
                <span>Security: _______</span>
                <span>HOD/Dept: _______</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => printThermalPass(receipt)}
              className="w-full py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-orange-700"
            >
              <Printer className="w-4 h-4" /> Print Gate Pass
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
