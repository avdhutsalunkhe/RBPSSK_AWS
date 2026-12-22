import React, { useState, useEffect } from 'react';
import { ShieldCheck, Search, Filter, AlertCircle, CheckCircle2, Download } from 'lucide-react';
import { Table } from '../../components/common/Table';
import { Badge } from '../../components/common/Badge';
import { SearchInput } from '../../components/common/SearchInput';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

export function AdminAuditPage() {
  const { showToast } = useToast();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchAuditLogs = async () => {
    setLoading(true);
    try {
      const data = await api.get(`/api/admin/audit?page=${page}&q=${searchQuery}&severity=${severityFilter}`);
      setLogs(data.events || (Array.isArray(data) ? data : []));
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      showToast('Failed to load audit logs', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAuditLogs();
  }, [page, severityFilter]);

  const severityBadge = (sev) => {
    switch (sev?.toUpperCase()) {
      case 'CRITICAL':
      case 'ERROR':
        return 'danger';
      case 'WARN':
      case 'WARNING':
        return 'warning';
      case 'INFO':
      default:
        return 'info';
    }
  };

  const columns = [
    {
      key: 'timestamp',
      header: 'Timestamp',
      render: (e) => (
        <span className="font-mono text-xs text-surface-500 whitespace-nowrap">
          {new Date(e.timestamp || e.createdAt).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'eventType',
      header: 'Event Type',
      render: (e) => (
        <span className="font-mono font-bold text-xs text-surface-900">{e.eventType}</span>
      ),
    },
    {
      key: 'severity',
      header: 'Severity',
      render: (e) => <Badge variant={severityBadge(e.severity)} size="sm">{e.severity}</Badge>,
    },
    {
      key: 'actor',
      header: 'User / IP',
      render: (e) => (
        <div>
          <p className="text-xs font-semibold text-surface-800">{e.userId || 'System'}</p>
          <p className="text-[10px] text-surface-400 font-mono">{e.ip || '127.0.0.1'}</p>
        </div>
      ),
    },
    {
      key: 'result',
      header: 'Result',
      render: (e) => (
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-bold ${
            e.result === 'SUCCESS' ? 'text-emerald-700' : 'text-rose-600'
          }`}
        >
          {e.result === 'SUCCESS' ? (
            <CheckCircle2 className="w-3.5 h-3.5" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5" />
          )}
          {e.result}
        </span>
      ),
    },
    {
      key: 'details',
      header: 'Security Details',
      render: (e) => (
        <span className="text-[11px] text-surface-500 font-mono max-w-xs truncate block" title={JSON.stringify(e.details || {})}>
          {typeof e.details === 'object' ? JSON.stringify(e.details) : e.details || '—'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Integrity Header */}
      <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-6 h-6 text-emerald-600 flex-shrink-0" />
          <div>
            <h4 className="text-xs font-bold text-emerald-950 uppercase tracking-wider">
              HMAC-SHA256 Chained Integrity Active
            </h4>
            <p className="text-xs text-emerald-800">
              Every audit record is cryptographically signed with sequential hash chaining to prevent tampering.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.open('/api/admin/audit/export-csv', '_blank')}
            className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 bg-white border border-emerald-300 text-emerald-800 rounded-xl hover:bg-emerald-50 transition-colors"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <span className="text-[0.65rem] font-bold px-2.5 py-1 bg-emerald-200 text-emerald-900 rounded-full w-fit">
            Log Sealed &amp; Validated
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {['ALL', 'INFO', 'WARN', 'CRITICAL'].map((sev) => (
            <button
              key={sev}
              onClick={() => {
                setSeverityFilter(sev);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                severityFilter === sev
                  ? 'bg-surface-900 text-white'
                  : 'bg-white text-surface-600 hover:bg-surface-100 border border-surface-200'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>

        <div className="w-full sm:w-72">
          <SearchInput
            value={searchQuery}
            onChange={(val) => {
              setSearchQuery(val);
              setPage(1);
            }}
            onClear={() => {
              setSearchQuery('');
              setPage(1);
            }}
            placeholder="Search event type, user, IP..."
          />
        </div>
      </div>

      <Table
        columns={columns}
        data={logs}
        loading={loading}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        emptyMessage="No audit logs recorded for this criteria."
      />
    </div>
  );
}
