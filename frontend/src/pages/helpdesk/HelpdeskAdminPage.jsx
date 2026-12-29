import React, { useState, useEffect } from 'react';
import { ShieldCheck, RefreshCw } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';

export function HelpdeskAdminPage() {
  const { showToast } = useToast();
  const [tickets, setTickets] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [filter, setFilter] = useState({ status: 'all', priority: 'all' });
  const [assignSelection, setAssignSelection] = useState({});
  const [form, setForm] = useState({ subject: '', category: 'Portal Access', priority: 'Medium', description: '' });

  const loadData = async () => {
    try {
      const [tRes, eRes] = await Promise.all([
        api.get('/api/workplace/tickets'),
        api.get('/api/workplace/employees')
      ]);
      setTickets(tRes.tickets || []);
      setEmployees(eRes.employees || []);
    } catch {}
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = tickets.filter((t) =>
    (filter.status === 'all' || t.status === filter.status) &&
    (filter.priority === 'all' || t.priority === filter.priority)
  );

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-[clamp(1.25rem,2.5vw,2rem)] border border-surface-200/80 shadow-card flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-[clamp(1.2rem,2vw,1.5rem)] font-extrabold text-surface-900">IT Helpdesk — Coordinator &amp; Assignment</h1>
            <p className="text-xs sm:text-sm text-surface-500">Raise internal IT tickets, assign tickets to employees, and close resolved issues.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-50 border border-surface-200 text-xs font-semibold text-surface-700 hover:bg-surface-100"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Admin Raise Ticket */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api.post('/api/workplace/tickets', form);
            setForm({ subject: '', category: 'Portal Access', priority: 'Medium', description: '' });
            showToast('IT Ticket created!', 'success');
            loadData();
          } catch (err) {
            showToast(err.message || 'Failed to create ticket', 'error');
          }
        }}
        className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3"
      >
        <h3 className="text-sm font-bold text-surface-900">Raise IT Ticket (Admin / Internal Task)</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <input
            type="text"
            required
            value={form.subject}
            onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
            placeholder="Issue subject"
            className="px-3 py-2 rounded-xl border border-surface-200 text-xs"
          />
          <select
            value={form.category}
            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-surface-200 text-xs"
          >
            <option>Portal Access</option>
            <option>Hardware / Printer</option>
            <option>Network / VPN</option>
            <option>Email / Password</option>
            <option>Software / ERP</option>
          </select>
          <select
            value={form.priority}
            onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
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
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            placeholder="Issue description..."
            className="flex-1 min-w-[14rem] px-3 py-2 rounded-xl border border-surface-200 text-xs"
          />
          <Button type="submit" size="sm">Create Ticket</Button>
        </div>
      </form>

      {/* Queue + Assignment */}
      <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-surface-900">All IT Tickets ({filtered.length})</h3>
          <div className="flex flex-wrap gap-2">
            <select
              value={filter.status}
              onChange={(e) => setFilter((p) => ({ ...p, status: e.target.value }))}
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
              value={filter.priority}
              onChange={(e) => setFilter((p) => ({ ...p, priority: e.target.value }))}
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

        {filtered.length === 0 ? (
          <p className="text-xs text-surface-400 py-6 text-center">No tickets found.</p>
        ) : (
          filtered.map((t) => (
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

              <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-surface-200/70">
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
                      loadData();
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
                      loadData();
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
                      loadData();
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
                      loadData();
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
  );
}
