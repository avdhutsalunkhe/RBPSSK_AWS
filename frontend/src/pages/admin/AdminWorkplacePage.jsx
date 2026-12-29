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
  const [employees, setEmployees] = useState([]);
  const [ticketFilter, setTicketFilter] = useState({ status: 'all', priority: 'all' });
  const [adminTicketForm, setAdminTicketForm] = useState({ subject: '', category: 'Portal Access', priority: 'Medium', description: '' });
  const [assignSelection, setAssignSelection] = useState({});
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
      if (tab === 'tickets') {
        const [tRes, eRes] = await Promise.all([
          api.get('/api/workplace/tickets'),
          api.get('/api/workplace/employees')
        ]);
        setTickets(tRes.tickets || []);
        setEmployees(eRes.employees || []);
      }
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
        <div className="space-y-6">
          {/* Admin Raise Ticket */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.post('/api/workplace/tickets', adminTicketForm);
                setAdminTicketForm({ subject: '', category: 'Portal Access', priority: 'Medium', description: '' });
                showToast('IT Ticket created!', 'success');
                loadTab('tickets');
              } catch (err) {
                showToast(err.message || 'Failed to create ticket', 'error');
              }
            }}
            className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3"
          >
            <h4 className="text-sm font-bold text-surface-900">Raise IT Ticket (Admin / Internal Task)</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={adminTicketForm.subject}
                onChange={(e) => setAdminTicketForm((p) => ({ ...p, subject: e.target.value }))}
                placeholder="Issue subject"
                className="px-3 py-2 rounded-xl border border-surface-200 text-xs"
              />
              <select
                value={adminTicketForm.category}
                onChange={(e) => setAdminTicketForm((p) => ({ ...p, category: e.target.value }))}
                className="px-3 py-2 rounded-xl border border-surface-200 text-xs"
              >
                <option>Portal Access</option>
                <option>Hardware / Printer</option>
                <option>Network / VPN</option>
                <option>Email / Password</option>
                <option>Software / ERP</option>
              </select>
              <select
                value={adminTicketForm.priority}
                onChange={(e) => setAdminTicketForm((p) => ({ ...p, priority: e.target.value }))}
                className="px-3 py-2 rounded-xl border border-surface-200 text-xs"
              >
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
                <option>Critical</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-2.5 items-center">
              <input
                type="text"
                value={adminTicketForm.description}
                onChange={(e) => setAdminTicketForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Issue description..."
                className="flex-1 min-w-[14rem] px-3 py-2 rounded-xl border border-surface-200 text-xs"
              />
              <Button type="submit" size="sm">Create Ticket</Button>
            </div>
          </form>

          {/* All Tickets Queue + Assignment */}
          <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h4 className="text-sm font-bold text-surface-900">All IT Tickets ({tickets.length})</h4>
              <div className="flex flex-wrap gap-2">
                <select
                  value={ticketFilter.status}
                  onChange={(e) => setTicketFilter((p) => ({ ...p, status: e.target.value }))}
                  className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs bg-white"
                >
                  <option value="all">All Status</option>
                  <option value="OPEN">OPEN</option>
                  <option value="ASSIGNED">ASSIGNED</option>
                  <option value="IN_PROGRESS">IN_PROGRESS</option>
                  <option value="RESOLVED">RESOLVED</option>
                  <option value="CLOSED">CLOSED</option>
                </select>
                <select
                  value={ticketFilter.priority}
                  onChange={(e) => setTicketFilter((p) => ({ ...p, priority: e.target.value }))}
                  className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs bg-white"
                >
                  <option value="all">All Priority</option>
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Critical">Critical</option>
                </select>
              </div>
            </div>

            {tickets.filter((t) =>
              (ticketFilter.status === 'all' || t.status === ticketFilter.status) &&
              (ticketFilter.priority === 'all' || t.priority === ticketFilter.priority)
            ).length === 0 ? (
              <p className="text-xs text-surface-400">No tickets match the selected filters.</p>
            ) : (
              tickets
                .filter((t) =>
                  (ticketFilter.status === 'all' || t.status === ticketFilter.status) &&
                  (ticketFilter.priority === 'all' || t.priority === ticketFilter.priority)
                )
                .map((t) => (
                  <div key={t.id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-bold text-surface-900">
                          {t.id}: {t.subject} <span className="text-surface-500">({t.priority} · {t.category})</span>
                        </p>
                        <p className="text-surface-500">
                          Raised by {t.displayName} ({t.department}) · {t.description || 'No description'}
                        </p>
                        {t.assignment?.assignedToName && (
                          <p className="text-sky-700 font-semibold mt-0.5">
                            Assigned to: {t.assignment.assignedToName} (by {t.assignment.assignedBy})
                          </p>
                        )}
                        {t.resolutionNote && (
                          <p className="text-emerald-700 font-semibold mt-0.5">Resolution: {t.resolutionNote}</p>
                        )}
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800 font-bold text-[0.65rem] shrink-0">
                        {t.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-surface-200/70">
                      <select
                        value={assignSelection[t.id] ?? t.assignment?.assignedToId ?? ''}
                        onChange={(e) => setAssignSelection((p) => ({ ...p, [t.id]: e.target.value }))}
                        className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs bg-white max-w-xs"
                      >
                        <option value="">Select Employee to Assign...</option>
                        {employees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.displayName} ({emp.username} · {emp.department})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          const targetId = assignSelection[t.id] ?? t.assignment?.assignedToId;
                          if (!targetId) return showToast('Select an employee first', 'error');
                          try {
                            await api.patch(`/api/workplace/tickets/${t.id}/assign`, { assignedToId: targetId });
                            showToast(`Ticket ${t.id} assigned!`, 'success');
                            loadTab('tickets');
                          } catch (err) {
                            showToast(err.message || 'Assignment failed', 'error');
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-sky-600 text-white font-semibold hover:bg-sky-700"
                      >
                        {t.assignment?.assignedToId ? 'Reassign' : 'Assign'}
                      </button>

                      {t.status !== 'RESOLVED' && t.status !== 'CLOSED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.patch(`/api/workplace/tickets/${t.id}/status`, { status: 'RESOLVED' });
                            showToast(`Ticket ${t.id} resolved`, 'success');
                            loadTab('tickets');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                        >
                          Mark Resolved
                        </button>
                      )}
                      {t.status === 'RESOLVED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.patch(`/api/workplace/tickets/${t.id}/status`, { status: 'CLOSED' });
                            showToast(`Ticket ${t.id} closed`, 'success');
                            loadTab('tickets');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-surface-800 text-white font-semibold"
                        >
                          Close Ticket
                        </button>
                      )}
                      {(t.status === 'RESOLVED' || t.status === 'CLOSED') && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.patch(`/api/workplace/tickets/${t.id}/status`, { status: 'OPEN' });
                            showToast(`Ticket ${t.id} reopened`, 'success');
                            loadTab('tickets');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-800 font-semibold"
                        >
                          Reopen
                        </button>
                      )}
                    </div>
                  </div>
                ))
            )}
          </div>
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
