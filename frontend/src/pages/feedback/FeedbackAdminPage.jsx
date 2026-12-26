import React, { useState, useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import {
  QrCode,
  BarChart3,
  FileSpreadsheet,
  Settings,
  Plus,
  Copy,
  Download,
  FileText,
  Trash2,
  Edit3,
  Eye,
  Printer,
  Search,
  Star,
  Upload,
  X,
  CheckCircle2,
  AlertTriangle,
  Globe
} from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';
import { SugarcaneQRCode } from '../../components/qr/SugarcaneQRCode';

const UI_TEXT = {
  mr: {
    title: 'QR अभिप्राय आणि अहवाल व्यवस्थापन',
    subtitle: 'डायनॅमिक QR कोड तयार करा, ग्राहक अभिप्राय पहा आणि Excel / PDF अहवाल डाउनलोड करा.',
    tabDashboard: 'डॅशबोर्ड',
    tabForms: 'QR फॉर्म्स',
    tabReports: 'अहवाल आणि नोंदी',
    tabSettings: 'सेटिंग्ज आणि लोगो',
    totalForms: 'एकूण फॉर्म्स',
    activeForms: 'सक्रिय फॉर्म्स',
    inactiveForms: 'बंद फॉर्म्स',
    totalQrs: 'एकूण QR कोड्स',
    totalResponses: 'एकूण अभिप्राय',
    avgRating: 'सरासरी रेटिंग',
    fiveStar: '५-स्टार अभिप्राय',
    oneStar: '१-स्टार अभिप्राय',
    createForm: 'नवीन अभिप्राय फॉर्म तयार करा',
    formTitlePlaceholder: 'फॉर्मचे नाव टाका (उदा. साखर विक्री कक्ष अभिप्राय)',
    createBtn: 'फॉर्म व QR तयार करा',
    noLogoNotice: 'संस्थेचा लोगो अद्याप अपलोड केलेला नाही. सध्या साधे QR कोड तयार केले जात आहेत.',
    saveSettings: 'सेटिंग्ज जतन करा',
    exportExcel: 'Excel (.xlsx) डाउनलोड',
    exportPdf: 'PDF अहवाल डाउनलोड',
    printView: 'प्रिंट करा'
  },
  en: {
    title: 'QR Feedback & Reporting Hub',
    subtitle: 'Create dynamic QR forms, track customer ratings with IP/device telemetry, and export Excel / PDF reports.',
    tabDashboard: 'Dashboard',
    tabForms: 'QR Forms',
    tabReports: 'Reports & Logs',
    tabSettings: 'Settings & Logo',
    totalForms: 'Total Forms',
    activeForms: 'Active Forms',
    inactiveForms: 'Inactive Forms',
    totalQrs: 'Total QR Codes',
    totalResponses: 'Total Responses',
    avgRating: 'Average Rating',
    fiveStar: '5-Star Responses',
    oneStar: '1-Star Responses',
    createForm: 'Create New Feedback Form',
    formTitlePlaceholder: 'Enter form title (e.g. Customer Service Desk)',
    createBtn: 'Create Form & QR',
    noLogoNotice: 'No organization logo uploaded yet. Standard QR codes are generated until a logo is uploaded.',
    saveSettings: 'Save Settings',
    exportExcel: 'Export Excel (.xlsx)',
    exportPdf: 'Export PDF',
    printView: 'Print'
  }
};

export function FeedbackAdminPage() {
  const { showToast } = useToast();
  const [lang, setLang] = useState(() => (localStorage.getItem('rbpssk_lang') === 'en' ? 'en' : 'mr'));
  const [activeTab, setActiveTab] = useState('dashboard');

  const [dashboard, setDashboard] = useState(null);
  const [recentFeedback, setRecentFeedback] = useState([]);
  const [forms, setForms] = useState([]);
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingForm, setEditingForm] = useState(null);
  const [qrPreviewForm, setQrPreviewForm] = useState(null);
  const [qrStyle, setQrStyle] = useState('classic');

  // Reports state
  const [filters, setFilters] = useState({
    formId: 'all',
    startDate: '',
    endDate: '',
    rating: 'all',
    search: '',
    sortBy: 'submittedAt',
    sortDir: 'desc',
    page: 1
  });
  const [reportData, setReportData] = useState({ items: [], total: 0, page: 1, totalPages: 1 });
  const [noteModal, setNoteModal] = useState(null);

  // Settings state
  const [settings, setSettings] = useState({
    organizationName: '',
    defaultLanguage: 'mr',
    reportHeader: '',
    reportFooter: '',
    hasLogo: false,
    logoUrl: null
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const logoInputRef = useRef(null);

  // Chart refs
  const ratingChartRef = useRef(null);
  const sentimentChartRef = useRef(null);
  const dailyChartRef = useRef(null);
  const formChartRef = useRef(null);
  const chartInstances = useRef([]);

  useEffect(() => {
    const onLang = (e) => setLang(e.detail === 'en' ? 'en' : 'mr');
    window.addEventListener('rbpssk:lang', onLang);
    return () => window.removeEventListener('rbpssk:lang', onLang);
  }, []);

  const t = UI_TEXT[lang] || UI_TEXT.mr;

  const loadDashboard = async () => {
    try {
      const [data, recent] = await Promise.all([
        api.get('/api/feedback/dashboard'),
        api.get('/api/feedback/reports/responses?limit=5&page=1')
      ]);
      setDashboard(data);
      setRecentFeedback(recent.items || []);
    } catch {}
  };

  const loadForms = async () => {
    try {
      const data = await api.get('/api/feedback/forms');
      setForms(data.forms || []);
    } catch {}
  };

  const loadSettings = async () => {
    try {
      const data = await api.get('/api/feedback/settings');
      setSettings(data);
    } catch {}
  };

  const loadReports = async (customFilters = filters) => {
    try {
      const params = new URLSearchParams({
        formId: customFilters.formId,
        startDate: customFilters.startDate,
        endDate: customFilters.endDate,
        rating: customFilters.rating,
        search: customFilters.search,
        sortBy: customFilters.sortBy,
        sortDir: customFilters.sortDir,
        page: String(customFilters.page),
        limit: '15'
      });
      const data = await api.get(`/api/feedback/reports/responses?${params.toString()}`);
      setReportData(data);
    } catch {}
  };

  useEffect(() => {
    loadDashboard();
    loadForms();
    loadSettings();
  }, []);

  useEffect(() => {
    if (activeTab === 'reports') loadReports();
    if (activeTab === 'dashboard') loadDashboard();
    if (activeTab === 'forms') loadForms();
  }, [activeTab]);

  // Render Chart.js graphs when dashboard data updates
  useEffect(() => {
    if (activeTab !== 'dashboard' || !dashboard?.charts) return;
    chartInstances.current.forEach((c) => c.destroy());
    chartInstances.current = [];

    const { ratingDistribution, sentimentSplit, dailyTrend, formComparison } = dashboard.charts;

    if (ratingChartRef.current) {
      chartInstances.current.push(
        new Chart(ratingChartRef.current, {
          type: 'bar',
          data: {
            labels: ['1★', '2★', '3★', '4★', '5★'],
            datasets: [{
              label: 'Responses',
              data: [1, 2, 3, 4, 5].map((n) => ratingDistribution[n] || 0),
              backgroundColor: ['#ef4444', '#f97316', '#eab308', '#22c55e', '#16a34a'],
              borderRadius: 8
            }]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
        })
      );
    }

    if (sentimentChartRef.current) {
      chartInstances.current.push(
        new Chart(sentimentChartRef.current, {
          type: 'doughnut',
          data: {
            labels: ['Positive (4-5★)', 'Neutral (3★)', 'Negative (1-2★)'],
            datasets: [{
              data: [sentimentSplit.positive, sentimentSplit.neutral, sentimentSplit.negative],
              backgroundColor: ['#16a34a', '#eab308', '#ef4444']
            }]
          },
          options: { responsive: true, maintainAspectRatio: false }
        })
      );
    }

    if (dailyChartRef.current) {
      chartInstances.current.push(
        new Chart(dailyChartRef.current, {
          type: 'line',
          data: {
            labels: dailyTrend.map((d) => d.date),
            datasets: [{
              label: 'Daily Submissions',
              data: dailyTrend.map((d) => d.count),
              borderColor: '#ea580c',
              backgroundColor: 'rgba(234, 88, 12, 0.12)',
              fill: true,
              tension: 0.3
            }]
          },
          options: { responsive: true, maintainAspectRatio: false }
        })
      );
    }

    if (formChartRef.current) {
      chartInstances.current.push(
        new Chart(formChartRef.current, {
          type: 'bar',
          data: {
            labels: formComparison.map((f) => f.title),
            datasets: [{
              label: 'Responses per Form',
              data: formComparison.map((f) => f.count),
              backgroundColor: '#ea580c',
              borderRadius: 8
            }]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
        })
      );
    }

    return () => {
      chartInstances.current.forEach((c) => c.destroy());
      chartInstances.current = [];
    };
  }, [activeTab, dashboard]);

  const handleCreateForm = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      await api.post('/api/feedback/forms', { title: newTitle.trim() });
      setNewTitle('');
      showToast('Feedback form & QR code created!', 'success');
      loadForms();
      loadDashboard();
    } catch (err) {
      showToast(err.message || 'Failed to create form', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateTitle = async (e) => {
    e.preventDefault();
    if (!editingForm?.title?.trim()) return;
    try {
      await api.put(`/api/feedback/forms/${editingForm._id}`, { title: editingForm.title.trim() });
      setEditingForm(null);
      showToast('Form title updated (QR URL unchanged).', 'success');
      loadForms();
    } catch (err) {
      showToast(err.message || 'Failed to update', 'error');
    }
  };

  const handleToggleStatus = async (form) => {
    const nextStatus = form.status === 'active' ? 'inactive' : 'active';
    try {
      await api.patch(`/api/feedback/forms/${form._id}/status`, { status: nextStatus });
      showToast(`Form marked ${nextStatus}.`, 'success');
      loadForms();
      loadDashboard();
    } catch (err) {
      showToast(err.message || 'Failed to update status', 'error');
    }
  };

  const handleDeleteForm = async (form) => {
    if (!window.confirm(`Delete "${form.title}"? Historical responses will be preserved.`)) return;
    try {
      await api.delete(`/api/feedback/forms/${form._id}`);
      showToast('Form deleted.', 'success');
      loadForms();
      loadDashboard();
    } catch (err) {
      showToast(err.message || 'Failed to delete form', 'error');
    }
  };

  const handleExport = (type) => {
    const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
    const params = new URLSearchParams({
      formId: filters.formId,
      startDate: filters.startDate,
      endDate: filters.endDate,
      rating: filters.rating,
      search: filters.search,
      sortBy: filters.sortBy,
      sortDir: filters.sortDir
    });
    window.open(`${apiBase}/api/feedback/reports/export/${type}?${params.toString()}`, '_blank');
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('logo', file);
    try {
      await api.post('/api/feedback/settings/logo', fd);
      showToast('Logo uploaded and all active QR codes regenerated!', 'success');
      loadSettings();
    } catch (err) {
      showToast(err.message || 'Logo upload failed', 'error');
    } finally {
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleDeleteLogo = async () => {
    try {
      await api.delete('/api/feedback/settings/logo');
      showToast('Logo removed and QR codes updated.', 'success');
      loadSettings();
    } catch {}
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await api.put('/api/feedback/settings', settings);
      showToast('Settings saved!', 'success');
      loadSettings();
    } catch (err) {
      showToast(err.message || 'Failed to save settings', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const kpis = dashboard?.kpis || {};
  const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

  return (
    <div className="space-y-6">
      {/* Header + Tabs */}
      <div className="bg-white rounded-3xl p-[clamp(1.25rem,2.5vw,2rem)] border border-surface-200/80 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[clamp(1.25rem,2vw,1.625rem)] font-extrabold text-surface-900">
              {t.title}
            </h1>
            <p className="text-xs sm:text-sm text-surface-500 mt-1">{t.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setLang((p) => (p === 'mr' ? 'en' : 'mr'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-surface-200 bg-surface-50 hover:bg-surface-100 text-xs font-bold text-surface-700"
          >
            <Globe className="w-3.5 h-3.5 text-orange-600" />
            <span>{lang === 'mr' ? 'मराठी | EN' : 'EN | मराठी'}</span>
          </button>
        </div>

        {!settings.hasLogo && (
          <div className="mt-4 p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{t.noLogoNotice}</span>
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-surface-100 flex flex-wrap gap-2">
          {[
            { id: 'dashboard', label: t.tabDashboard, icon: BarChart3 },
            { id: 'forms', label: t.tabForms, icon: QrCode },
            { id: 'reports', label: t.tabReports, icon: FileSpreadsheet },
            { id: 'settings', label: t.tabSettings, icon: Settings }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                  active
                    ? 'bg-orange-600 text-white shadow-soft'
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

      {/* 1. COMPACT DASHBOARD TAB */}
      {activeTab === 'dashboard' && (
        <div className="space-y-4">
          {/* Compact 8-KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
            {[
              { label: t.totalForms, val: kpis.totalForms ?? 0, color: 'text-surface-900' },
              { label: t.activeForms, val: kpis.activeForms ?? 0, color: 'text-emerald-600' },
              { label: t.inactiveForms, val: kpis.inactiveForms ?? 0, color: 'text-rose-600' },
              { label: t.totalQrs, val: kpis.totalQrCodes ?? 0, color: 'text-orange-600' },
              { label: t.totalResponses, val: kpis.totalResponses ?? 0, color: 'text-indigo-600' },
              { label: t.avgRating, val: `${kpis.avgRating ?? 0} ★`, color: 'text-amber-600' },
              { label: t.fiveStar, val: kpis.fiveStarCount ?? 0, color: 'text-emerald-600' },
              { label: t.oneStar, val: kpis.oneStarCount ?? 0, color: 'text-rose-600' }
            ].map((k) => (
              <div key={k.label} className="bg-white rounded-2xl p-3.5 border border-surface-200/80 shadow-card">
                <p className="text-[11px] font-semibold text-surface-500 truncate">{k.label}</p>
                <p className={`text-xl font-extrabold mt-0.5 ${k.color}`}>{k.val}</p>
              </div>
            ))}
          </div>

          {/* Compact 4-Chart Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl p-4 border border-surface-200/80 shadow-card min-w-0">
              <h3 className="text-xs font-bold text-surface-900 mb-2">Rating Distribution (1–5★)</h3>
              <div className="relative w-full h-[11.5rem]"><canvas ref={ratingChartRef} /></div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-surface-200/80 shadow-card min-w-0">
              <h3 className="text-xs font-bold text-surface-900 mb-2">Sentiment Split</h3>
              <div className="relative w-full h-[11.5rem]"><canvas ref={sentimentChartRef} /></div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-surface-200/80 shadow-card min-w-0">
              <h3 className="text-xs font-bold text-surface-900 mb-2">Daily Trend</h3>
              <div className="relative w-full h-[11.5rem]"><canvas ref={dailyChartRef} /></div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-surface-200/80 shadow-card min-w-0">
              <h3 className="text-xs font-bold text-surface-900 mb-2">Form Comparison</h3>
              <div className="relative w-full h-[11.5rem]"><canvas ref={formChartRef} /></div>
            </div>
          </div>

          {/* Compact Recent Feedback Strip */}
          <div className="bg-white rounded-2xl p-4 border border-surface-200/80 shadow-card">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-bold text-surface-900">Recent Feedback</h3>
              <button type="button" onClick={() => setActiveTab('reports')} className="text-[11px] font-bold text-orange-600 hover:underline">
                View All →
              </button>
            </div>
            {recentFeedback.length === 0 ? (
              <p className="text-xs text-surface-400 py-2">No feedback received yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {recentFeedback.map((r) => (
                  <div key={r._id} className="p-3 rounded-xl bg-surface-50 border border-surface-200/80 text-xs space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-surface-900 truncate">{r.customerName}</span>
                      <span className="font-extrabold text-orange-600 shrink-0">{r.rating}★</span>
                    </div>
                    <p className="text-[11px] text-surface-500 truncate">{r.formTitle}</p>
                    {r.note && <p className="text-[11px] text-surface-600 truncate">{r.note}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. QR FORMS TAB */}
      {activeTab === 'forms' && (
        <div className="space-y-6">
          <form onSubmit={handleCreateForm} className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[16rem]">
              <label className="block text-xs font-bold text-surface-700 mb-1.5">{t.createForm}</label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={t.formTitlePlaceholder}
                className="w-full px-4 py-2.5 rounded-xl border border-surface-200 text-sm focus:outline-none focus:border-orange-500"
              />
            </div>
            <Button type="submit" loading={creating} icon={Plus}>{t.createBtn}</Button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl px-4 py-3 border border-surface-200/80 shadow-card">
            <span className="text-xs font-bold text-surface-700">QR Design Style:</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setQrStyle('classic')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  qrStyle === 'classic' ? 'bg-slate-900 text-white' : 'bg-surface-100 text-surface-600 hover:bg-surface-200'
                }`}
              >
                Classic QR
              </button>
              <button
                type="button"
                onClick={() => setQrStyle('sugarcane')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  qrStyle === 'sugarcane' ? 'bg-emerald-700 text-white' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                Sugarcane Artistic QR
              </button>
            </div>
          </div>

          <div className="auto-grid-portals gap-5">
            {forms.map((f) => (
              <div key={f._id} className="bg-white rounded-3xl p-5 border border-surface-200/80 shadow-card flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-surface-900 truncate">{f.title}</h3>
                    <p className="text-xs text-surface-500 font-mono truncate mt-0.5">{f.publicUrl}</p>
                    <div className="flex items-center gap-2 mt-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        f.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                      }`}>
                        {f.status.toUpperCase()}
                      </span>
                      <span className="text-xs font-semibold text-surface-500">{f.responseCount} responses</span>
                    </div>
                  </div>
                  {qrStyle === 'sugarcane' ? (
                    <div onClick={() => setQrPreviewForm(f)} className="w-20 h-20 shrink-0 cursor-pointer">
                      <SugarcaneQRCode
                        value={f.publicUrl}
                        logoSrc={`${apiBase}${settings.logoUrl || '/api/public/feedback/logo/image'}`}
                        size={80}
                        showExportButtons={false}
                      />
                    </div>
                  ) : (
                    <img
                      src={`${apiBase}/api/feedback/forms/${f._id}/qr?style=${qrStyle}&v=${settings.updatedAt || ''}`}
                      alt="QR"
                      className="w-20 h-20 rounded-xl border border-surface-200 shrink-0 cursor-pointer"
                      onClick={() => setQrPreviewForm(f)}
                    />
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-3 border-t border-surface-100">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(f.publicUrl);
                      showToast('Public link copied!', 'success');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-50 hover:bg-surface-100 text-xs font-semibold text-surface-700"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy Link
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrPreviewForm(f)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-50 hover:bg-surface-100 text-xs font-semibold text-surface-700"
                  >
                    <Eye className="w-3.5 h-3.5" /> Preview
                  </button>
                  <a
                    href={`${apiBase}/api/feedback/forms/${f._id}/qr/download?style=${qrStyle}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-50 hover:bg-surface-100 text-xs font-semibold text-surface-700"
                  >
                    <Download className="w-3.5 h-3.5" /> PNG
                  </a>
                  <a
                    href={`${apiBase}/api/feedback/forms/${f._id}/qr/pdf?style=${qrStyle}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-xs font-semibold text-orange-700"
                  >
                    <FileText className="w-3.5 h-3.5" /> Poster PDF
                  </a>
                  <button
                    type="button"
                    onClick={() => setEditingForm({ _id: f._id, title: f.title })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-50 hover:bg-surface-100 text-xs font-semibold text-surface-700"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(f)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-50 hover:bg-surface-100 text-xs font-semibold text-surface-700"
                  >
                    {f.status === 'active' ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteForm(f)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. REPORTS & TELEMETRY TAB */}
      {activeTab === 'reports' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-surface-900">Feedback Responses ({reportData.total})</h3>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => handleExport('excel')} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">
                <FileSpreadsheet className="w-3.5 h-3.5" /> {t.exportExcel}
              </button>
              <button type="button" onClick={() => handleExport('pdf')} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700">
                <FileText className="w-3.5 h-3.5" /> {t.exportPdf}
              </button>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-surface-200 text-xs font-semibold text-surface-700 hover:bg-surface-100">
                <Printer className="w-3.5 h-3.5" /> {t.printView}
              </button>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5">
            <select
              value={filters.formId}
              onChange={(e) => { const f = { ...filters, formId: e.target.value, page: 1 }; setFilters(f); loadReports(f); }}
              className="px-3 py-2 rounded-xl border border-surface-200 text-xs"
            >
              <option value="all">All Forms</option>
              {forms.map((f) => <option key={f._id} value={f._id}>{f.title}</option>)}
            </select>
            <input type="date" value={filters.startDate} onChange={(e) => { const f = { ...filters, startDate: e.target.value, page: 1 }; setFilters(f); loadReports(f); }} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <input type="date" value={filters.endDate} onChange={(e) => { const f = { ...filters, endDate: e.target.value, page: 1 }; setFilters(f); loadReports(f); }} className="px-3 py-2 rounded-xl border border-surface-200 text-xs" />
            <select
              value={filters.rating}
              onChange={(e) => { const f = { ...filters, rating: e.target.value, page: 1 }; setFilters(f); loadReports(f); }}
              className="px-3 py-2 rounded-xl border border-surface-200 text-xs"
            >
              <option value="all">All Ratings</option>
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-surface-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => { const f = { ...filters, search: e.target.value, page: 1 }; setFilters(f); loadReports(f); }}
                placeholder="Search name or mobile..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-surface-200 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                const reset = { formId: 'all', startDate: '', endDate: '', rating: 'all', search: '', sortBy: 'submittedAt', sortDir: 'desc', page: 1 };
                setFilters(reset);
                loadReports(reset);
              }}
              className="px-3 py-2 rounded-xl border border-surface-200 text-xs font-semibold text-surface-600 hover:bg-surface-100"
            >
              Clear Filters
            </button>
          </div>

          {/* Table */}
          <div className="w-full max-w-full max-h-[60vh] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-white z-10">
                <tr className="border-b border-surface-200 text-surface-500">
                  <th className="py-2.5 px-2">#</th>
                  <th className="py-2.5 px-2">Form</th>
                  <th className="py-2.5 px-2">Customer</th>
                  <th className="py-2.5 px-2">Mobile</th>
                  <th className="py-2.5 px-2">Rating</th>
                  <th className="py-2.5 px-2">Note</th>
                  <th className="py-2.5 px-2">IP Address</th>
                  <th className="py-2.5 px-2">Browser / Device</th>
                  <th className="py-2.5 px-2">Submitted</th>
                </tr>
              </thead>
              <tbody>
                {reportData.items.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-surface-400">No feedback responses found.</td>
                  </tr>
                ) : (
                  reportData.items.map((r, i) => (
                    <tr key={r._id} className="border-b border-surface-100 hover:bg-surface-50">
                      <td className="py-2.5 px-2">{(reportData.page - 1) * 15 + i + 1}</td>
                      <td className="py-2.5 px-2 font-semibold text-surface-900">{r.formTitle}</td>
                      <td className="py-2.5 px-2">{r.customerName}</td>
                      <td className="py-2.5 px-2 font-mono">{r.phoneNumber}</td>
                      <td className="py-2.5 px-2 font-bold text-orange-600">{r.rating} ★</td>
                      <td className="py-2.5 px-2 max-w-[12rem] truncate">
                        {r.note ? (
                          <button type="button" onClick={() => setNoteModal(r)} className="text-brand-600 hover:underline truncate max-w-full">
                            {r.note}
                          </button>
                        ) : '-'}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-surface-500">{r.meta?.ipAddress || '-'}</td>
                      <td className="py-2.5 px-2 text-surface-500">{r.meta?.browser} · {r.meta?.os} ({r.meta?.device})</td>
                      <td className="py-2.5 px-2 text-surface-500">{new Date(r.submittedAt).toLocaleString('en-IN')}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {reportData.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs">
              <span>Page {reportData.page} of {reportData.totalPages}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={reportData.page <= 1}
                  onClick={() => { const f = { ...filters, page: filters.page - 1 }; setFilters(f); loadReports(f); }}
                  className="px-3 py-1 rounded-lg border border-surface-200 disabled:opacity-50"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={reportData.page >= reportData.totalPages}
                  onClick={() => { const f = { ...filters, page: filters.page + 1 }; setFilters(f); loadReports(f); }}
                  className="px-3 py-1 rounded-lg border border-surface-200 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. SETTINGS & LOGO TAB */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSaveSettings} className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
            <h3 className="text-sm font-bold text-surface-900">Module &amp; Report Settings</h3>
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">Organization Name</label>
              <input
                type="text"
                value={settings.organizationName || ''}
                onChange={(e) => setSettings((p) => ({ ...p, organizationName: e.target.value }))}
                placeholder="e.g. Rajarambapu Patil Sahakari Sakhar Karkhana Ltd."
                className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">Default Public Form Language</label>
              <select
                value={settings.defaultLanguage || 'mr'}
                onChange={(e) => setSettings((p) => ({ ...p, defaultLanguage: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
              >
                <option value="mr">Marathi (मराठी) - Primary</option>
                <option value="en">English</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">PDF Report Header</label>
              <input
                type="text"
                value={settings.reportHeader || ''}
                onChange={(e) => setSettings((p) => ({ ...p, reportHeader: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">PDF Report Footer</label>
              <input
                type="text"
                value={settings.reportFooter || ''}
                onChange={(e) => setSettings((p) => ({ ...p, reportFooter: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs"
              />
            </div>
            <Button type="submit" loading={savingSettings} icon={CheckCircle2}>{t.saveSettings}</Button>
          </form>

          <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
            <h3 className="text-sm font-bold text-surface-900">Organization Logo (QR Center &amp; Reports)</h3>
            <p className="text-xs text-surface-500">
              Upload a PNG, JPG, or WebP logo (max 2MB). Updating the logo automatically regenerates all active QR codes while keeping URLs unchanged.
            </p>
            {settings.hasLogo && settings.logoUrl ? (
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-surface-50 border border-surface-200">
                <img src={`${apiBase}${settings.logoUrl}?t=${Date.now()}`} alt="Org Logo" className="w-20 h-20 object-contain rounded-xl bg-white border border-surface-200 p-1" />
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold text-surface-500">
                    {settings.isCustomLogo ? 'Custom Uploaded Logo' : 'Default RBPSSK Logo (Active)'}
                  </p>
                  <button type="button" onClick={() => logoInputRef.current?.click()} className="px-3 py-1.5 rounded-xl bg-orange-600 text-white text-xs font-semibold block">
                    {settings.isCustomLogo ? 'Replace Logo' : 'Upload Custom Logo'}
                  </button>
                  {settings.isCustomLogo && (
                    <button type="button" onClick={handleDeleteLogo} className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold block">
                      Revert to Default Logo
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="w-full py-8 rounded-2xl border-2 border-dashed border-surface-300 hover:border-orange-400 text-xs font-semibold text-surface-600 flex flex-col items-center gap-2"
              >
                <Upload className="w-6 h-6 text-orange-600" />
                <span>Click to Upload Organization Logo</span>
              </button>
            )}
            <input ref={logoInputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoUpload} className="hidden" />
          </div>
        </div>
      )}

      {/* QR Preview Modal */}
      {qrPreviewForm && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 max-w-[min(100%,24rem)] w-full max-h-[90vh] overflow-y-auto space-y-4 text-center relative my-auto">
            <button type="button" onClick={() => setQrPreviewForm(null)} className="absolute right-4 top-4 p-1 rounded-lg hover:bg-surface-100">
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-base font-bold text-surface-900 pr-6">{qrPreviewForm.title}</h3>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setQrStyle('classic')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${qrStyle === 'classic' ? 'bg-slate-900 text-white' : 'bg-surface-100 text-surface-600'}`}
              >
                Classic
              </button>
              <button
                type="button"
                onClick={() => setQrStyle('sugarcane')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${qrStyle === 'sugarcane' ? 'bg-emerald-700 text-white' : 'bg-emerald-50 text-emerald-700'}`}
              >
                Sugarcane
              </button>
            </div>
            {qrStyle === 'sugarcane' ? (
              <>
                <SugarcaneQRCode
                  value={qrPreviewForm.publicUrl}
                  logoSrc={`${apiBase}${settings.logoUrl || '/api/public/feedback/logo/image'}`}
                  size={280}
                  fileNamePrefix={`qr-sugarcane-${qrPreviewForm.hexToken}`}
                  className="w-full"
                />
                <p className="text-xs font-mono text-surface-500 break-all">{qrPreviewForm.publicUrl}</p>
              </>
            ) : (
              <>
                <img
                  src={`${apiBase}/api/feedback/forms/${qrPreviewForm._id}/qr?style=${qrStyle}&v=${Date.now()}`}
                  alt="QR Preview"
                  className="w-[min(100%,15rem)] h-auto aspect-square mx-auto rounded-2xl border border-surface-200"
                />
                <p className="text-xs font-mono text-surface-500 break-all">{qrPreviewForm.publicUrl}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <a href={`${apiBase}/api/feedback/forms/${qrPreviewForm._id}/qr/download?style=${qrStyle}`} className="px-4 py-2 rounded-xl bg-surface-900 text-white text-xs font-semibold">
                    Download PNG
                  </a>
                  <a href={`${apiBase}/api/feedback/forms/${qrPreviewForm._id}/qr/pdf?style=${qrStyle}`} className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold">
                    Poster PDF
                  </a>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Edit Title Modal */}
      {editingForm && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleUpdateTitle} className="bg-white rounded-3xl p-6 max-w-[min(100%,28rem)] w-full max-h-[90vh] overflow-y-auto space-y-4 my-auto">
            <h3 className="text-base font-bold text-surface-900">Edit Form Title</h3>
            <input
              type="text"
              required
              value={editingForm.title}
              onChange={(e) => setEditingForm((p) => ({ ...p, title: e.target.value }))}
              className="w-full px-4 py-2.5 rounded-xl border border-surface-200 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingForm(null)} className="px-4 py-2 rounded-xl border border-surface-200 text-xs font-semibold">Cancel</button>
              <Button type="submit" size="sm">Save Title</Button>
            </div>
          </form>
        </div>
      )}

      {/* Full Comment Modal */}
      {noteModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 max-w-[min(100%,28rem)] w-full max-h-[90vh] overflow-y-auto space-y-3 my-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-surface-900">{noteModal.customerName} ({noteModal.rating} ★)</h3>
              <button type="button" onClick={() => setNoteModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-surface-700 whitespace-pre-wrap">{noteModal.note}</p>
            <p className="text-[11px] text-surface-400">{noteModal.meta?.ipAddress} · {noteModal.meta?.browser} · {noteModal.meta?.os}</p>
          </div>
        </div>
      )}
    </div>
  );
}
