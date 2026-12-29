import React, { useState, useEffect } from 'react';
import { Ticket, RefreshCw } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';

export function HelpdeskUserPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [tickets, setTickets] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    subject: '',
    category: 'Portal Access',
    priority: 'Medium',
    assetTag: '',
    description: ''
  });

  const loadTickets = async () => {
    try {
      const res = await api.get('/api/workplace/tickets');
      const all = res.tickets || [];
      setTickets(all.filter((t) => String(t.userId) === String(user?.id)));
    } catch {}
  };

  useEffect(() => {
    loadTickets();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/api/workplace/tickets', form);
      setForm({ subject: '', category: 'Portal Access', priority: 'Medium', assetTag: '', description: '' });
      showToast('IT Ticket raised!', 'success');
      loadTickets();
    } catch (err) {
      showToast(err.message || 'Failed to create ticket', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-[clamp(1.25rem,2.5vw,2rem)] border border-surface-200/80 shadow-card flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Ticket className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-[clamp(1.2rem,2vw,1.5rem)] font-extrabold text-surface-900">IT Helpdesk — Raise &amp; Track Issues</h1>
            <p className="text-xs sm:text-sm text-surface-500">Submit IT support requests and track their live assignment and resolution.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadTickets}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-50 border border-surface-200 text-xs font-semibold text-surface-700 hover:bg-surface-100"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      <div className="auto-grid-portals gap-6">
        <form onSubmit={handleSubmit} className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3.5">
          <h3 className="text-sm font-bold text-surface-900">Raise IT Support Ticket</h3>
          <input
            type="text"
            required
            value={form.subject}
            onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
            placeholder="Issue subject (e.g. Cannot access eProcurement)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 text-xs"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
            <input
              type="text"
              value={form.assetTag}
              onChange={(e) => setForm((p) => ({ ...p, assetTag: e.target.value }))}
              placeholder="Asset Tag (optional)"
              className="px-3 py-2 rounded-xl border border-surface-200 text-xs"
            />
          </div>
          <textarea
            rows={4}
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            placeholder="Describe the issue..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 text-xs"
          />
          <Button type="submit" size="sm" loading={submitting}>Submit Ticket</Button>
        </form>

        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
          <h3 className="text-sm font-bold text-surface-900">My Raised Tickets ({tickets.length})</h3>
          <div className="space-y-2.5 max-h-[60vh] overflow-y-auto">
            {tickets.length === 0 ? (
              <p className="text-xs text-surface-400 py-6 text-center">No tickets raised yet.</p>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="p-3.5 rounded-2xl bg-surface-50 border border-surface-200 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-surface-900">{t.id}: {t.subject}</span>
                    <span className="px-2.5 py-0.5 rounded-full text-[0.65rem] font-bold bg-indigo-100 text-indigo-800">{t.status}</span>
                  </div>
                  <p className="text-surface-600">{t.priority} · {t.category} · {t.description || 'No description'}</p>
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
  );
}
