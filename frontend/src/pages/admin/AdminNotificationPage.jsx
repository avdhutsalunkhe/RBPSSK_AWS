import React, { useState, useEffect } from 'react';
import {
  Mail,
  Send,
  CheckCircle2,
  AlertCircle,
  Clock,
  Settings,
  RefreshCw,
  Eye,
  Users,
  Server,
  Calendar,
  AlertTriangle,
  FileText,
  UserPlus,
  Trash2,
  Edit2,
  ExternalLink
} from 'lucide-react';
import { StatCard } from '../../components/common/StatCard';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Table } from '../../components/common/Table';
import { Badge } from '../../components/common/Badge';
import { GmailRecipientInput } from '../../components/common/GmailRecipientInput';
import { crushingService } from '../../services/crushingService';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

const REPORT_DATA_SECTIONS = [
  { key: 'crushing', label: 'Sugarcane Crushing', unit: 'MT', accent: 'emerald' },
  { key: 'sugar', label: 'Sugar Production', unit: 'Bags', accent: 'teal' },
  { key: 'cogeneration', label: 'Cogeneration (Electricity)', unit: 'kWh / MWh', accent: 'sky' },
  { key: 'distillery_ena', label: 'Distillery — ENA', unit: 'BL / KL', accent: 'indigo' },
  { key: 'distillery_ethanol', label: 'Distillery — Ethanol', unit: 'BL / KL', accent: 'purple' }
];

const DEFAULT_SECTIONS_MAP = {
  crushing: true,
  sugar: true,
  cogeneration: true,
  distillery_ena: true,
  distillery_ethanol: true
};

