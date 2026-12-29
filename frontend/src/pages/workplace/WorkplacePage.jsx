import React, { useState, useEffect } from 'react';
import {
  Ticket,
  FileText,
  Users,
  Calendar,
  Building2,
  Car,
  Laptop,
  ShieldCheck,
  MessageSquarePlus,
  Download
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';

const TABS = [
  { id: 'tickets', label: 'IT Helpdesk', icon: Ticket },
  { id: 'circulars', label: 'Circulars & Forms', icon: FileText },
  { id: 'directory', label: 'Directory', icon: Users },
  { id: 'holidays', label: 'Holidays & Shifts', icon: Calendar },
  { id: 'meetings', label: 'Meeting Rooms', icon: Building2 },
  { id: 'vehicles', label: 'Vehicle Requests', icon: Car },
  { id: 'assets', label: 'IT Assets', icon: Laptop },
  { id: 'access', label: 'Access Requests', icon: ShieldCheck },
  { id: 'suggestions', label: 'Suggestion Box', icon: MessageSquarePlus },
];

export function WorkplacePage() {
  const { user, isAdmin } = useAuth();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('tickets');
  const canViewAssets =
    isAdmin || String(user?.department || '').trim().toUpperCase() === 'IT';
  const customSections = Array.isArray(user?.workplaceSections) ? user.workplaceSections : null;
  const visibleTabs = TABS.filter((tab) => {
    if (customSections) {
      return customSections.includes(tab.id);
    }
    return tab.id !== 'assets' || canViewAssets;
  });

  const [tickets, setTickets] = useState([]);
  const [circulars, setCirculars] = useState([]);
  const [forms, setForms] = useState([]);
  const [directory, setDirectory] = useState([]);
  const [dirSearch, setDirSearch] = useState('');
  const [holidays, setHolidays] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [assets, setAssets] = useState([]);
  const [accessRequests, setAccessRequests] = useState([]);
  const [suggestions, setSuggestions] = useState([]);

  // Quick form states
  const [ticketForm, setTicketForm] = useState({ subject: '', category: 'Portal Access', priority: 'Medium', assetTag: '', description: '' });
  const [resolvingTicketId, setResolvingTicketId] = useState(null);
  const [resolutionText, setResolutionText] = useState('');
  const [meetingForm, setMeetingForm] = useState({ room: 'Main Boardroom', date: '', startTime: '10:00', endTime: '11:00', purpose: '' });
  const [vehicleForm, setVehicleForm] = useState({ date: '', destination: '', purpose: '', passengers: 1 });
  const [suggestionForm, setSuggestionForm] = useState({ category: 'General', message: '', anonymous: false });

  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some((t) => t.id === activeTab)) {
      setActiveTab(visibleTabs[0].id);
    }
  }, [activeTab, visibleTabs]);

  const loadTabData = async (tab) => {
    try {
      if (tab === 'tickets') setTickets((await api.get('/api/workplace/tickets')).tickets || []);
      if (tab === 'circulars') {
        const [c, f] = await Promise.all([api.get('/api/workplace/circulars'), api.get('/api/workplace/forms')]);
        setCirculars(c.circulars || []);
        setForms(f.forms || []);
      }
      if (tab === 'directory') setDirectory((await api.get('/api/workplace/directory')).directory || []);
      if (tab === 'holidays') setHolidays((await api.get('/api/workplace/holidays')).holidays || []);
      if (tab === 'meetings') setMeetings((await api.get('/api/workplace/meetings')).bookings || []);
      if (tab === 'vehicles') setVehicles((await api.get('/api/workplace/vehicles')).requests || []);
      if (tab === 'assets') setAssets((await api.get('/api/workplace/assets')).assets || []);
      if (tab === 'access') setAccessRequests((await api.get('/api/workplace/access-requests')).requests || []);
      if (tab === 'suggestions') setSuggestions((await api.get('/api/workplace/suggestions')).suggestions || []);
    } catch {}
  };

  useEffect(() => {
    if (!visibleTabs.some((t) => t.id === activeTab)) return;
    loadTabData(activeTab);
  }, [activeTab, visibleTabs.length]);

  const filteredDirectory = directory.filter((d) => {
    const q = dirSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      d.displayName?.toLowerCase().includes(q) ||
      d.department?.toLowerCase().includes(q) ||
      d.designation?.toLowerCase().includes(q) ||
      d.email?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header + Tabs */}
      <div className="bg-white rounded-3xl p-[clamp(1.25rem,2.5vw,2rem)] border border-surface-200/80 shadow-card">
        <h1 className="text-[clamp(1.25rem,2vw,1.625rem)] font-extrabold text-surface-900">
          Workplace Operations Hub
        </h1>
        <p className="text-xs sm:text-sm text-surface-500 mt-1">
          IT Helpdesk, Circulars &amp; SOPs, Employee Directory, Holidays, Room Booking, Vehicles, Assets, Access Requests &amp; Feedback.
        </p>

        <div className="mt-5 pt-4 border-t border-surface-100 flex flex-wrap gap-2">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                  active
                    ? 'bg-brand-600 text-white shadow-soft'
                    : 'bg-surface-50 text-surface-600 hover:bg-surface-100 hover:text-surface-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {visibleTabs.length === 0 && (
        <div className="bg-white rounded-3xl p-8 border border-surface-200/80 shadow-card text-center">
          <p className="text-sm font-semibold text-surface-700">No Workplace sections are enabled for your account.</p>
          <p className="text-xs text-surface-500 mt-1">Please contact your administrator to request access.</p>
        </div>
      )}

      {/* 1. IT HELPDESK TICKETS */}
      {visibleTabs.some((t) => t.id === 'tickets') && activeTab === 'tickets' && (
        <div className="auto-grid-portals gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.post('/api/workplace/tickets', ticketForm);
                setTicketForm({ subject: '', category: 'Portal Access', priority: 'Medium', assetTag: '', description: '' });
                showToast('IT Ticket raised!', 'success');
                loadTabData('tickets');
              } catch (err) {
                showToast(err.message || 'Failed to create ticket', 'error');
              }
            }}
            className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3"
          >
            <h3 className="text-sm font-bold text-surface-900">Raise IT Support Ticket</h3>
            <input
              type="text"
              required
              value={ticketForm.subject}
              onChange={(e) => setTicketForm((p) => ({ ...p, subject: e.target.value }))}
              placeholder="Issue subject (e.g. Cannot access eProcurement)"
              className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={ticketForm.category}
                onChange={(e) => setTicketForm((p) => ({ ...p, category: e.target.value }))}
                className="px-3 py-2 rounded-xl border border-surface-200 text-xs"
              >
                <option>Portal Access</option>
                <option>Hardware / Printer</option>
                <option>Network / VPN</option>
                <option>Email / Password</option>
                <option>Software / ERP</option>
              </select>
              <select
                value={ticketForm.priority}
                onChange={(e) => setTicketForm((p) => ({ ...p, priority: e.target.value }))}
                className="px-3 py-2 rounded-xl border border-surface-200 text-xs"
              >
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
                <option>Critical</option>
              </select>
              <input
                type="text"
                value={ticketForm.assetTag}
                onChange={(e) => setTicketForm((p) => ({ ...p, assetTag: e.target.value }))}
                placeholder="Asset Tag (optional)"
                className="px-3 py-2 rounded-xl border border-surface-200 text-xs"
              />
            </div>
            <textarea
              rows={3}
              value={ticketForm.description}
              onChange={(e) => setTicketForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Describe the issue..."
              className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
            />
            <Button type="submit" size="sm">Submit Ticket</Button>
          </form>

          <div className="space-y-4">
            {/* Assigned to Me */}
            {tickets.some((t) => String(t.assignment?.assignedToId || '') === String(user?.id)) && (
              <div className="bg-white rounded-3xl p-6 border border-sky-200/80 shadow-card space-y-3">
                <h3 className="text-sm font-bold text-sky-950">
                  Assigned to Me ({tickets.filter((t) => String(t.assignment?.assignedToId || '') === String(user?.id)).length})
                </h3>
                <div className="space-y-2.5 max-h-80 overflow-y-auto">
                  {tickets
                    .filter((t) => String(t.assignment?.assignedToId || '') === String(user?.id))
                    .map((t) => (
                      <div key={t.id} className="p-3.5 rounded-xl bg-sky-50/40 border border-sky-200 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-surface-900">{t.id}: {t.subject} ({t.priority})</span>
                          <span className="px-2 py-0.5 rounded-full text-[0.65rem] font-bold bg-sky-100 text-sky-800">{t.status}</span>
                        </div>
                        <p className="text-surface-600">
                          Raised by {t.displayName} ({t.department}) · {t.description || t.category}
                        </p>
                        {t.status !== 'RESOLVED' && t.status !== 'CLOSED' && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {t.status === 'ASSIGNED' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.patch(`/api/workplace/tickets/${t.id}/status`, { status: 'IN_PROGRESS' });
                                  showToast(`Started work on ${t.id}`, 'success');
                                  loadTabData('tickets');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-semibold"
                              >
                                Start Work
                              </button>
                            )}
                            {resolvingTicketId === t.id ? (
                              <div className="flex flex-wrap items-center gap-2 w-full">
                                <input
                                  type="text"
                                  value={resolutionText}
                                  onChange={(e) => setResolutionText(e.target.value)}
                                  placeholder="Resolution note..."
                                  className="flex-1 min-w-[10rem] px-2.5 py-1 rounded-lg border border-surface-200 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await api.patch(`/api/workplace/tickets/${t.id}/status`, {
                                      status: 'RESOLVED',
                                      resolutionNote: resolutionText
                                    });
                                    setResolvingTicketId(null);
                                    setResolutionText('');
                                    showToast(`Ticket ${t.id} resolved`, 'success');
                                    loadTabData('tickets');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold"
                                >
                                  Confirm Resolve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { setResolvingTicketId(null); setResolutionText(''); }}
                                  className="px-2 py-1 rounded-lg bg-surface-200 text-surface-700 font-semibold"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => { setResolvingTicketId(t.id); setResolutionText(''); }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold"
                              >
                                Mark Resolved
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* My Raised Tickets */}
            <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
              <h3 className="text-sm font-bold text-surface-900">
                My Raised Tickets ({tickets.filter((t) => String(t.userId) === String(user?.id)).length})
              </h3>
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {tickets.filter((t) => String(t.userId) === String(user?.id)).length === 0 ? (
                  <p className="text-xs text-surface-400">No tickets raised yet.</p>
                ) : (
                  tickets
                    .filter((t) => String(t.userId) === String(user?.id))
                    .map((t) => (
                      <div key={t.id} className="p-3 rounded-xl bg-surface-50 border border-surface-200 text-xs space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-surface-900">{t.id}: {t.subject}</span>
                          <span className="px-2 py-0.5 rounded-full text-[0.65rem] font-bold bg-indigo-100 text-indigo-800">{t.status}</span>
                        </div>
                        <p className="text-surface-600">{t.description || t.category}</p>
                        {t.assignment?.assignedToName && (
                          <p className="text-[11px] font-semibold text-sky-700">Assigned to: {t.assignment.assignedToName}</p>
                        )}
                        {t.resolutionNote && (
                          <p className="text-[11px] font-semibold text-emerald-700">Resolution: {t.resolutionNote}</p>
                        )}
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. CIRCULARS & FORMS */}
      {visibleTabs.some((t) => t.id === 'circulars') && activeTab === 'circulars' && (
        <div className="auto-grid-portals gap-6">
          <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
            <h3 className="text-sm font-bold text-surface-900">Official Circulars &amp; Notices</h3>
            <div className="space-y-2">
              {circulars.length === 0 ? (
                <p className="text-xs text-surface-400">No circulars published yet.</p>
              ) : (
                circulars.map((c) => {
                  const acked = Array.isArray(c.acknowledgedBy) && c.acknowledgedBy.includes(user?.id);
                  return (
                    <div key={c.id} className="p-3 rounded-xl bg-surface-50 border border-surface-200 text-xs flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-surface-900">{c.title}</p>
                        <p className="text-surface-500">{c.summary}</p>
                      </div>
                      <button
                        type="button"
                        disabled={acked}
                        onClick={async () => {
                          await api.post(`/api/workplace/circulars/${c.id}/acknowledge`, {});
                          loadTabData('circulars');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white border border-surface-200 text-[0.7rem] font-semibold shrink-0 disabled:opacity-60"
                      >
                        {acked ? 'Acknowledged' : 'Acknowledge'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
            <h3 className="text-sm font-bold text-surface-900">Company Forms &amp; SOP Library</h3>
            <div className="space-y-2">
              {forms.map((f) => (
                <div key={f.id} className="p-3 rounded-xl bg-surface-50 border border-surface-200 text-xs flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-surface-900">{f.title}</p>
                    <p className="text-surface-500">{f.category} · {f.version}</p>
                  </div>
                  {f.fileUrl && (
                    <a href={f.fileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-600 font-semibold">
                      <Download className="w-3.5 h-3.5" /> PDF
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. EMPLOYEE DIRECTORY */}
      {visibleTabs.some((t) => t.id === 'directory') && activeTab === 'directory' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-surface-900">Employee &amp; Intercom Directory ({filteredDirectory.length})</h3>
            <input
              type="text"
              value={dirSearch}
              onChange={(e) => setDirSearch(e.target.value)}
              placeholder="Search name, department, email..."
              className="px-3 py-1.5 rounded-xl border border-surface-200 text-xs w-full sm:w-64"
            />
          </div>
          <div className="auto-grid-cards gap-3">
            {filteredDirectory.map((d) => (
              <div key={d.id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs space-y-1">
                <p className="font-bold text-surface-900">{d.displayName}</p>
                <p className="text-surface-600">{d.designation} · {d.department}</p>
                {d.email && <p className="text-brand-600 truncate">{d.email}</p>}
                {d.extension && <p className="text-surface-500">Ext: {d.extension}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. HOLIDAY & SHIFT CALENDAR */}
      {visibleTabs.some((t) => t.id === 'holidays') && activeTab === 'holidays' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
          <h3 className="text-sm font-bold text-surface-900">Official Holiday &amp; Shift Calendar</h3>
          <div className="auto-grid-cards gap-3">
            {holidays.map((h) => (
              <div key={h.id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs">
                <p className="font-mono font-bold text-brand-600">{h.date}</p>
                <p className="font-bold text-surface-900 mt-0.5">{h.title}</p>
                <p className="text-surface-500 mt-0.5">{h.shiftNote || h.type}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. MEETING ROOM BOOKING */}
      {visibleTabs.some((t) => t.id === 'meetings') && activeTab === 'meetings' && (
        <div className="auto-grid-portals gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.post('/api/workplace/meetings', meetingForm);
                showToast('Meeting room booked!', 'success');
                loadTabData('meetings');
              } catch (err) {
                showToast(err.message || 'Booking conflict', 'error');
              }
            }}
            className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3"
          >
            <h3 className="text-sm font-bold text-surface-900">Book Conference / Meeting Room</h3>
            <select value={meetingForm.room} onChange={(e) => setMeetingForm((p) => ({ ...p, room: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs">
              <option>Main Boardroom</option>
              <option>IT Training Hall</option>
              <option>Unit 1 Conference Room</option>
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input type="date" required value={meetingForm.date} onChange={(e) => setMeetingForm((p) => ({ ...p, date: e.target.value }))} className="px-2.5 py-2 rounded-xl border border-surface-200 text-xs" />
              <input type="time" required value={meetingForm.startTime} onChange={(e) => setMeetingForm((p) => ({ ...p, startTime: e.target.value }))} className="px-2.5 py-2 rounded-xl border border-surface-200 text-xs" />
              <input type="time" required value={meetingForm.endTime} onChange={(e) => setMeetingForm((p) => ({ ...p, endTime: e.target.value }))} className="px-2.5 py-2 rounded-xl border border-surface-200 text-xs" />
            </div>
            <input type="text" placeholder="Meeting purpose" value={meetingForm.purpose} onChange={(e) => setMeetingForm((p) => ({ ...p, purpose: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <Button type="submit" size="sm">Book Room</Button>
          </form>

          <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-2">
            <h3 className="text-sm font-bold text-surface-900">Scheduled Bookings</h3>
            {meetings.length === 0 ? <p className="text-xs text-surface-400">No bookings yet.</p> : meetings.map((m) => (
              <div key={m.id} className="p-3 rounded-xl bg-surface-50 border border-surface-200 text-xs">
                <p className="font-bold text-surface-900">{m.room} · {m.date} ({m.startTime}–{m.endTime})</p>
                <p className="text-surface-500">{m.purpose || 'Meeting'} — {m.bookedBy}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. VEHICLE REQUESTS */}
      {visibleTabs.some((t) => t.id === 'vehicles') && activeTab === 'vehicles' && (
        <div className="auto-grid-portals gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.post('/api/workplace/vehicles', vehicleForm);
              setVehicleForm({ date: '', destination: '', purpose: '', passengers: 1 });
              showToast('Vehicle request submitted!', 'success');
              loadTabData('vehicles');
            }}
            className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3"
          >
            <h3 className="text-sm font-bold text-surface-900">Request Company Vehicle</h3>
            <input type="date" required value={vehicleForm.date} onChange={(e) => setVehicleForm((p) => ({ ...p, date: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <input type="text" required placeholder="Destination" value={vehicleForm.destination} onChange={(e) => setVehicleForm((p) => ({ ...p, destination: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <input type="text" placeholder="Official purpose" value={vehicleForm.purpose} onChange={(e) => setVehicleForm((p) => ({ ...p, purpose: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <Button type="submit" size="sm">Request Vehicle</Button>
          </form>

          <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-2">
            <h3 className="text-sm font-bold text-surface-900">Vehicle Requests</h3>
            {vehicles.length === 0 ? <p className="text-xs text-surface-400">No vehicle requests.</p> : vehicles.map((v) => (
              <div key={v.id} className="p-3 rounded-xl bg-surface-50 border border-surface-200 text-xs flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-surface-900">{v.destination} ({v.date})</p>
                  <p className="text-surface-500">{v.requesterName} · {v.status}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. IT ASSET INVENTORY */}
      {visibleTabs.some((t) => t.id === 'assets') && activeTab === 'assets' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
          <h3 className="text-sm font-bold text-surface-900">IT Asset &amp; Hardware Inventory ({assets.length})</h3>
          <div className="auto-grid-cards gap-3">
            {assets.map((a) => (
              <div key={a.id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs">
                <p className="font-bold text-surface-900">{a.assetTag} · {a.type}</p>
                <p className="text-surface-500">{a.model || 'Standard'} · {a.assignedTo || 'Unassigned'}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 8. ACCESS REQUESTS */}
      {visibleTabs.some((t) => t.id === 'access') && activeTab === 'access' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
          <h3 className="text-sm font-bold text-surface-900">My Portal Access Requests ({accessRequests.length})</h3>
          {accessRequests.length === 0 ? <p className="text-xs text-surface-400">No access requests found.</p> : accessRequests.map((r) => (
            <div key={r.id} className="p-4 rounded-2xl bg-surface-50 border border-surface-200 text-xs flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold text-surface-900">{r.displayName} (@{r.username}) → {r.portalName}</p>
                <p className="text-surface-500">Reason: {r.reason} · Status: <strong>{r.status}</strong></p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 9. SUGGESTION BOX */}
      {visibleTabs.some((t) => t.id === 'suggestions') && activeTab === 'suggestions' && (
        <div className="auto-grid-portals gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.post('/api/workplace/suggestions', suggestionForm);
              setSuggestionForm({ category: 'General', message: '', anonymous: false });
              showToast('Thank you for your feedback!', 'success');
              loadTabData('suggestions');
            }}
            className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3"
          >
            <h3 className="text-sm font-bold text-surface-900">Employee Feedback &amp; Suggestion Box</h3>
            <textarea
              rows={3}
              required
              value={suggestionForm.message}
              onChange={(e) => setSuggestionForm((p) => ({ ...p, message: e.target.value }))}
              placeholder="Share a suggestion or improvement idea..."
              className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
            />
            <label className="flex items-center gap-2 text-xs text-surface-600">
              <input
                type="checkbox"
                checked={suggestionForm.anonymous}
                onChange={(e) => setSuggestionForm((p) => ({ ...p, anonymous: e.target.checked }))}
              />
              Submit anonymously
            </label>
            <Button type="submit" size="sm">Submit Feedback</Button>
          </form>

          <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-2">
            <h3 className="text-sm font-bold text-surface-900">Submitted Suggestions</h3>
            {suggestions.length === 0 ? <p className="text-xs text-surface-400">No suggestions yet.</p> : suggestions.map((s) => (
              <div key={s.id} className="p-3 rounded-xl bg-surface-50 border border-surface-200 text-xs">
                <p className="font-bold text-surface-900">{s.author}</p>
                <p className="text-surface-600 mt-0.5">{s.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
