import React, { useState, useEffect, useRef } from 'react';
import {
  TrendingUp,
  Filter,
  RefreshCw,
  Upload,
  Download,
  Calendar,
  Building2,
  Activity,
  FileSpreadsheet,
  Mail,
  Eye,
  Monitor,
  Smartphone,
  Tablet,
  ExternalLink
} from 'lucide-react';
import { Chart, registerables } from 'chart.js';
import { StatCard } from '../../components/common/StatCard';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Table } from '../../components/common/Table';
import { GmailRecipientInput } from '../../components/common/GmailRecipientInput';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

Chart.register(...registerables);

export function CrushingAnalyticsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.role === 'superadmin';
  const { showToast } = useToast();
  const chartCanvasRef = useRef(null);
  const chartInstanceRef = useRef(null);

  // Slicer States
  const [seasons, setSeasons] = useState([]);
  const [units, setUnits] = useState([]);
  const [selectedSeason, setSelectedSeason] = useState('ALL');
  const [selectedUnit, setSelectedUnit] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);

  // Data States
  const [summary, setSummary] = useState(null);
  const [records, setRecords] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Import Modal State
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importLoading, setImportLoading] = useState(false);

  // Email Notification States
  const [confirmEmailOpen, setConfirmEmailOpen] = useState(false);
  const [manualRecipients, setManualRecipients] = useState([]);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [previewEmailOpen, setPreviewEmailOpen] = useState(false);
  const [previewEmailHtml, setPreviewEmailHtml] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewDeviceMode, setPreviewDeviceMode] = useState('desktop'); // 'desktop' | 'tablet' | 'mobile'
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(new Date());

  const todayStr = new Date().toISOString().slice(0, 10);
  const yesterdayStr = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  })();
  const [emailTargetDate, setEmailTargetDate] = useState('yesterday'); // 'yesterday' | 'today' | 'custom'
  const [emailCustomDate, setEmailCustomDate] = useState(yesterdayStr);

  const handleSendReport = async () => {
    setConfirmEmailOpen(false);
    showToast('Generating and sending crushing report...', 'info', 4000);
    setSendingEmail(true);

    try {
      const selectedDate = emailTargetDate === 'custom'
        ? emailCustomDate
        : (emailTargetDate === 'today' ? todayStr : yesterdayStr);

      const payload = { 
        forceResend: true,
        targetDate: selectedDate
      };
      if (manualRecipients.length > 0) {
        payload.recipientEmails = manualRecipients;
        payload.recipientEmail = manualRecipients.join(', ');
      }

      const res = await api.post('/api/crushing/email/send-manual', payload);
      if (res?.success) {
        const destMsg = manualRecipients.length > 0
          ? `Crushing report delivered to ${manualRecipients.length} receiver(s): ${manualRecipients.join(', ')}`
          : 'Crushing report email sent successfully.';
        showToast(destMsg, 'success', 6000);
      } else {
        showToast(res?.message || 'Report email dispatch finished', 'info');
      }
    } catch (err) {
      const msg = err?.data?.message || err?.message || 'Unable to send the report. Please check SMTP configuration.';
      showToast(msg, 'error', 8000);
    } finally {
      setSendingEmail(false);
    }
  };

  const handleOpenPreviewEmail = async () => {
    setPreviewEmailOpen(true);
    setPreviewLoading(true);
    try {
      const res = await fetch(`/api/crushing/email/preview-html?_t=${Date.now()}`, { 
        cache: 'no-store',
        credentials: 'include' 
      });
      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(errorText || `Status ${res.status}`);
      }
      const text = await res.text();
      setPreviewEmailHtml(text);
    } catch (err) {
      showToast('Failed to load email preview: ' + err.message, 'error');
    } finally {
      setPreviewLoading(false);
    }
  };

  // Fetch Slicers and Initial Data
  const fetchData = async (overrides = {}, options = {}) => {
    if (!options.silent) {
      setLoading(true);
    }
    const season = overrides.season ?? selectedSeason;
    const unit = overrides.unit ?? selectedUnit;
    const start = overrides.start ?? startDate;
    const end = overrides.end ?? endDate;
    const currentPage = overrides.page ?? page;
    const t = Date.now();

    try {
      const [seasonsRes, unitsRes, summaryRes, recordsRes] = await Promise.all([
        api.get(`/api/crushing/seasons?_t=${t}`).catch(() => []),
        api.get(`/api/crushing/units?_t=${t}`).catch(() => []),
        api.get(`/api/crushing/summary?season=${season}&unit=${unit}&start=${start}&end=${end}&_t=${t}`).catch(() => null),
        api.get(`/api/crushing/records?page=${currentPage}&limit=10&season=${season}&unit=${unit}&start=${start}&end=${end}&_t=${t}`).catch(() => ({ records: [], totalPages: 1 }))
      ]);

      setSeasons(Array.isArray(seasonsRes) ? seasonsRes : (seasonsRes?.seasons || []));
      setUnits(Array.isArray(unitsRes) ? unitsRes : (unitsRes?.units || []));
      setSummary(summaryRes || {});
      setRecords(Array.isArray(recordsRes) ? recordsRes : (recordsRes?.records || recordsRes?.days || []));
      setTotalPages(recordsRes?.totalPages || 1);
      setLastUpdated(new Date());
    } catch (err) {
      if (!options.silent) {
        showToast('Failed to load crushing analytics data', 'error');
      }
    } finally {
      if (!options.silent) {
        setLoading(false);
      }
    }
  };

  // Initial load and page changes
  useEffect(() => {
    fetchData();
  }, [page]);

  // Live Auto-Refresh Interval (Every 20 seconds)
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchData({}, { silent: true });
    }, 20000);

    return () => clearInterval(interval);
  }, [autoRefresh, selectedSeason, selectedUnit, startDate, endDate, page]);

  const handleApplySlicers = () => {
    setPage(1);
    fetchData({ page: 1 });
  };

  const handleResetSlicers = () => {
    setSelectedSeason('ALL');
    setSelectedUnit('ALL');
    setStartDate('');
    setEndDate('');
    setPage(1);
    fetchData({ season: 'ALL', unit: 'ALL', start: '', end: '', page: 1 });
  };

  // Render Chart.js when summary changes
  useEffect(() => {
    if (!chartCanvasRef.current || !summary) return;

    const rawLabels = (summary.chartLabels && summary.chartLabels.length > 0)
      ? summary.chartLabels
      : [];
    const labels = rawLabels.map(d => (typeof d === 'string' && d.length === 10) ? d.slice(5) : d);
    const dataValues = (summary.chartValues && summary.chartValues.length > 0)
      ? summary.chartValues
      : [];

    const ctx = chartCanvasRef.current.getContext('2d');
    chartInstanceRef.current = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Daily Crushing (MT)',
            data: dataValues,
            borderColor: '#059669',
            backgroundColor: 'rgba(5, 150, 105, 0.08)',
            borderWidth: 2.5,
            fill: true,
            tension: 0.35,
            pointBackgroundColor: '#059669',
            pointRadius: 4,
            pointHoverRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false,
          },
          tooltip: {
            backgroundColor: '#0f172a',
            titleFont: { size: 12, weight: 'bold' },
            padding: 10,
            cornerRadius: 8,
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { font: { size: 11 }, color: '#64748b' },
          },
          y: {
            grid: { color: '#f1f5f9' },
            ticks: { font: { size: 11 }, color: '#64748b' },
          },
        },
      },
    });

    return () => {
      if (chartInstanceRef.current) chartInstanceRef.current.destroy();
    };
  }, [summary]);

  const handleImportExcel = async (e) => {
    e.preventDefault();
    if (!importFile) return;

    const formData = new FormData();
    formData.append('file', importFile);

    setImportLoading(true);
    try {
      await api.upload('/api/crushing/import', formData);
      showToast('Production data imported successfully from Excel!', 'success');
      setImportModalOpen(false);
      setImportFile(null);
      fetchData();
    } catch (err) {
      showToast(err.message || 'Import failed. Check Excel schema format.', 'error');
    } finally {
      setImportLoading(false);
    }
  };

  const formatNumber = (num, decimals = 2) => {
    if (typeof num !== 'number') return '0.00';
    return num.toLocaleString('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  };

  const displayUnits = (summary?.unitStats && summary.unitStats.length > 0)
    ? summary.unitStats
    : [
        { unitNumber: 1, unitName: 'Unit 1 (Sakhrale)', capacityTcd: 7000, operatingDays: 0, totalCrushing: 0, contributionPercentage: 0 },
        { unitNumber: 2, unitName: 'Unit 2 (Vategaon)', capacityTcd: 4500, operatingDays: 0, totalCrushing: 0, contributionPercentage: 0 },
        { unitNumber: 4, unitName: 'Unit 4 (Jat)', capacityTcd: 2500, operatingDays: 0, totalCrushing: 0, contributionPercentage: 0 },
        { unitNumber: 5, unitName: 'Unit 5 (Karanwadi)', capacityTcd: 3500, operatingDays: 0, totalCrushing: 0, contributionPercentage: 0 },
      ];

  const columns = [
    {
      key: 'date',
      header: 'Date',
      render: (r) => <span className="font-semibold text-surface-900">{r.date || r.operatingDate}</span>,
    },
    {
      key: 'season',
      header: 'Season',
      render: (r) => <span className="text-surface-600 font-mono text-xs">{r.season || '2025-26'}</span>,
    },
    {
      key: 'unit',
      header: 'Factory Unit',
      render: (r) => (
        <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-surface-100 text-surface-700">
          {r.unitName || r.unit || 'Main Unit'}
        </span>
      ),
    },
    {
      key: 'actualCrushing',
      header: 'Crushing (MT)',
      align: 'right',
      render: (r) => <span className="font-bold text-surface-900">{formatNumber(r.actualCrushing || r.crushingQuantity)}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-card">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200 text-[10px] font-bold uppercase tracking-wider mb-2">
            Production Intelligence
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-surface-900 tracking-tight">
            Sugarcane Crushing Analytics
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-surface-500">
            Real-time Power BI management cards, season progress, and multi-unit production slicers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleOpenPreviewEmail}
                className="text-xs font-semibold text-emerald-800 border-emerald-300 hover:bg-emerald-50"
              >
                <Eye className="w-4 h-4 mr-1 text-emerald-600" />
                Preview Daily Email
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setConfirmEmailOpen(true)}
                disabled={sendingEmail}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
              >
                {sendingEmail ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Sending Report...
                  </>
                ) : (
                  <>
                    <Mail className="w-3.5 h-3.5 mr-1.5" />
                    Send Previous Day Report
                  </>
                )}
              </Button>
            </>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setImportModalOpen(true)}
            icon={Upload}
          >
            Import Excel
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => window.open('/api/crushing/export', '_blank')}
            icon={Download}
          >
            Export XLSX
          </Button>
        </div>
      </div>

      {/* Slicers Control Bar */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-surface-200/80 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-100 pb-3">
          <div className="flex items-center gap-2 text-xs font-bold text-surface-700 uppercase tracking-wider">
            <Filter className="w-4 h-4 text-brand-600" />
            <span>Interactive Analytics Slicers</span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-[11px] text-surface-500 font-medium">
              <span className={`inline-block w-2 h-2 rounded-full ${autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-surface-400'}`} />
              <span className="hidden sm:inline">{autoRefresh ? 'Live Sync (20s)' : 'Sync Paused'}</span>
              <span className="text-surface-300 hidden sm:inline">•</span>
              <span>Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
            </div>

            <button
              type="button"
              onClick={() => setAutoRefresh(!autoRefresh)}
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border transition-colors ${
                autoRefresh
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-surface-100 text-surface-600 border-surface-200 hover:bg-surface-200'
              }`}
              title="Toggle automatic live background syncing"
            >
              {autoRefresh ? 'Auto ON' : 'Auto OFF'}
            </button>

            <button
              type="button"
              onClick={() => fetchData()}
              className="flex items-center gap-1.5 text-xs text-surface-600 hover:text-brand-600 font-semibold px-2 py-1 rounded-lg hover:bg-surface-50 transition-colors border border-surface-200"
              title="Immediately refresh data from server"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-brand-600' : ''}`} />
              <span>Refresh Now</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-surface-500 mb-1">
              Season Slicer
            </label>
            <select
              value={selectedSeason}
              onChange={(e) => setSelectedSeason(e.target.value)}
              className="w-full text-xs font-medium px-3 py-2 rounded-xl border border-surface-200 bg-surface-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
            >
              <option value="ALL">All Seasons</option>
              {seasons.map((s, idx) => {
                const val = typeof s === 'object' ? (s.id || s.season_name || s.season) : s;
                const label = typeof s === 'object' ? (s.season_name || s.name || s.season || s.id) : String(s);
                return (
                  <option key={val || idx} value={val}>
                    {label}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-surface-500 mb-1">
              Factory Unit
            </label>
            <select
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              className="w-full text-xs font-medium px-3 py-2 rounded-xl border border-surface-200 bg-surface-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
            >
              <option value="ALL">All Units (Consolidated)</option>
              {units.map((u, idx) => {
                const val = typeof u === 'object' ? (u.unit_number ?? u.unitNumber ?? u.id ?? idx + 1) : u;
                const label = typeof u === 'object' ? (u.unit_name || u.name || (u.unit_number ? `Unit ${u.unit_number}` : `Unit ${idx + 1}`)) : String(u);
                const key = typeof u === 'object' ? (u.id || u.unit_number || idx) : u;
                return (
                  <option key={key} value={val}>
                    {label}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-surface-500 mb-1">
              From Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full text-xs font-medium px-3 py-2 rounded-xl border border-surface-200 bg-surface-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-surface-500 mb-1">
              To Date
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full text-xs font-medium px-3 py-2 rounded-xl border border-surface-200 bg-surface-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" size="sm" onClick={handleResetSlicers}>
            Reset Slicers
          </Button>
          <Button size="sm" onClick={handleApplySlicers}>
            Apply Slicers
          </Button>
        </div>
      </div>

      {/* Overall Factory Management KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Crushing"
          value={formatNumber(summary?.totalCrushing)}
          unit="MT"
          subtitle="Cumulative production in filter window"
          accentColor="brand"
          badge="Filtered"
        />

        <StatCard
          title="Today's Crushing"
          value={formatNumber(summary?.todayCrushing)}
          unit="MT"
          subtitle="Current operating date total"
          accentColor="emerald"
          badge="Live"
          badgeType="live"
        />

        <StatCard
          title="Season Crushing"
          value={formatNumber(summary?.seasonCrushing)}
          unit="MT"
          subtitle="Season cumulative progress"
          accentColor="indigo"
          badge={summary?.activeSeasonName || 'Season'}
        />

        <StatCard
          title="Avg Daily Crushing"
          value={formatNumber(summary?.avgDailyCrushing)}
          unit="MT/Day"
          subtitle="Production per operating day"
          accentColor="cyan"
          badge="Pacing"
        />
      </div>

      {/* Unit-wise Operating Days & Crushing Performance */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-surface-900 tracking-tight">
                Unit-wise Operating Days &amp; Performance
              </h2>
              <p className="text-[11px] text-surface-500">
                Independent operational duration and crushing volume per factory mill unit
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {displayUnits.map((u) => {
            const unitColorMap = {
              1: 'blue',
              2: 'amber',
              4: 'purple',
              5: 'emerald',
            };
            return (
              <StatCard
                key={u.unitNumber}
                title={u.unitName || `Unit ${u.unitNumber}`}
                value={u.operatingDays ?? u.reportingDays ?? 0}
                unit="Days"
                subtitle={`${formatNumber(u.totalCrushing)} MT (${u.contributionPercentage ?? 0}% Share)`}
                accentColor={unitColorMap[u.unitNumber] || 'brand'}
                badge={`${formatNumber(u.capacityTcd || 3500)} TCD`}
                icon={Building2}
              />
            );
          })}
        </div>
      </div>

      {/* Production Chart */}
      <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-surface-900">Daily Cane Crushing Trajectory</h3>
            <p className="text-xs text-surface-400">Metric Tons (MT) processed per operating day</p>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-surface-100 text-surface-600">
            7-Day Dynamic Window
          </span>
        </div>
        <div className="h-72 w-full">
          <canvas ref={chartCanvasRef} />
        </div>
      </div>

      {/* Crushing Records Log */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-bold text-surface-900">Crushing Shift Logs</h3>
          <span className="text-xs text-surface-400">{records.length} records shown</span>
        </div>
        <Table
          columns={columns}
          data={records}
          loading={loading}
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
          emptyMessage="No production records match the selected slicers."
        />
      </div>

      {/* Import Excel Modal */}
      <Modal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Import Crushing Records (Excel .XLSX)"
        subtitle="Upload your daily factory unit production spreadsheet."
      >
        <form onSubmit={handleImportExcel} className="space-y-4">
          <div className="border-2 border-dashed border-surface-300 hover:border-brand-500 rounded-2xl p-6 text-center cursor-pointer transition-colors bg-surface-50/50">
            <FileSpreadsheet className="w-12 h-12 text-brand-600 mx-auto mb-2" />
            <p className="text-xs font-semibold text-surface-700">
              {importFile ? importFile.name : 'Click to select or drag and drop Excel file (.xlsx, .xls)'}
            </p>
            <p className="text-[10px] text-surface-400 mt-1">Maximum upload size: 20MB</p>
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              className="mt-3 block w-full text-xs text-surface-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-700 hover:file:bg-brand-100 cursor-pointer"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setImportModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={importLoading} disabled={!importFile}>
              Upload & Process
            </Button>
          </div>
        </form>
      </Modal>

      {/* Confirmation Modal for Manual Send Email */}
      <Modal
        isOpen={confirmEmailOpen}
        onClose={() => setConfirmEmailOpen(false)}
        title="Send Sugarcane Crushing Report Manually"
        subtitle="On-demand dispatch to any recipient at any time"
      >
        <div className="space-y-4">
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs">
            <p className="font-bold">Instant Manual Report Dispatch</p>
            <p className="mt-1 text-emerald-800">
              {manualRecipients.length > 0
                ? `Dispatching real-time production figures to ${manualRecipients.length} entered receiver(s).`
                : "Enter receiver email address(es) below, or leave empty to send to all registered subscribers."}
            </p>
          </div>

          {/* Date Selector */}
          <div>
            <label className="block text-xs font-bold text-surface-700 mb-1.5 uppercase tracking-wider">
              Reporting Date:
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEmailTargetDate('yesterday')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex-1 text-center border ${
                  emailTargetDate === 'yesterday'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white text-surface-700 border-surface-200 hover:bg-surface-50'
                }`}
              >
                Yesterday ({yesterdayStr})
              </button>
              <button
                type="button"
                onClick={() => setEmailTargetDate('today')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex-1 text-center border ${
                  emailTargetDate === 'today'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white text-surface-700 border-surface-200 hover:bg-surface-50'
                }`}
              >
                Today ({todayStr})
              </button>
              <button
                type="button"
                onClick={() => setEmailTargetDate('custom')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all text-center border ${
                  emailTargetDate === 'custom'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white text-surface-700 border-surface-200 hover:bg-surface-50'
                }`}
              >
                Custom
              </button>
            </div>
            {emailTargetDate === 'custom' && (
              <input
                type="date"
                value={emailCustomDate}
                onChange={(e) => setEmailCustomDate(e.target.value)}
                className="w-full mt-2 px-3 py-1.5 border border-surface-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
              />
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-surface-700">
              Receiver Email Addresses (Manual / On the Fly):
            </label>
            <GmailRecipientInput
              recipients={manualRecipients}
              onChange={setManualRecipients}
              placeholder="Type email (e.g. director@rbpssk.com)..."
            />
          </div>

          <p className="text-xs text-surface-600">
            All numbers are dynamically calculated directly from database records (zero hardcoded values).
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setConfirmEmailOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleSendReport}
              disabled={sendingEmail}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              {sendingEmail ? (
                'Sending Now...'
              ) : manualRecipients.length > 0 ? (
                `Send to ${manualRecipients.length} Receiver${manualRecipients.length > 1 ? 's' : ''}`
              ) : (
                'Send Report to All Subscribers'
              )}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Live Email Template HTML Preview Modal */}
      <Modal
        isOpen={previewEmailOpen}
        onClose={() => setPreviewEmailOpen(false)}
        title="Daily Sugarcane Crushing Email Preview"
        subtitle="Responsive HTML template with verified live database figures"
        maxWidth="max-w-6xl w-[96vw] sm:w-[94vw] lg:w-[90vw]"
        bodyClassName="p-3 sm:p-5 max-h-[calc(100vh-130px)]"
      >
        <div className="space-y-3">
          {/* Responsive Device Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-surface-200">
            <div className="flex items-center gap-1 bg-surface-100 p-1 rounded-xl border border-surface-200">
              <button
                type="button"
                onClick={() => setPreviewDeviceMode('desktop')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  previewDeviceMode === 'desktop'
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-surface-600 hover:text-surface-900'
                }`}
                title="Full Responsive PC / Desktop View"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>PC / Desktop</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDeviceMode('tablet')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  previewDeviceMode === 'tablet'
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-surface-600 hover:text-surface-900'
                }`}
                title="Tablet View (768px)"
              >
                <Tablet className="w-3.5 h-3.5" />
                <span>Tablet</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDeviceMode('mobile')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  previewDeviceMode === 'mobile'
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-surface-600 hover:text-surface-900'
                }`}
                title="Mobile View (400px)"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Mobile</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleOpenPreviewEmail}
                disabled={previewLoading}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-surface-600 hover:text-surface-900 hover:bg-surface-100 rounded-lg transition-colors border border-surface-200"
                title="Reload Preview"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${previewLoading ? 'animate-spin text-emerald-600' : ''}`} />
                <span>Refresh</span>
              </button>
              <a
                href="/api/crushing/email/preview-html"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 rounded-lg transition-colors border border-emerald-200"
                title="Open raw HTML in new browser tab"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in Tab</span>
              </a>
            </div>
          </div>

          {previewLoading ? (
            <div className="py-24 text-center">
              <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin mx-auto mb-2" />
              <p className="text-xs text-surface-500 font-semibold">Generating email template preview...</p>
            </div>
          ) : (
            <div className="bg-surface-100/70 rounded-2xl p-2 sm:p-4 border border-surface-200 overflow-hidden flex justify-center items-center">
              <div
                className={`transition-all duration-300 w-full ${
                  previewDeviceMode === 'mobile'
                    ? 'max-w-[400px] shadow-2xl rounded-2xl border-4 border-surface-800 overflow-hidden'
                    : previewDeviceMode === 'tablet'
                    ? 'max-w-[768px] shadow-lg rounded-xl overflow-hidden'
                    : 'max-w-full'
                }`}
              >
                <iframe
                  title="Crushing Email Live Preview"
                  srcDoc={previewEmailHtml}
                  className="w-full h-[72vh] min-h-[550px] max-h-[820px] rounded-xl bg-white border border-surface-200 shadow-inner"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap justify-between items-center gap-2 pt-1 text-xs text-surface-500">
            <span>
              {previewDeviceMode === 'desktop'
                ? 'Desktop Mode: Full widescreen layout (up to 880px wide container)'
                : previewDeviceMode === 'tablet'
                ? 'Tablet Mode: 768px width layout'
                : 'Mobile Mode: 400px width layout with stacked cards'}
            </span>
            <Button variant="secondary" onClick={() => setPreviewEmailOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