function getISTTodayStr() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function getISTYesterdayStr() {
  const today = getISTTodayStr();
  const [y, m, d] = today.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

export function AdminNotificationPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('settings'); // 'settings' | 'logs' | 'preview'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingManual, setSendingManual] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);

  // Settings State
  const [settings, setSettings] = useState({
    daily_email_enabled: true,
    daily_email_time: '08:00',
    timezone: 'Asia/Kolkata',
    factory_name: 'Rajarambapu Patil Sahakari Sakhar Karkhana Ltd.',
    factory_short_name: 'RBPSSK Ltd.',
    factory_tagline: 'Excellence in Sugar Manufacturing, Co-generation & Clean Energy',
    factory_address: 'Rajaramnagar, Post: Sakharale, Tal: Walwa, Dist: Sangli, Maharashtra - 415414',
    contact_email: 'production@rbpssk.com',
    contact_phone: '+91 2342 220141',
    recipients: [],
    email_report_sections: { ...DEFAULT_SECTIONS_MAP },
    require_all_enabled_sections: false,
    smtp: {
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      user: '',
      isPasswordConfigured: false,
      from: ''
    }
  });

  // Delivery Logs State
  const [logs, setLogs] = useState([]);
  const [logsPage, setLogsPage] = useState(1);
  const [logsTotalPages, setLogsTotalPages] = useState(1);
  const [logsTotalCount, setLogsTotalCount] = useState(0);
  const [logsStatusFilter, setLogsStatusFilter] = useState('');

  // Confirmation Modals
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewDate, setPreviewDate] = useState('');

  // Recipient Modal State (Add & Edit)
  const [recipientModalOpen, setRecipientModalOpen] = useState(false);
  const [editingRecipientIndex, setEditingRecipientIndex] = useState(null); // null = Add, number = Edit
  const [recipientFormName, setRecipientFormName] = useState('');
  const [recipientFormEmail, setRecipientFormEmail] = useState('');
  const [recipientFormEnabled, setRecipientFormEnabled] = useState(true);
  const [recipientSaving, setRecipientSaving] = useState(false);
  const [portalUsers, setPortalUsers] = useState([]);

  // Gmail-style Manual Dispatch Recipients State (Receiver is not fixed/decided in advance)
  const [manualRecipients, setManualRecipients] = useState([]);

  // Dynamic Manual Dispatch State (IST T-1 default)
  const todayStr = getISTTodayStr();
  const yesterdayStr = getISTYesterdayStr();

  const [latestDataDate, setLatestDataDate] = useState('');
  const [manualDateType, setManualDateType] = useState('yesterday'); // 'latest' | 'yesterday' | 'today' | 'custom'
  const [manualCustomDate, setManualCustomDate] = useState(yesterdayStr);
  const [manualCustomSubject, setManualCustomSubject] = useState('');
  const [manualSendToAllSubscribers, setManualSendToAllSubscribers] = useState(false);
  const [dataStatus, setDataStatus] = useState(null);
  const [checkingDataStatus, setCheckingDataStatus] = useState(false);

  const resolvedManualDate = manualDateType === 'custom'
    ? manualCustomDate
    : (manualDateType === 'latest' ? (latestDataDate || yesterdayStr) : (manualDateType === 'today' ? todayStr : yesterdayStr));

  const enabledSectionsCsv = Object.entries(settings.email_report_sections || DEFAULT_SECTIONS_MAP)
    .filter(([, v]) => Boolean(v))
    .map(([k]) => k)
    .join(',');

  // Load Settings and Logs
  const loadSettings = async () => {
    try {
      const res = await crushingService.getEmailSettings();
      if (res) {
        setSettings(prev => ({
          ...prev,
          ...res,
          email_report_sections: { ...DEFAULT_SECTIONS_MAP, ...(res.email_report_sections || {}) },
          require_all_enabled_sections: Boolean(res.require_all_enabled_sections),
          smtp: { ...prev.smtp, ...(res.smtp || {}) },
          recipients: res.recipients || []
        }));
      }
      try {
        const summary = await crushingService.getSummary();
        if (summary?.dailyDate) {
          setLatestDataDate(summary.dailyDate);
        }
      } catch (e) {}
    } catch (err) {
      showToast('Failed to load email notification settings', 'error');
    }
  };

  const loadDataStatus = async (dateVal = resolvedManualDate, sectionsObj = settings.email_report_sections, requireAll = settings.require_all_enabled_sections) => {
    setCheckingDataStatus(true);
    try {
      const csv = Object.entries(sectionsObj || DEFAULT_SECTIONS_MAP)
        .filter(([, v]) => Boolean(v))
        .map(([k]) => k)
        .join(',');
      const res = await crushingService.getEmailDataStatus({
        date: dateVal || yesterdayStr,
        sections: csv,
        requireAll: String(Boolean(requireAll))
      });
      setDataStatus(res);
    } catch (e) {
      setDataStatus(null);
    } finally {
      setCheckingDataStatus(false);
    }
  };

  const loadLogs = async () => {
    try {
      const res = await crushingService.getEmailLogs({
        page: logsPage,
        limit: 15,
        status: logsStatusFilter || undefined
      });
      setLogs(res?.logs || []);
      setLogsTotalPages(res?.totalPages || 1);
      setLogsTotalCount(res?.totalLogs || 0);
    } catch (err) {
      showToast('Failed to load email delivery logs', 'error');
    }
  };

  const loadPreview = async (date = '') => {
    setPreviewLoading(true);
    try {
      const url = crushingService.getEmailPreviewUrl({
        date: date || undefined,
        sections: enabledSectionsCsv
      });
      const response = await fetch(url);
      const text = await response.text();
      setPreviewHtml(text);
    } catch (err) {
      showToast('Failed to load email HTML preview', 'error');
    } finally {
      setPreviewLoading(false);
    }
  };

  const loadPortalUsers = async () => {
    try {
      const data = await api.get('/api/admin/users');
      const list = Array.isArray(data) ? data : (data?.users || []);
      setPortalUsers(list.filter(u => u.isActive !== false));
    } catch (e) {
      // Non-critical background fetch
    }
  };

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await Promise.all([loadSettings(), loadLogs(), loadPortalUsers()]);
      setLoading(false);
    };
    init();
  }, []);

  useEffect(() => {
    loadLogs();
  }, [logsPage, logsStatusFilter]);

  useEffect(() => {
    if (activeTab === 'preview') {
      loadPreview(previewDate);
    }
  }, [activeTab, enabledSectionsCsv]);

  useEffect(() => {
    loadDataStatus(resolvedManualDate, settings.email_report_sections, settings.require_all_enabled_sections);
  }, [resolvedManualDate, settings.email_report_sections, settings.require_all_enabled_sections]);

  // Toggle which production data streams are included in emails (with auto-save)
  const handleToggleReportSection = async (key) => {
    const current = settings.email_report_sections || DEFAULT_SECTIONS_MAP;
    const nextSections = { ...current, [key]: !current[key] };
    setSettings(prev => ({ ...prev, email_report_sections: nextSections }));
    try {
      await crushingService.updateEmailSettings({
        email_report_sections: nextSections
      });
      const label = REPORT_DATA_SECTIONS.find(s => s.key === key)?.label || key;
      showToast(`${label} ${nextSections[key] ? 'enabled' : 'disabled'} for email reports.`, 'info');
    } catch (err) {
      showToast('Toggle updated locally. Click Save Configuration to persist.', 'warning');
    }
  };

  const handleToggleRequireAllSections = async (checked) => {
    setSettings(prev => ({ ...prev, require_all_enabled_sections: checked }));
    try {
      await crushingService.updateEmailSettings({
        require_all_enabled_sections: checked
      });
      showToast(
        checked
          ? 'Strict Data Guard enabled: Mail sends ONLY when all toggled streams have data.'
          : 'Standard Data Guard: Mail blocks if zero enabled streams have data.',
        'info'
      );
    } catch (e) {}
  };

  // Handle Schedule Active Toggle with Instant Auto-Save
  const handleToggleDailyEmail = async (enabled) => {
    setSettings(prev => ({ ...prev, daily_email_enabled: enabled }));
    try {
      await crushingService.updateEmailSettings({
        daily_email_enabled: enabled,
        daily_email_time: settings.daily_email_time
      });
      showToast(
        enabled
          ? `Automated daily email is now ACTIVE (Scheduled for ${settings.daily_email_time || '08:00'} IST)`
          : 'Automated daily email schedule has been DISABLED',
        'success'
      );
    } catch (err) {
      showToast('Toggle updated in view. Click "Save Configuration" to persist.', 'info');
    }
  };

  // Handle Save Settings
  const handleSaveSettings = async (e) => {
    e?.preventDefault();
    setSaving(true);
    try {
      await crushingService.updateEmailSettings({
        daily_email_enabled: settings.daily_email_enabled,
        daily_email_time: settings.daily_email_time,
        timezone: settings.timezone,
        factory_name: settings.factory_name,
        factory_short_name: settings.factory_short_name,
        factory_tagline: settings.factory_tagline,
        system_branding: settings.system_branding,
        factory_address: settings.factory_address,
        contact_email: settings.contact_email,
        contact_phone: settings.contact_phone,
        recipients: settings.recipients,
        email_report_sections: settings.email_report_sections,
        require_all_enabled_sections: settings.require_all_enabled_sections
      });
      showToast('Notification settings updated successfully', 'success');
      loadSettings();
    } catch (err) {
      showToast(err.message || 'Failed to update settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Handle SMTP Connection Test
  const handleTestSmtp = async () => {
    setTestingSmtp(true);
    try {
      const res = await crushingService.testSmtp();
      if (res.success) {
        showToast(res.message || 'SMTP Server verified successfully!', 'success');
      } else {
        showToast(res.message || 'SMTP Connection test failed', 'error');
      }
    } catch (err) {
      showToast('Unable to test SMTP connection. ' + err.message, 'error');
    } finally {
      setTestingSmtp(false);
    }
  };

  // Handle Manual Send Crushing Report at Any Time
  const handleSendManualReport = async () => {
    if (manualRecipients.length === 0 && !manualSendToAllSubscribers) {
      showToast('Receiver is not decided. Please enter at least one receiver email address, or check "Also send to all saved subscribers".', 'warning', 6000);
      return;
    }

    setConfirmSendOpen(false);
    showToast('Generating and sending crushing report...', 'info', 4000);
    setSendingManual(true);

    try {
      const payload = {
        forceResend: true,
        targetDate: resolvedManualDate,
        sendToAllSubscribers: manualSendToAllSubscribers,
        customSubject: manualCustomSubject?.trim() || undefined,
        reportSections: settings.email_report_sections,
        requireAllEnabled: settings.require_all_enabled_sections
      };
      if (manualRecipients.length > 0) {
        payload.recipientEmails = manualRecipients;
        payload.recipientEmail = manualRecipients.join(', ');
      }

      const res = await crushingService.sendManualEmail(payload);
      if (res.success) {
        const destMsg = manualRecipients.length > 0
          ? `Crushing report successfully delivered to ${manualRecipients.length} receiver(s): ${manualRecipients.join(', ')}`
          : 'Crushing report successfully delivered to all registered subscribers.';
        showToast(destMsg, 'success', 6000);
        loadLogs();
      } else {
        showToast(res.message || 'Report dispatch completed with warnings', 'warning');
      }
    } catch (err) {
      showToast('Unable to send the report: ' + (err.message || err), 'error', 6000);
    } finally {
      setSendingManual(false);
    }
  };

  // Recipient Management Handlers
  const handleOpenAddRecipient = () => {
    setEditingRecipientIndex(null);
    setRecipientFormName('');
    setRecipientFormEmail('');
    setRecipientFormEnabled(true);
    setRecipientModalOpen(true);
  };

  const handleOpenEditRecipient = (index) => {
    const target = settings.recipients[index];
    if (!target) return;
    setEditingRecipientIndex(index);
    setRecipientFormName(target.name || '');
    setRecipientFormEmail(target.email || '');
    setRecipientFormEnabled(target.enabled !== false && target.active !== false);
    setRecipientModalOpen(true);
  };

  const handleSaveRecipientModal = async (e) => {
    e?.preventDefault();
    if (!recipientFormEmail || !recipientFormEmail.includes('@')) {
      showToast('Please enter a valid recipient email address', 'error');
      return;
    }

    const cleanEmail = recipientFormEmail.trim().toLowerCase();
    const cleanName = recipientFormName.trim() || cleanEmail.split('@')[0];
    setRecipientSaving(true);

    try {
      let updated;
      if (editingRecipientIndex !== null && editingRecipientIndex >= 0) {
        // Edit existing recipient
        updated = [...settings.recipients];
        updated[editingRecipientIndex] = {
          ...updated[editingRecipientIndex],
          name: cleanName,
          email: cleanEmail,
          enabled: recipientFormEnabled,
          active: recipientFormEnabled,
          receive_daily_crushing: recipientFormEnabled
        };
      } else {
        // Add new recipient
        const newRec = {
          userId: `ext-${Date.now()}`,
          name: cleanName,
          email: cleanEmail,
          role: 'subscriber',
          enabled: recipientFormEnabled,
          active: recipientFormEnabled,
          receive_daily_crushing: recipientFormEnabled
        };
        updated = [...settings.recipients, newRec];
      }

      setSettings(prev => ({ ...prev, recipients: updated }));

      // Immediately persist to MongoDB so changes are never lost
      await crushingService.updateEmailSettings({ recipients: updated });
      showToast(
        editingRecipientIndex !== null
          ? `Recipient updated successfully (${cleanEmail})`
          : `Added recipient and saved to database (${cleanEmail})`,
        'success'
      );
      setRecipientModalOpen(false);
    } catch (err) {
      showToast('Failed to save recipient to database: ' + (err.message || err), 'error');
    } finally {
      setRecipientSaving(false);
    }
  };

  const handleToggleRecipient = async (index) => {
    const updated = [...settings.recipients];
    const isCurrentlyEnabled = updated[index].enabled !== false && updated[index].active !== false;
    const nextStatus = !isCurrentlyEnabled;

    updated[index] = {
      ...updated[index],
      enabled: nextStatus,
      active: nextStatus,
      receive_daily_crushing: nextStatus
    };
    setSettings(prev => ({ ...prev, recipients: updated }));

    try {
      await crushingService.updateEmailSettings({ recipients: updated });
      showToast(`Recipient "${updated[index].name || updated[index].email}" is now ${nextStatus ? 'Enabled' : 'Paused'}`, 'success');
    } catch (err) {
      showToast('Status updated in view. Click "Save Configuration" to persist.', 'info');
    }
  };

  const handleDeleteRecipient = async (index) => {
    const target = settings.recipients[index];
    const updated = settings.recipients.filter((_, idx) => idx !== index);
    setSettings(prev => ({ ...prev, recipients: updated }));

    try {
      await crushingService.updateEmailSettings({ recipients: updated });
      showToast(`Removed recipient "${target?.name || target?.email}"`, 'success');
    } catch (err) {
      showToast('Recipient removed from view. Click "Save Configuration" to persist.', 'info');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Actions */}
      <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl border border-emerald-700/50 relative overflow-hidden">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-700/60 text-emerald-200 border border-emerald-500/30 text-[11px] font-bold uppercase tracking-wider w-fit">
              <Mail className="w-3.5 h-3.5" />
              Automated SMTP Email Dispatch System
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Daily Sugarcane Crushing Email Notification
            </h2>
            <p className="text-emerald-100/90 text-sm max-w-2xl">
              Zero hardcoded figures. Dynamically calculates previous day unit-wise production, installed capacities, contribution percentages, and dispatches responsive emails via SMTP.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              onClick={() => {
                setActiveTab('preview');
                loadPreview(previewDate);
              }}
              className="bg-white/10 hover:bg-white/20 text-white border-white/20 text-xs font-semibold"
            >
              <Eye className="w-4 h-4 mr-1.5" />
              Live HTML Preview
            </Button>
            <Button
              variant="primary"
              onClick={() => setConfirmSendOpen(true)}
              disabled={sendingManual}
              className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs shadow-lg"
            >
              {sendingManual ? (
                <>
                  <RefreshCw className="w-4 h-4 mr-1.5 animate-spin" />
                  Sending Report...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 mr-1.5" />
                  Send Mail Manually (Any Time)
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="mt-8 pt-5 border-t border-emerald-700/40 flex items-center gap-3">
          <button
            onClick={() => setActiveTab('settings')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'settings'
                ? 'bg-white text-emerald-950 shadow-md'
                : 'text-emerald-200 hover:bg-emerald-700/50'
            }`}
          >
            <Settings className="w-3.5 h-3.5 inline mr-1.5" />
            Configuration & Preferences
          </button>
          <button
            onClick={() => setActiveTab('logs')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'logs'
                ? 'bg-white text-emerald-950 shadow-md'
                : 'text-emerald-200 hover:bg-emerald-700/50'
            }`}
          >
            <FileText className="w-3.5 h-3.5 inline mr-1.5" />
            Delivery History Logs ({logsTotalCount})
          </button>
          <button
            onClick={() => setActiveTab('preview')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'preview'
                ? 'bg-white text-emerald-950 shadow-md'
                : 'text-emerald-200 hover:bg-emerald-700/50'
            }`}
          >
            <Eye className="w-3.5 h-3.5 inline mr-1.5" />
            Template Visualizer
          </button>
        </div>
      </div>

      {/* TAB 1: CONFIGURATION & PREFERENCES */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Manual Dispatch & Schedule Config */}
          <div className="lg:col-span-2 space-y-6">

            {/* PRIMARY ON-DEMAND DISPATCH PANEL (SEND AT ANY TIME) */}
            <div className="bg-gradient-to-br from-emerald-50 via-teal-50/40 to-white rounded-3xl p-6 sm:p-8 border-2 border-emerald-500/40 shadow-sm space-y-5 relative overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-200/60">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                    <Send className="w-3 h-3" />
                    Manual Dispatch &bull; Any Time
                  </div>
                  <h3 className="text-lg font-bold text-surface-900 flex items-center gap-2">
                    Send Crushing Report Manually
                  </h3>
                  <p className="text-xs text-surface-600">
                    Receiver is not fixed in advance. Enter any receiver email(s) below and dispatch verified production figures at any time.
                  </p>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const d = manualDateType === 'custom' ? manualCustomDate : (manualDateType === 'latest' ? (latestDataDate || yesterdayStr) : (manualDateType === 'today' ? todayStr : yesterdayStr));
                    setPreviewDate(d);
                    setActiveTab('preview');
                    loadPreview(d);
                  }}
                  className="text-xs font-semibold self-start sm:self-auto bg-white hover:bg-emerald-50 border-emerald-300 text-emerald-800"
                >
                  <Eye className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                  Preview Email HTML
                </Button>
              </div>

              {/* Receiver Email Input (Dynamic, undecided receiver) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-surface-800 uppercase tracking-wider">
                    Receiver Email IDs (Enter on the fly) *
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-emerald-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={manualSendToAllSubscribers}
                      onChange={(e) => setManualSendToAllSubscribers(e.target.checked)}
                      className="rounded border-surface-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Also include all saved subscribers ({settings.recipients.filter(r => r.enabled !== false).length})</span>
                  </label>
                </div>
                <GmailRecipientInput
                  recipients={manualRecipients}
                  onChange={setManualRecipients}
                  placeholder="Type receiver email (e.g. director@rbpssk.com, operations@rbpssk.com)..."
                />
              </div>

              {/* Reporting Date Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-bold text-surface-800 uppercase tracking-wider mb-2">
                    Report Target Date
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {latestDataDate && (
                      <button
                        type="button"
                        onClick={() => setManualDateType('latest')}
                        className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex-1 text-center border ${
                          manualDateType === 'latest'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                        }`}
                      >
                        ⚡ Latest Data ({latestDataDate})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setManualDateType('yesterday')}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex-1 text-center border ${
                        manualDateType === 'yesterday'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-white text-surface-700 border-surface-200 hover:bg-surface-50'
                      }`}
                    >
                      Yesterday ({yesterdayStr})
                    </button>
                    <button
                      type="button"
                      onClick={() => setManualDateType('today')}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex-1 text-center border ${
                        manualDateType === 'today'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-white text-surface-700 border-surface-200 hover:bg-surface-50'
                      }`}
                    >
                      Today ({todayStr})
                    </button>
                    <button
                      type="button"
                      onClick={() => setManualDateType('custom')}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition-all text-center border ${
                        manualDateType === 'custom'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-white text-surface-700 border-surface-200 hover:bg-surface-50'
                      }`}
                    >
                      Custom Date
                    </button>
                  </div>

                  {manualDateType === 'custom' && (
                    <div className="mt-2.5">
                      <input
                        type="date"
                        value={manualCustomDate}
                        onChange={(e) => setManualCustomDate(e.target.value)}
                        className="w-full px-3 py-2 border border-surface-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-surface-800 uppercase tracking-wider mb-2">
                    Custom Subject (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder={`Sugarcane Crushing Report – ${settings.factory_name || 'RBPSSK'} – ${manualDateType === 'custom' ? manualCustomDate : (manualDateType === 'today' ? todayStr : yesterdayStr)}`}
                    value={manualCustomSubject}
                    onChange={(e) => setManualCustomSubject(e.target.value)}
                    className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                  />
                  <p className="text-[11px] text-surface-400 mt-1">Leave empty to use dynamic subject line</p>
                </div>
              </div>

              {/* Report Data Sections Toggle Selector (Choose Which Production Data to Send) */}
              <div className="p-4 rounded-2xl bg-white/90 border border-emerald-200/80 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-bold text-surface-900 uppercase tracking-wider">
                      Select Data Streams to Include in Email
                    </label>
                    <p className="text-[11px] text-surface-500">
                      Toggle ON/OFF which divisions are included (e.g., Crushing, Sugar, Ethanol). If data is not filled for the target date, email will NOT be sent.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const allOn = { ...DEFAULT_SECTIONS_MAP };
                        setSettings(prev => ({ ...prev, email_report_sections: allOn }));
                        crushingService.updateEmailSettings({ email_report_sections: allOn }).catch(() => {});
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold"
                    >
                      Enable All
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const onlyCrushing = { ...DEFAULT_SECTIONS_MAP };
                        Object.keys(onlyCrushing).forEach(k => { onlyCrushing[k] = (k === 'crushing'); });
                        setSettings(prev => ({ ...prev, email_report_sections: onlyCrushing }));
                        crushingService.updateEmailSettings({ email_report_sections: onlyCrushing }).catch(() => {});
                      }}
                      className="px-2.5 py-1 rounded-lg bg-surface-100 hover:bg-surface-200 text-surface-700 border border-surface-200 text-[10px] font-bold"
                    >
                      Crushing Only
                    </button>
                  </div>
                </div>

                {/* Toggle Buttons Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {REPORT_DATA_SECTIONS.map((sec) => {
                    const isOn = Boolean(settings.email_report_sections?.[sec.key]);
                    const liveSec = dataStatus?.sectionStatuses?.find(s => s.key === sec.key);
                    const hasData = liveSec?.hasData;
                    return (
                      <button
                        key={sec.key}
                        type="button"
                        onClick={() => handleToggleReportSection(sec.key)}
                        className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-1.5 ${
                          isOn
                            ? 'bg-emerald-50/90 border-emerald-400 text-emerald-950 shadow-xs'
                            : 'bg-surface-50 border-surface-200 text-surface-400 hover:bg-surface-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 w-full">
                          <span className="text-[11px] font-bold leading-tight truncate">{sec.label}</span>
                          <span
                            className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                              isOn ? 'bg-emerald-600 justify-end' : 'bg-surface-300 justify-start'
                            }`}
                          >
                            <span className="w-3 h-3 rounded-full bg-white shadow-xs" />
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-mono">{sec.unit}</span>
                          {checkingDataStatus ? (
                            <span className="text-surface-400">...</span>
                          ) : hasData ? (
                            <span className="font-bold text-emerald-700">✓ {liveSec?.onDateDisplay}</span>
                          ) : (
                            <span className="font-semibold text-rose-600">✗ Not Filled</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Strict Guard Option & Live Readiness Banner */}
                <div className="pt-2 border-t border-surface-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-surface-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.require_all_enabled_sections)}
                      onChange={(e) => handleToggleRequireAllSections(e.target.checked)}
                      className="rounded border-surface-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Strict Guard: Require ALL toggled-ON streams to have data before sending mail</span>
                  </label>
                  <span className="text-[11px] font-mono text-surface-500">
                    Date checked: <strong className="text-surface-800">{resolvedManualDate}</strong>
                  </span>
                </div>

                {dataStatus && !dataStatus.canSendMail && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-bold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <p>Mail Dispatch Blocked (Data Not Filled Guard Active)</p>
                      <p className="font-medium text-rose-800 mt-0.5">{dataStatus.noDataReason}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="text-xs text-surface-500">
                  {dataStatus?.canSendMail
                    ? `✓ Data verified for ${resolvedManualDate}. Ready to dispatch.`
                    : '⛔ Mail will NOT be sent until production data is filled for the selected date.'}
                </div>
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleSendManualReport}
                  disabled={sendingManual || (dataStatus && !dataStatus.canSendMail) || (manualRecipients.length === 0 && !manualSendToAllSubscribers)}
                  className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2.5 px-6 shadow-md"
                >
                  {sendingManual ? (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                      Dispatching Email Now...
                    </>
                  ) : dataStatus && !dataStatus.canSendMail ? (
                    <>
                      <AlertCircle className="w-4 h-4 mr-2" />
                      Data Not Filled — Mail Blocked
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4 mr-2" />
                      {manualRecipients.length > 0
                        ? `Send Report to ${manualRecipients.length} Receiver${manualRecipients.length > 1 ? 's' : ''} Now`
                        : (manualSendToAllSubscribers ? 'Send to All Subscribers Now' : 'Enter Receiver Email Above')}
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* AUTOMATED SCHEDULE & BRANDING SETTINGS FORM */}
            <form onSubmit={handleSaveSettings} className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200 shadow-sm space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-surface-100">
                <div>
                  <h3 className="text-base font-bold text-surface-900">Automated Daily Schedule (Background Cron)</h3>
                  <p className="text-xs text-surface-500">Set daily automated timing rules for background delivery.</p>
                </div>
                <div className="flex items-center gap-3">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.daily_email_enabled}
                      onChange={(e) => handleToggleDailyEmail(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-surface-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-surface-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                  <span className="text-xs font-semibold text-surface-700">
                    {settings.daily_email_enabled ? 'Active / Scheduled' : 'Disabled'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-surface-700 uppercase tracking-wider mb-2">
                    Daily Delivery Time (24h IST)
                  </label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-surface-400 absolute left-3 top-3" />
                    <input
                      type="time"
                      value={settings.daily_email_time}
                      onChange={(e) => setSettings({ ...settings, daily_email_time: e.target.value })}
                      className="w-full pl-9 pr-3 py-2 border border-surface-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <p className="text-[11px] text-surface-400 mt-1">Scheduled daily run: {settings.daily_email_time || '08:00'} IST</p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-surface-700 uppercase tracking-wider mb-2">
                    Configured Timezone
                  </label>
                  <select
                    value={settings.timezone || 'Asia/Kolkata'}
                    onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
                    className="w-full px-3 py-2 border border-surface-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white text-surface-800"
                  >
                    <option value="Asia/Kolkata">Asia/Kolkata (Indian Standard Time, UTC+05:30)</option>
                    <option value="UTC">UTC (Coordinated Universal Time)</option>
                  </select>
                  <p className="text-[11px] text-surface-400 mt-1">Timezone used for reporting cut-offs and delivery clock</p>
                </div>
              </div>

              {/* Factory Branding Fields */}
              <div className="pt-4 border-t border-surface-100 space-y-4">
                <h4 className="text-xs font-bold text-surface-700 uppercase tracking-wider">
                  Factory Identity & Email Header Branding
                </h4>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-surface-600 mb-1 font-medium">Factory Full Legal Name</label>
                    <input
                      type="text"
                      value={settings.factory_name}
                      onChange={(e) => setSettings({ ...settings, factory_name: e.target.value })}
                      className="w-full px-3 py-2 border border-surface-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-surface-600 mb-1 font-medium">Factory Short Name / Abbreviation</label>
                    <input
                      type="text"
                      placeholder="e.g. RBPSSK Ltd."
                      value={settings.factory_short_name || ''}
                      onChange={(e) => setSettings({ ...settings, factory_short_name: e.target.value })}
                      className="w-full px-3 py-2 border border-surface-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-surface-600 mb-1 font-medium">Tagline / Motto</label>
                  <input
                    type="text"
                    value={settings.factory_tagline}
                    onChange={(e) => setSettings({ ...settings, factory_tagline: e.target.value })}
                    className="w-full px-3 py-2 border border-surface-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs text-surface-600 mb-1 font-medium">System Subtitle / Header Branding</label>
                  <input
                    type="text"
                    placeholder="e.g. Sugarcane Production Management System"
                    value={settings.system_branding || ''}
                    onChange={(e) => setSettings({ ...settings, system_branding: e.target.value })}
                    className="w-full px-3 py-2 border border-surface-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs text-surface-600 mb-1 font-medium">Factory Physical Address (Footer Notice)</label>
                  <input
                    type="text"
                    value={settings.factory_address || ''}
                    onChange={(e) => setSettings({ ...settings, factory_address: e.target.value })}
                    className="w-full px-3 py-2 border border-surface-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-surface-600 mb-1 font-medium">Support / Contact Email</label>
                    <input
                      type="email"
                      value={settings.contact_email}
                      onChange={(e) => setSettings({ ...settings, contact_email: e.target.value })}
                      className="w-full px-3 py-2 border border-surface-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-surface-600 mb-1 font-medium">Support Contact Phone</label>
                    <input
                      type="text"
                      value={settings.contact_phone}
                      onChange={(e) => setSettings({ ...settings, contact_phone: e.target.value })}
                      className="w-full px-3 py-2 border border-surface-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* Recipient Management Section */}
              <div className="pt-4 border-t border-surface-100 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-surface-700 uppercase tracking-wider">
                      Designated Notification Recipients ({settings.recipients.length})
                    </h4>
                    <p className="text-xs text-surface-500">Recipients receiving the dynamic daily crushing PDF/HTML report.</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleOpenAddRecipient}
                    className="text-xs font-semibold py-1.5 px-3"
                  >
                    <UserPlus className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                    Add Recipient
                  </Button>
                </div>

                <div className="divide-y divide-surface-100 border border-surface-200 rounded-2xl overflow-hidden max-h-72 overflow-y-auto">
                  {settings.recipients.length === 0 ? (
                    <div className="p-6 text-center text-xs text-surface-400">
                      No recipients configured yet. Click "Add Recipient" to subscribe email addresses.
                    </div>
                  ) : (
                    settings.recipients.map((rec, idx) => {
                      const isEnabled = rec.enabled !== false && rec.active !== false;
                      const linkedUser = portalUsers.find(u => (u.email && u.email.toLowerCase() === rec.email?.toLowerCase()) || (rec.userId && (u.id === rec.userId || u.username === rec.userId)));
                      const isCrushingAllowed = !linkedUser || linkedUser.canAccessCrushing === true || linkedUser.username === '2668' || linkedUser.role === 'superadmin';
                      return (
                        <div key={rec.email ? `${rec.email}-${idx}` : idx} className="p-3 flex items-center justify-between hover:bg-surface-50 transition-colors">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs uppercase">
                              {rec.name?.[0] || rec.email?.[0] || 'U'}
                            </div>
                            <div>
                              <div className="text-xs font-bold text-surface-900 flex items-center gap-2">
                                <span>{rec.name || 'Unnamed Recipient'}</span>
                                {isCrushingAllowed ? (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-sky-50 text-sky-700 border border-sky-200 font-bold uppercase">
                                    Crushing Authorized
                                  </span>
                                ) : (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold uppercase">
                                    Excluded (No Crushing Access)
                                  </span>
                                )}
                                {rec.role && rec.role !== 'subscriber' && (
                                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-surface-100 text-surface-600 font-semibold uppercase">
                                    {rec.role}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-surface-500 font-mono">{rec.email}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleRecipient(idx)}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition-all ${
                                isEnabled
                                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                  : 'bg-surface-200 text-surface-600 hover:bg-surface-300'
                              }`}
                              title="Click to toggle status (auto-saved)"
                            >
                              {isEnabled ? 'Enabled' : 'Paused'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditRecipient(idx)}
                              className="p-1.5 rounded-lg text-surface-400 hover:text-emerald-700 hover:bg-emerald-50 transition-colors"
                              title="Edit recipient details"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRecipient(idx)}
                              className="p-1.5 rounded-lg text-surface-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Remove recipient"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="pt-4 flex justify-end gap-3">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={saving}
                  className="bg-emerald-600 hover:bg-emerald-700 font-bold text-xs px-6 py-2"
                >
                  {saving ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      Saving Preferences...
                    </>
                  ) : (
                    'Save Configuration'
                  )}
                </Button>
              </div>
            </form>
          </div>

          {/* Right Column: SMTP Server Health & Status */}
          <div className="space-y-6">
            <div className="bg-white rounded-3xl p-6 border border-surface-200 shadow-sm space-y-4">
              <div className="flex items-center gap-2 text-surface-900 font-bold text-sm">
                <Server className="w-4 h-4 text-emerald-600" />
                SMTP Server Integration
              </div>
              <p className="text-xs text-surface-500">
                Credentials are securely loaded from backend environment variables. Passwords are never exposed to the browser.
              </p>

              <div className="space-y-2.5 pt-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-surface-100">
                  <span className="text-surface-500">SMTP Host:</span>
                  <span className="font-semibold text-surface-800">{settings.smtp?.host || 'Not Configured'}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-surface-100">
                  <span className="text-surface-500">SMTP Port:</span>
                  <span className="font-semibold text-surface-800">{settings.smtp?.port || 587}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-surface-100">
                  <span className="text-surface-500">TLS Encryption:</span>
                  <span className="font-semibold text-surface-800">{settings.smtp?.secure ? 'SSL/TLS (Port 465)' : 'STARTTLS'}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-surface-100">
                  <span className="text-surface-500">Auth Username:</span>
                  <span className="font-semibold text-surface-800">{settings.smtp?.user || '(None)'}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-surface-100">
                  <span className="text-surface-500">Password Status:</span>
                  <span className="font-semibold text-emerald-600">
                    {settings.smtp?.isPasswordConfigured ? '●●●●●●●● (Stored)' : 'Not Set (Dev Mode)'}
                  </span>
                </div>
              </div>

              <div className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleTestSmtp}
                  disabled={testingSmtp}
                  className="w-full text-xs font-bold py-2 justify-center"
                >
                  {testingSmtp ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin text-emerald-600" />
                      Testing SMTP Handshake...
                    </>
                  ) : (
                    <>
                      <Server className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                      Test SMTP Connection
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Quick Trigger Card */}
            <div className="bg-emerald-50 rounded-3xl p-6 border border-emerald-200/80 space-y-4">
              <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                <Send className="w-4 h-4 text-emerald-700" />
                Manual Report Trigger
              </div>
              <p className="text-xs text-emerald-800/80 leading-relaxed">
                Dispatch verified production figures immediately at any time. Enter receiver emails on the fly, or send to all active subscribers.
              </p>

              {/* Gmail-Style Recipient Input */}
              <div className="space-y-1.5 pt-1">
                <label className="block text-[11px] font-bold text-emerald-900 uppercase tracking-wider">
                  Receiver Email IDs (Manual)
                </label>
                <GmailRecipientInput
                  recipients={manualRecipients}
                  onChange={setManualRecipients}
                  placeholder="Type email (e.g. director@rbpssk.com)..."
                />
              </div>

              <Button
                variant="primary"
                onClick={() => setConfirmSendOpen(true)}
                disabled={sendingManual}
                className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs py-2.5 justify-center shadow-md transition-all"
              >
                {manualRecipients.length > 0
                  ? `Send Report to ${manualRecipients.length} Receiver${manualRecipients.length > 1 ? 's' : ''}`
                  : 'Send Mail Manually Now'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EMAIL DELIVERY LOGS */}
      {activeTab === 'logs' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-surface-900">Email Delivery History</h3>
              <p className="text-xs text-surface-500">
                Audited records of automated and manual sugarcane crushing notification deliveries.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={logsStatusFilter}
                onChange={(e) => {
                  setLogsStatusFilter(e.target.value);
                  setLogsPage(1);
                }}
                className="px-3 py-1.5 border border-surface-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">All Statuses</option>
                <option value="SUCCESS">Success Only</option>
                <option value="SKIPPED_NO_DATA">Skipped (No Data)</option>
                <option value="FAILED">Failed Only</option>
                <option value="SKIPPED_DUPLICATE">Skipped Duplicate</option>
              </select>
              <Button
                variant="outline"
                onClick={loadLogs}
                className="text-xs font-semibold py-1.5 px-3"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-50 border-y border-surface-200 text-surface-600 uppercase font-bold text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Recipient</th>
                  <th className="py-3 px-4 text-center">Units Reporting</th>
                  <th className="py-3 px-4 text-right">Total Crushing (MT)</th>
                  <th className="py-3 px-4 text-center">Trigger</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-8 text-center text-surface-400">
                      No delivery logs recorded yet.
                    </td>
                  </tr>
                ) : (
                  logs.map((item) => (
                    <tr key={item.id} className="hover:bg-surface-50 transition-colors">
                      <td className="py-3 px-4 font-bold text-surface-900">{item.reporting_date}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-surface-900">{item.recipient_name}</div>
                        <div className="text-[11px] text-surface-400">{item.recipient_email}</div>
                      </td>
                      <td className="py-3 px-4 text-center font-semibold text-surface-700">
                        {item.total_reported_units} / {item.expected_units} Units
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-emerald-800">
                        {item.total_crushing?.toLocaleString('en-IN', { minimumFractionDigits: 2 })} MT
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-surface-100 text-surface-700">
                          {item.trigger_type}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {item.status === 'SUCCESS' ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            SUCCESS
                          </span>
                        ) : item.status === 'SKIPPED_DUPLICATE' ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            DUPLICATE SKIPPED
                          </span>
                        ) : item.status === 'SKIPPED_NO_DATA' ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-800" title={item.error_details}>
                            SKIPPED (NO DATA)
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800" title={item.error_details}>
                            FAILED
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-surface-500 whitespace-nowrap">
                        {new Date(item.timestamp).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {logsTotalPages > 1 && (
            <div className="flex items-center justify-between pt-3 border-t border-surface-100 text-xs">
              <span className="text-surface-500">Page {logsPage} of {logsTotalPages}</span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={logsPage <= 1}
                  onClick={() => setLogsPage(p => p - 1)}
                  className="py-1 px-3 text-xs"
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  disabled={logsPage >= logsTotalPages}
                  onClick={() => setLogsPage(p => p + 1)}
                  className="py-1 px-3 text-xs"
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: TEMPLATE VISUALIZER / LIVE PREVIEW */}
      {activeTab === 'preview' && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-surface-100">
            <div>
              <h3 className="text-base font-bold text-surface-900">Live HTML Email Preview</h3>
              <p className="text-xs text-surface-500">
                Visual inspection of the responsive sugarcane crushing email template with live production figures.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="date"
                value={previewDate}
                onChange={(e) => {
                  setPreviewDate(e.target.value);
                  loadPreview(e.target.value);
                }}
                className="px-3 py-1.5 border border-surface-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <Button
                variant="outline"
                onClick={() => loadPreview(previewDate)}
                className="text-xs font-semibold py-1.5 px-3"
              >
                <RefreshCw className="w-3.5 h-3.5 mr-1" />
                Reload Preview
              </Button>
              <a
                href={crushingService.getEmailPreviewUrl({ date: previewDate || undefined, sections: enabledSectionsCsv })}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center text-xs font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200"
              >
                <ExternalLink className="w-3.5 h-3.5 mr-1" />
                Open In Browser
              </a>
            </div>
          </div>

          {previewLoading ? (
            <div className="py-24 text-center space-y-3">
              <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin mx-auto" />
              <p className="text-xs font-semibold text-surface-500">Rendering live email HTML template...</p>
            </div>
          ) : (
            <div className="border border-surface-200 rounded-2xl overflow-hidden bg-surface-50 p-4">
              <iframe
                title="Email Preview"
                srcDoc={previewHtml}
                className="w-full min-h-[750px] rounded-xl bg-white border border-surface-200 shadow-inner"
              />
            </div>
          )}
        </div>
      )}

      {/* CONFIRM MANUAL SEND MODAL */}
      <Modal
        isOpen={confirmSendOpen}
        onClose={() => setConfirmSendOpen(false)}
        title="Send Sugarcane Crushing Report Manually"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs">
            <Mail className="w-5 h-5 text-emerald-700 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Instant On-Demand Dispatch (Any Time)</p>
              <p className="mt-1 text-emerald-800">
                Receiver is not fixed in advance. Enter receiver email address(es) below. The report will be dynamically generated and delivered immediately via SMTP.
              </p>
            </div>
          </div>

          {/* Date Selector */}
          <div>
            <label className="block text-xs font-bold text-surface-700 mb-1.5 uppercase tracking-wider">
              Reporting Date:
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setManualDateType('yesterday')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex-1 text-center border ${
                  manualDateType === 'yesterday'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white text-surface-700 border-surface-200 hover:bg-surface-50'
                }`}
              >
                Yesterday ({yesterdayStr})
              </button>
              <button
                type="button"
                onClick={() => setManualDateType('today')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex-1 text-center border ${
                  manualDateType === 'today'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white text-surface-700 border-surface-200 hover:bg-surface-50'
                }`}
              >
                Today ({todayStr})
              </button>
              <button
                type="button"
                onClick={() => setManualDateType('custom')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all text-center border ${
                  manualDateType === 'custom'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white text-surface-700 border-surface-200 hover:bg-surface-50'
                }`}
              >
                Custom
              </button>
            </div>
            {manualDateType === 'custom' && (
              <input
                type="date"
                value={manualCustomDate}
                onChange={(e) => setManualCustomDate(e.target.value)}
                className="w-full mt-2 px-3 py-1.5 border border-surface-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
              />
            )}
          </div>

          {/* Receiver Email Addresses (Manual / On the Fly) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-surface-700">
                Receiver Email Address(es) *:
              </label>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={manualSendToAllSubscribers}
                  onChange={(e) => setManualSendToAllSubscribers(e.target.checked)}
                  className="rounded border-surface-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Also send to all subscribers</span>
              </label>
            </div>
            <GmailRecipientInput
              recipients={manualRecipients}
              onChange={setManualRecipients}
              placeholder="Type receiver email (e.g. director@rbpssk.com)..."
            />
          </div>

          {/* Custom Subject (Optional) */}
          <div>
            <label className="block text-xs font-bold text-surface-700 mb-1">
              Custom Subject (Optional):
            </label>
            <input
              type="text"
              placeholder={`Sugarcane Crushing Report – ${settings.factory_name || 'RBPSSK'} – ${manualDateType === 'custom' ? manualCustomDate : (manualDateType === 'today' ? todayStr : yesterdayStr)}`}
              value={manualCustomSubject}
              onChange={(e) => setManualCustomSubject(e.target.value)}
              className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
            />
          </div>

          {/* Active Data Streams Check */}
          <div className="p-3 rounded-xl bg-surface-50 border border-surface-200 space-y-2">
            <p className="text-[11px] font-bold text-surface-700 uppercase tracking-wider">Included Production Streams:</p>
            <div className="flex flex-wrap gap-1.5">
              {REPORT_DATA_SECTIONS.map(sec => {
                const isOn = Boolean(settings.email_report_sections?.[sec.key]);
                return (
                  <button
                    key={sec.key}
                    type="button"
                    onClick={() => handleToggleReportSection(sec.key)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                      isOn
                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                        : 'bg-white text-surface-400 border-surface-200'
                    }`}
                  >
                    {isOn ? '✓ ' : ''}{sec.label}
                  </button>
                );
              })}
            </div>
          </div>

          {dataStatus && !dataStatus.canSendMail && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-bold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{dataStatus.noDataReason}</span>
            </div>
          )}

          <p className="text-xs text-surface-600">
            All production values represent dynamic, accepted production figures calculated directly from the database.
          </p>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setConfirmSendOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleSendManualReport}
              disabled={sendingManual || (dataStatus && !dataStatus.canSendMail) || (manualRecipients.length === 0 && !manualSendToAllSubscribers)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              {sendingManual ? (
                <>
                  <RefreshCw className="w-4 h-4 mr-1.5 animate-spin" />
                  Sending Now...
                </>
              ) : dataStatus && !dataStatus.canSendMail ? (
                'Data Not Filled — Blocked'
              ) : manualRecipients.length > 0 ? (
                `Send to ${manualRecipients.length} Receiver${manualRecipients.length > 1 ? 's' : ''}`
              ) : manualSendToAllSubscribers ? (
                'Send to All Active Subscribers'
              ) : (
                'Enter Receiver Email Above'
              )}
            </Button>
          </div>
        </div>
      </Modal>

      {/* ADD / EDIT RECIPIENT MODAL */}
      <Modal
        isOpen={recipientModalOpen}
        onClose={() => setRecipientModalOpen(false)}
        title={editingRecipientIndex !== null ? 'Edit Notification Recipient' : 'Add Notification Recipient'}
      >
        <form onSubmit={handleSaveRecipientModal} className="space-y-4">
          {editingRecipientIndex === null && portalUsers.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">
                Quick Select From Registered Portal Users (Optional)
              </label>
              <select
                onChange={(e) => {
                  const selectedUser = portalUsers.find(u => u.id === e.target.value);
                  if (selectedUser) {
                    setRecipientFormName(selectedUser.displayName || selectedUser.username || '');
                    if (selectedUser.email) {
                      setRecipientFormEmail(selectedUser.email);
                    }
                  }
                }}
                className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                defaultValue=""
              >
                <option value="">-- Choose an existing user or enter details below --</option>
                {portalUsers.map(u => {
                  const hasCrushing = u.canAccessCrushing === true || u.username === '2668' || u.role === 'superadmin';
                  return (
                    <option key={u.id} value={u.id}>
                      {hasCrushing ? '✓ [Crushing Allowed]' : '✗ [No Crushing Access]'} {u.displayName || u.username} ({u.username}) {u.email ? `- ${u.email}` : '(No email set)'}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-surface-700 mb-1">Recipient Full Name *</label>
            <input
              type="text"
              placeholder="e.g. Avdhut Salunkhe or Cane Operations"
              value={recipientFormName}
              onChange={(e) => setRecipientFormName(e.target.value)}
              required
              className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-surface-700 mb-1">Email Address *</label>
            <input
              type="email"
              placeholder="e.g. director@rbpssk.com"
              value={recipientFormEmail}
              onChange={(e) => setRecipientFormEmail(e.target.value)}
              required
              className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="recipientEnabled"
              checked={recipientFormEnabled}
              onChange={(e) => setRecipientFormEnabled(e.target.checked)}
              className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-surface-300"
            />
            <label htmlFor="recipientEnabled" className="text-xs font-semibold text-surface-700 cursor-pointer">
              Active / Send Daily Crushing Reports to this recipient
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-surface-100">
            <Button type="button" variant="outline" onClick={() => setRecipientModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={recipientSaving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              {recipientSaving ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  Saving...
                </>
              ) : editingRecipientIndex !== null ? (
                'Update & Save'
              ) : (
                'Add & Save'
              )}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
