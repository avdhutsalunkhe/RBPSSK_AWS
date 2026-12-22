import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Ticket,
  FileText,
  Calendar,
  Car,
  Laptop,
  MessageSquare,
  CheckCircle2,
  XCircle,
  Trash2
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';

const ADMIN_TABS = [
  { id: 'access', label: 'Access Approvals', icon: ShieldCheck },
  { id: 'tickets', label: 'Manage Tickets', icon: Ticket },
  { id: 'vehicles', label: 'Vehicle Approvals', icon: Car },
  { id: 'circulars', label: 'Publish Circulars', icon: FileText },
  { id: 'holidays', label: 'Manage Holidays', icon: Calendar },
  { id: 'assets', label: 'IT Assets', icon: Laptop },
  { id: 'suggestions', label: 'View Suggestions', icon: MessageSquare },
];

export function AdminWorkplacePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isSuperAdmin = user?.role === 'superadmin';
  const [activeTab, setActiveTab] = useState('access');

  const [accessRequests, setAccessRequests] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [circulars, setCirculars] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [assets, setAssets] = useState([]);
  const [suggestions, setSuggestions] = useState([]);

  const [circularForm, setCircularForm] = useState({ title: '', summary: '' });
  const [holidayForm, setHolidayForm] = useState({ date: '', title: '', shiftNote: '' });
  const [assetForm, setAssetForm] = useState({ assetTag: '', type: 'Desktop PC', model: '', assignedTo: '', department: '' });

  const loadTab = async (tab) => {
    try {
      if (tab === 'access') setAccessRequests((await api.get('/api/workplace/access-requests')).requests || []);
      if (tab === 'tickets') setTickets((await api.get('/api/workplace/tickets')).tickets || []);
      if (tab === 'vehicles') setVehicles((await api.get('/api/workplace/vehicles')).requests || []);
      if (tab === 'circulars') setCirculars((await api.get('/api/workplace/circulars')).circulars || []);
      if (tab === 'holidays') setHolidays((await api.get('/api/workplace/holidays')).holidays || []);
      if (tab === 'assets') setAssets((await api.get('/api/workplace/assets')).assets || []);
      if (tab === 'suggestions') setSuggestions((await api.get('/api/workplace/suggestions')).suggestions || []);
    } catch {}
  };

  useEffect(() => {
    loadTab(activeTab);
  }, [activeTab]);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
        <div>
          <h3 className="text-base font-bold text-surface-900">Workplace Operations Administration</h3>
          <p className="text-xs text-surface-500">
            Approve employee requests, resolve IT tickets, publish circulars &amp; holidays, and manage IT assets.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 pt-2 border-t border-surface-100">
          {ADMIN_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                  activeTab === tab.id
                    ? 'bg-brand-600 text-white shadow-soft'
                    : 'bg-surface-50 text-surface-600 hover:bg-surface-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Access Approvals */}
      {activeTab === 'access' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
          <h4 className="text-sm font-bold text-surface-900">Portal Access Requests ({accessRequests.length})</h4>
          {accessRequests.length === 0 ? (
            <p className="text-xs text-surface-400">No access requests found.</p>
          ) : (
            accessRequests.map((r) => (
              <div key={r.id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-surface-900">{r.displayName} (@{r.username}) → {r.portalName}</p>
                  <p className="text-surface-500">Reason: {r.reason} · Status: <strong>{r.status}</strong></p>
                </div>
                {r.status === 'PENDING' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await api.post(`/api/workplace/access-requests/${r.id}/decide`, { decision: 'APPROVED' });
                        showToast('Access approved!', 'success');
                        loadTab('access');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.post(`/api/workplace/access-requests/${r.id}/decide`, { decision: 'REJECTED' });
                        showToast('Access rejected', 'info');
                        loadTab('access');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 text-white font-semibold"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Manage IT Tickets */}
      {activeTab === 'tickets' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
          <h4 className="text-sm font-bold text-surface-900">All Employee IT Tickets ({tickets.length})</h4>
          {tickets.length === 0 ? (
            <p className="text-xs text-surface-400">No tickets found.</p>
          ) : (
            tickets.map((t) => (
              <div key={t.id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-surface-900">{t.id}: {t.subject} ({t.priority})</p>
                  <p className="text-surface-500">{t.displayName} ({t.department}) · {t.description || t.category}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800 font-bold text-[0.65rem]">{t.status}</span>
                  {t.status !== 'RESOLVED' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.patch(`/api/workplace/tickets/${t.id}`, { status: 'RESOLVED' });
                        showToast(`Ticket ${t.id} resolved`, 'success');
                        loadTab('tickets');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold"
                    >
                      Mark Resolved
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Vehicle Approvals */}
      {activeTab === 'vehicles' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
          <h4 className="text-sm font-bold text-surface-900">Vehicle Dispatch Requests ({vehicles.length})</h4>
          {vehicles.length === 0 ? (
            <p className="text-xs text-surface-400">No vehicle requests.</p>
          ) : (
            vehicles.map((v) => (
              <div key={v.id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-surface-900">{v.destination} ({v.date})</p>
                  <p className="text-surface-500">{v.requesterName} ({v.department}) · {v.status}</p>
                </div>
                {v.status === 'PENDING' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await api.patch(`/api/workplace/vehicles/${v.id}`, { status: 'APPROVED' });
                        showToast('Vehicle approved!', 'success');
                        loadTab('vehicles');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.patch(`/api/workplace/vehicles/${v.id}`, { status: 'REJECTED' });
                        loadTab('vehicles');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Publish Circulars */}
      {activeTab === 'circulars' && (
        <div className="auto-grid-portals gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.post('/api/workplace/circulars', circularForm);
              setCircularForm({ title: '', summary: '' });
              showToast('Circular published!', 'success');
              loadTab('circulars');
            }}
            className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3"
          >
            <h4 className="text-sm font-bold text-surface-900">Publish New Circular</h4>
            <input type="text" required placeholder="Circular title" value={circularForm.title} onChange={(e) => setCircularForm((p) => ({ ...p, title: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <textarea rows={3} placeholder="Summary" value={circularForm.summary} onChange={(e) => setCircularForm((p) => ({ ...p, summary: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <Button type="submit" size="sm">Publish Circular</Button>
          </form>

          <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-2">
            <h4 className="text-sm font-bold text-surface-900">Published Circulars ({circulars.length})</h4>
            {circulars.map((c) => (
              <div key={c.id} className="p-3 rounded-xl bg-surface-50 border border-surface-200 text-xs">
                <p className="font-bold text-surface-900">{c.title}</p>
                <p className="text-surface-500">{c.summary} · Acknowledged by {c.acknowledgedBy?.length || 0} user(s)</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Manage Holidays */}
      {activeTab === 'holidays' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
          <h4 className="text-sm font-bold text-surface-900">Manage Holiday &amp; Shift Calendar</h4>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.post('/api/workplace/holidays', holidayForm);
              setHolidayForm({ date: '', title: '', shiftNote: '' });
              showToast('Holiday added!', 'success');
              loadTab('holidays');
            }}
            className="flex flex-wrap gap-2"
          >
            <input type="date" required value={holidayForm.date} onChange={(e) => setHolidayForm((p) => ({ ...p, date: e.target.value }))} className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs" />
            <input type="text" required placeholder="Holiday title" value={holidayForm.title} onChange={(e) => setHolidayForm((p) => ({ ...p, title: e.target.value }))} className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs flex-1 min-w-[12rem]" />
            <input type="text" placeholder="Shift note" value={holidayForm.shiftNote} onChange={(e) => setHolidayForm((p) => ({ ...p, shiftNote: e.target.value }))} className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs" />
            <Button type="submit" size="sm">Add Holiday</Button>
          </form>
          <div className="auto-grid-cards gap-3">
            {holidays.map((h) => (
              <div key={h.id} className="p-3 rounded-xl bg-surface-50 border border-surface-200 text-xs">
                <p className="font-mono font-bold text-brand-600">{h.date}</p>
                <p className="font-bold text-surface-900">{h.title}</p>
                <p className="text-surface-500">{h.shiftNote || h.type}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Manage IT Assets */}
      {activeTab === 'assets' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
          <h4 className="text-sm font-bold text-surface-900">IT Asset Inventory ({assets.length})</h4>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.post('/api/workplace/assets', assetForm);
              setAssetForm({ assetTag: '', type: 'Desktop PC', model: '', assignedTo: '', department: '' });
              showToast('Asset added!', 'success');
              loadTab('assets');
            }}
            className="flex flex-wrap gap-2"
          >
            <input type="text" required placeholder="Asset Tag (e.g. RBP-PC-01)" value={assetForm.assetTag} onChange={(e) => setAssetForm((p) => ({ ...p, assetTag: e.target.value }))} className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs" />
            <input type="text" placeholder="Model" value={assetForm.model} onChange={(e) => setAssetForm((p) => ({ ...p, model: e.target.value }))} className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs" />
            <input type="text" placeholder="Assigned To" value={assetForm.assignedTo} onChange={(e) => setAssetForm((p) => ({ ...p, assignedTo: e.target.value }))} className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs" />
            <Button type="submit" size="sm">Add Asset</Button>
          </form>
          <div className="auto-grid-cards gap-3">
            {assets.map((a) => (
              <div key={a.id} className="p-3 rounded-xl bg-surface-50 border border-surface-200 text-xs flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-surface-900">{a.assetTag} · {a.type}</p>
                  <p className="text-surface-500">{a.model || 'Standard'} · {a.assignedTo || 'Unassigned'}</p>
                </div>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={async () => {
                      await api.delete(`/api/workplace/assets/${a.id}`);
                      loadTab('assets');
                    }}
                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                    title="Delete asset"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* View Suggestions */}
      {activeTab === 'suggestions' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
          <h4 className="text-sm font-bold text-surface-900">Employee Suggestions ({suggestions.length})</h4>
          {suggestions.length === 0 ? (
            <p className="text-xs text-surface-400">No suggestions submitted yet.</p>
          ) : (
            suggestions.map((s) => (
              <div key={s.id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs">
                <p className="font-bold text-surface-900">{s.author} · {s.category}</p>
                <p className="text-surface-600 mt-1">{s.message}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
