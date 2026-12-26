import React, { useState, useEffect } from 'react';
import { ShieldCheck, QrCode, Printer, CheckCircle2, Camera, Search, X } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';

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

export function GatePassSecurityPage() {
  const { showToast } = useToast();
  const [meta, setMeta] = useState({ departments: [], hods: [], recentComingFrom: [] });
  const [passes, setPasses] = useState([]);
  const [filterStatus, setFilterStatus] = useState('IN');
  const [search, setSearch] = useState('');
  const [checkoutToken, setCheckoutToken] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    visitorName: '',
    visitorPhone: '',
    comingFrom: '',
    visitReason: '',
    assignType: 'DEPARTMENT',
    targetDepartment: 'Administration',
    targetHodId: '',
    targetHodName: '',
    helmetIssued: false,
    helmetNumber: '',
    visitorPhotoUrl: ''
  });

  const loadPasses = async () => {
    try {
      const params = new URLSearchParams({ status: filterStatus, search });
      const data = await api.get(`/api/gatepass?${params.toString()}`);
      setPasses(data.passes || []);
    } catch {}
  };

  useEffect(() => {
    api.get('/api/gatepass/meta').then(setMeta).catch(() => {});
  }, []);

  useEffect(() => {
    loadPasses();
  }, [filterStatus, search]);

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

  const handleIssue = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/api/gatepass', form);
      showToast(`Gate Pass ${res.pass.passToken} issued!`, 'success');
      setReceipt(res.pass);
      setForm((p) => ({
        ...p,
        visitorName: '',
        visitorPhone: '',
        comingFrom: '',
        visitReason: '',
        helmetIssued: false,
        helmetNumber: '',
        visitorPhotoUrl: ''
      }));
      loadPasses();
    } catch (err) {
      showToast(err.message || 'Failed to issue pass', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckout = async (idOrToken, helmetIssued) => {
    const helmetReturned = helmetIssued
      ? window.confirm('Confirm: Safety Helmet returned by visitor?')
      : false;
    try {
      await api.patch(`/api/gatepass/${encodeURIComponent(idOrToken)}/checkout`, { helmetReturned });
      showToast('Visitor checked out!', 'success');
      setCheckoutToken('');
      loadPasses();
    } catch (err) {
      showToast(err.message || 'Checkout failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-[clamp(1.25rem,2.5vw,2rem)] border border-surface-200/80 shadow-card flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-[clamp(1.2rem,2vw,1.5rem)] font-extrabold text-surface-900">Security Gatepass Desk</h1>
            <p className="text-xs sm:text-sm text-surface-500">Issue visitor QR gate passes with photo &amp; handle gate checkout.</p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (checkoutToken.trim()) handleCheckout(checkoutToken.trim(), true);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={checkoutToken}
            onChange={(e) => setCheckoutToken(e.target.value)}
            placeholder="Scan / Enter Pass Token..."
            className="px-3 py-2 rounded-xl border border-surface-200 text-xs w-48"
          />
          <Button type="submit" size="sm" icon={QrCode}>Quick Checkout</Button>
        </form>
      </div>

      <div className="auto-grid-portals gap-6">
        {/* Issue Gate Pass Form */}
        <form onSubmit={handleIssue} className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3.5">
          <h3 className="text-sm font-bold text-surface-900">Issue New Visitor Pass</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input type="text" required placeholder="Visitor Name *" value={form.visitorName} onChange={(e) => setForm((p) => ({ ...p, visitorName: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <input
              type="tel"
              required
              maxLength={10}
              inputMode="numeric"
              placeholder="10-Digit Mobile *"
              value={form.visitorPhone}
              onChange={(e) => setForm((p) => ({ ...p, visitorPhone: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
              className="px-3 py-2 rounded-xl border border-surface-200 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <input type="text" list="comingFromList" placeholder="Coming From (City / Company)" value={form.comingFrom} onChange={(e) => setForm((p) => ({ ...p, comingFrom: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs" />
              <datalist id="comingFromList">
                {meta.recentComingFrom.map((c) => <option key={c} value={c} />)}
              </datalist>
            </div>
            <input type="text" placeholder="Visit Reason / Purpose" value={form.visitReason} onChange={(e) => setForm((p) => ({ ...p, visitReason: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select value={form.targetDepartment} onChange={(e) => setForm((p) => ({ ...p, targetDepartment: e.target.value }))} className="px-3 py-2 rounded-xl border border-surface-200 text-xs">
              {meta.departments.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}
            </select>
            <select
              value={form.targetHodId}
              onChange={(e) => {
                const hod = meta.hods.find((h) => h.id === e.target.value);
                setForm((p) => ({
                  ...p,
                  assignType: hod ? 'HOD' : 'DEPARTMENT',
                  targetHodId: e.target.value,
                  targetHodName: hod ? hod.fullName : ''
                }));
              }}
              className="px-3 py-2 rounded-xl border border-surface-200 text-xs"
            >
              <option value="">To Meet (Optional Staff/HOD)</option>
              {meta.hods.map((h) => <option key={h.id} value={h.id}>{h.fullName} ({h.departmentName})</option>)}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-surface-700">
              <input type="checkbox" checked={form.helmetIssued} onChange={(e) => setForm((p) => ({ ...p, helmetIssued: e.target.checked }))} />
              <span>Safety Helmet Issued</span>
            </label>
            {form.helmetIssued && (
              <input type="text" placeholder="Helmet No." value={form.helmetNumber} onChange={(e) => setForm((p) => ({ ...p, helmetNumber: e.target.value }))} className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs w-32" />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-surface-50 border border-surface-200 text-xs font-semibold cursor-pointer hover:bg-surface-100">
              <Camera className="w-4 h-4 text-sky-600" />
              <span>{form.visitorPhotoUrl ? 'Change Visitor Photo' : 'Capture / Upload Photo'}</span>
              <input type="file" accept="image/*" capture="user" onChange={handlePhotoChange} className="hidden" />
            </label>
            {form.visitorPhotoUrl && <img src={form.visitorPhotoUrl} alt="Visitor" className="w-10 h-10 rounded-xl object-cover border border-surface-200" />}
          </div>

          <Button type="submit" loading={submitting} icon={QrCode} size="sm">Issue Gate Pass</Button>
        </form>

        {/* Active Passes List */}
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {['IN', 'OUT', 'all'].map((st) => (
                <button key={st} type="button" onClick={() => setFilterStatus(st)} className={`px-3 py-1 rounded-xl text-xs font-semibold ${filterStatus === st ? 'bg-sky-600 text-white' : 'bg-surface-100 text-surface-600'}`}>
                  {st === 'IN' ? 'Inside' : st === 'OUT' ? 'Checked Out' : 'All'}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-surface-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search visitor..." className="pl-8 pr-3 py-1.5 rounded-xl border border-surface-200 text-xs w-44" />
            </div>
          </div>

          <div className="space-y-2.5 max-h-[32rem] overflow-y-auto">
            {passes.length === 0 ? (
              <p className="text-xs text-surface-400 py-4">No gate passes found.</p>
            ) : (
              passes.map((p) => (
                <div key={p._id} className="p-3.5 rounded-2xl bg-surface-50 border border-surface-200 text-xs flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {p.visitorPhotoUrl && <img src={p.visitorPhotoUrl} alt="" className="w-10 h-10 rounded-xl object-cover shrink-0 border border-surface-200" />}
                    <div className="min-w-0">
                      <p className="font-bold text-surface-900">{p.visitorName} ({p.visitorPhone})</p>
                      <p className="text-surface-500">
                        <span className="font-mono font-bold text-sky-700">{p.passToken}</span> · {p.targetDepartment}
                        {p.targetHodName ? ` (${p.targetHodName})` : ''} · Dept: <strong>{p.departmentVisitStatus}</strong>
                      </p>
                      <p className="text-[11px] text-surface-400">In: {new Date(p.inTime).toLocaleString('en-IN')}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => setReceipt(p)} className="px-2.5 py-1.5 rounded-lg bg-white border border-surface-200 font-semibold">
                      <Printer className="w-3.5 h-3.5 inline mr-1" /> Pass
                    </button>
                    {p.status === 'IN' && (
                      <button type="button" onClick={() => handleCheckout(p._id, p.helmetIssued)} className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" /> Checkout
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Printable QR Pass Receipt Modal */}
      {receipt && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-3 text-center relative my-auto">
            <button type="button" onClick={() => setReceipt(null)} className="absolute right-4 top-4 p-1 rounded-lg hover:bg-surface-100"><X className="w-4 h-4" /></button>
            <h3 className="text-sm font-extrabold text-surface-900">RBPSSK VISITOR GATE PASS</h3>
            <p className="font-mono text-xs font-bold text-sky-700">{receipt.passToken}</p>
            {receipt.visitorPhotoUrl && <img src={receipt.visitorPhotoUrl} alt="Visitor" className="w-20 h-20 rounded-2xl object-cover mx-auto border border-surface-200" />}
            <img src={receipt.qrDataUrl} alt="Pass QR" className="w-44 h-44 mx-auto border border-surface-200 rounded-xl" />
            <div className="text-xs space-y-0.5 text-surface-700">
              <p className="font-bold text-surface-900">{receipt.visitorName} · {receipt.visitorPhone}</p>
              <p>Dept: {receipt.targetDepartment} {receipt.targetHodName ? `(${receipt.targetHodName})` : ''}</p>
              {receipt.helmetIssued && <p className="text-amber-700 font-semibold">Helmet: {receipt.helmetNumber || 'Issued'}</p>}
            </div>
            <Button type="button" size="sm" icon={Printer} onClick={() => window.print()}>Print Pass</Button>
          </div>
        </div>
      )}
    </div>
  );
}
