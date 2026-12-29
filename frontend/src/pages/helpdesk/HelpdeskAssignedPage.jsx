import React, { useState, useEffect } from 'react';
import { Wrench, RefreshCw, CheckCircle2, Play } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export function HelpdeskAssignedPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [tickets, setTickets] = useState([]);
  const [resolvingId, setResolvingId] = useState(null);
  const [resolutionNote, setResolutionNote] = useState('');

  const loadAssigned = async () => {
    try {
      const res = await api.get('/api/workplace/tickets');
      const all = res.tickets || [];
      setTickets(all.filter((t) => String(t.assignment?.assignedToId || '') === String(user?.id)));
    } catch {}
  };

  useEffect(() => {
    loadAssigned();
  }, []);

  const handleStatus = async (id, status, note = '') => {
    try {
      await api.patch(`/api/workplace/tickets/${id}/status`, { status, resolutionNote: note });
      showToast(`Ticket ${id} updated to ${status}`, 'success');
      setResolvingId(null);
      setResolutionNote('');
      loadAssigned();
    } catch (err) {
      showToast(err.message || 'Failed to update ticket', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-[clamp(1.25rem,2.5vw,2rem)] border border-surface-200/80 shadow-card flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-[clamp(1.2rem,2vw,1.5rem)] font-extrabold text-surface-900">IT Helpdesk — Assigned to Me</h1>
            <p className="text-xs sm:text-sm text-surface-500">Work on IT issues assigned to you and submit resolution notes.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadAssigned}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-50 border border-surface-200 text-xs font-semibold text-surface-700 hover:bg-surface-100"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
        <h3 className="text-sm font-bold text-surface-900">My Assigned Tasks ({tickets.length})</h3>
        {tickets.length === 0 ? (
          <p className="text-xs text-surface-400 py-8 text-center">No IT tickets currently assigned to you.</p>
        ) : (
          <div className="space-y-3">
            {tickets.map((t) => (
              <div key={t.id} className="p-4 rounded-2xl bg-sky-50/40 border border-sky-200 text-xs space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-surface-900">{t.id}: {t.subject} ({t.priority})</span>
                  <span className="px-2.5 py-0.5 rounded-full text-[0.65rem] font-bold bg-sky-100 text-sky-800">{t.status}</span>
                </div>
                <p className="text-surface-600">
                  Raised by {t.displayName} ({t.department}) · {t.description || t.category}
                </p>
                {t.resolutionNote && (
                  <p className="text-emerald-700 font-semibold">Resolution: {t.resolutionNote}</p>
                )}

                {t.status !== 'RESOLVED' && t.status !== 'CLOSED' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {t.status === 'ASSIGNED' && (
                      <button
                        type="button"
                        onClick={() => handleStatus(t.id, 'IN_PROGRESS')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-600 text-white font-semibold hover:bg-amber-700"
                      >
                        <Play className="w-3.5 h-3.5" /> Start Work
                      </button>
                    )}

                    {resolvingId === t.id ? (
                      <div className="flex flex-wrap items-center gap-2 w-full">
                        <input
                          type="text"
                          value={resolutionNote}
                          onChange={(e) => setResolutionNote(e.target.value)}
                          placeholder="Enter resolution note..."
                          className="flex-1 min-w-[12rem] px-3 py-1.5 rounded-xl border border-surface-200 text-xs bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleStatus(t.id, 'RESOLVED', resolutionNote)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => { setResolvingId(null); setResolutionNote(''); }}
                          className="px-3 py-1.5 rounded-xl bg-surface-200 text-surface-700 font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { setResolvingId(t.id); setResolutionNote(''); }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Mark Resolved
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
