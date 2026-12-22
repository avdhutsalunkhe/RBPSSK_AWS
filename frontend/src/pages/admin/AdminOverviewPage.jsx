import React, { useState, useEffect } from 'react';
import { Users, LayoutGrid, ShieldCheck, Database, KeyRound, AlertTriangle, Megaphone, Save, Sparkles, RefreshCw, Cpu, HardDrive, Globe, LogOut, BellRing } from 'lucide-react';
import { StatCard } from '../../components/common/StatCard';
import { Button } from '../../components/common/Button';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

export function AdminOverviewPage() {
  const { showToast } = useToast();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sysHealth, setSysHealth] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [sslDomains, setSslDomains] = useState([]);
  const [alertCfg, setAlertCfg] = useState({ webhookUrl: '', telegramBotToken: '', telegramChatId: '', notifyOnNewDeviceLogin: true });
  const [savingAlerts, setSavingAlerts] = useState(false);
  const [forcingLogout, setForcingLogout] = useState(false);

  // Announcement State
  const [announcementEnabled, setAnnouncementEnabled] = useState(true);
  const [announcementText, setAnnouncementText] = useState('');
  const [announcementType, setAnnouncementType] = useState('info');
  const [announcementSpeed, setAnnouncementSpeed] = useState('normal');
  const [announcementLink, setAnnouncementLink] = useState('');
  const [announcementSaving, setAnnouncementSaving] = useState(false);

  useEffect(() => {
    api
      .get('/api/admin/overview')
      .then((data) => setStats(data))
      .catch(() => setStats(null))
      .finally(() => setLoading(false));

    api.get('/api/admin/system/health').then(setSysHealth).catch(() => {});
    api.get('/api/admin/analytics/summary').then(setAnalytics).catch(() => {});
    api.get('/api/admin/ssl-domains').then((d) => setSslDomains(d?.domains || [])).catch(() => {});
    api.get('/api/admin/alerts/config').then((c) => c && setAlertCfg((prev) => ({ ...prev, ...c }))).catch(() => {});

    // Load active announcement
    api
      .get('/api/announcements/active')
      .then((data) => {
        if (data) {
          setAnnouncementEnabled(data.enabled !== false);
          setAnnouncementText(data.text || '');
          setAnnouncementType(data.type || 'info');
          setAnnouncementSpeed(data.speed || 'normal');
          setAnnouncementLink(data.link || '');
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveAnnouncement = async (e) => {
    e.preventDefault();
    setAnnouncementSaving(true);
    try {
      await api.put('/api/announcements/config', {
        enabled: announcementEnabled,
        text: announcementText,
        type: announcementType,
        speed: announcementSpeed,
        link: announcementLink
      });
      window.dispatchEvent(new CustomEvent('announcement:updated'));
      showToast('Navbar announcement ticker updated successfully!', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to save announcement', 'error');
    } finally {
      setAnnouncementSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Active Users"
          value={stats?.totalUsers || 0}
          unit="Accounts"
          subtitle="Employees registered in directory"
          accentColor="blue"
          icon={Users}
        />

        <StatCard
          title="Enterprise Portals"
          value={stats?.totalPortals || 0}
          unit="Applications"
          subtitle="Active integrated services"
          accentColor="indigo"
          icon={LayoutGrid}
        />

        <StatCard
          title="Encrypted Vault Keys"
          value={stats?.totalCredentials || 0}
          unit="Records"
          subtitle="Protected with AES-256-GCM"
          accentColor="emerald"
          icon={KeyRound}
        />

        <StatCard
          title="Security Events"
          value={stats?.totalEvents || 0}
          unit="Audit Logs"
          subtitle="Chained HMAC-SHA256 log entries"
          accentColor="brand"
          icon={ShieldCheck}
        />
      </div>

      {/* System Health Info */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-brand-600" />
            <h3 className="text-sm font-bold text-surface-900">Database & Security Integrity</h3>
          </div>
          <div className="space-y-3 text-xs text-surface-600">
            <div className="flex items-center justify-between p-3 rounded-xl bg-surface-50 border border-surface-200">
              <span className="font-medium">Primary Storage Engine</span>
              <span className="font-bold text-surface-900">MongoDB Database (Active)</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-surface-50 border border-surface-200">
              <span className="font-medium">Password Hashing Standard</span>
              <span className="font-bold text-emerald-700">Argon2id (OWASP 64MB)</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-surface-50 border border-surface-200">
              <span className="font-medium">Credential Vault Encryption</span>
              <span className="font-bold text-emerald-700">AES-256-GCM (Active Key v1)</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-surface-50 border border-surface-200">
              <span className="font-medium">Audit Chaining Algorithm</span>
              <span className="font-bold text-emerald-700">HMAC-SHA256 Chained</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <h3 className="text-sm font-bold text-surface-900">Quick Administration Actions</h3>
          </div>
          <p className="text-xs text-surface-500">
            Navigate to the tabs above to manage accounts, add organization portals, grant/revoke permissions, or audit security events.
          </p>
          <div className="pt-2 flex flex-wrap gap-2">
            <a
              href="/admin/portals"
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-surface-100 hover:bg-surface-200 text-surface-800 transition-colors"
            >
              + Add Enterprise Portal
            </a>
            <a
              href="/admin/users"
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-surface-100 hover:bg-surface-200 text-surface-800 transition-colors"
            >
              + Create Employee Account
            </a>
            <a
              href="/admin/permissions"
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-surface-100 hover:bg-surface-200 text-surface-800 transition-colors"
            >
              Assign Permissions Matrix
            </a>
          </div>
        </div>
      </div>

      {/* Top Navbar Live Announcement Ticker Controller */}
      <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-surface-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-surface-900 leading-tight">
                Top Navbar Live Announcement Ticker
              </h3>
              <p className="text-xs text-surface-500">
                Display a dynamic right-to-left scrolling message in the top navigation bar across all portal pages.
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer select-none self-start sm:self-auto bg-surface-50 px-3 py-1.5 rounded-xl border border-surface-200">
            <input
              type="checkbox"
              checked={announcementEnabled}
              onChange={(e) => setAnnouncementEnabled(e.target.checked)}
              className="w-4 h-4 text-amber-600 rounded border-surface-300 focus:ring-amber-500 cursor-pointer"
            />
            <span className="text-xs font-bold text-surface-800">
              {announcementEnabled ? 'Ticker Active' : 'Ticker Disabled'}
            </span>
          </label>
        </div>

        {/* Live Preview Box */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold text-surface-500 uppercase tracking-wider">
            Live Navbar Preview
          </span>
          <div className="p-3 bg-surface-100/70 rounded-2xl border border-surface-200 overflow-hidden flex items-center gap-3">
            <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider shrink-0 shadow-xs ${
              announcementType === 'warning'
                ? 'bg-amber-500 text-white'
                : announcementType === 'danger'
                ? 'bg-rose-600 text-white'
                : announcementType === 'success'
                ? 'bg-emerald-600 text-white'
                : 'bg-purple-600 text-white'
            }`}>
              <Megaphone className="w-3 h-3" />
              <span>{announcementType.toUpperCase()}</span>
            </div>
            <div className="overflow-hidden whitespace-nowrap relative flex-1 text-xs font-semibold text-surface-900">
              {announcementText ? (
                <div className={`pause-hover inline-block cursor-default ${
                  announcementSpeed === 'slow'
                    ? 'animate-marquee-slow'
                    : announcementSpeed === 'fast'
                    ? 'animate-marquee-fast'
                    : 'animate-marquee'
                }`}>
                  {announcementText}
                </div>
              ) : (
                <span className="text-surface-400 italic">No announcement message entered yet.</span>
              )}
            </div>
          </div>
        </div>

        {/* Form Controls */}
        <form onSubmit={handleSaveAnnouncement} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-surface-700 mb-1">
              Announcement Message (Moving Right to Left) *
            </label>
            <textarea
              value={announcementText}
              onChange={(e) => setAnnouncementText(e.target.value)}
              placeholder="e.g. 📢 Rajarambapu Patil Sahakari Sakhar Karkhana: Enterprise Portal is online. Biometric Attendance Sync & Daily Crushing Analytics are active for authorized personnel."
              rows={2}
              required
              className="w-full px-3.5 py-2.5 border border-surface-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">Badge Style / Tone</label>
              <select
                value={announcementType}
                onChange={(e) => setAnnouncementType(e.target.value)}
                className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white"
              >
                <option value="info">Info / General (Purple)</option>
                <option value="warning">Notice / Attention (Amber)</option>
                <option value="success">Success / Milestone (Emerald)</option>
                <option value="danger">Critical Alert (Rose)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">Scroll Speed</label>
              <select
                value={announcementSpeed}
                onChange={(e) => setAnnouncementSpeed(e.target.value)}
                className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white"
              >
                <option value="slow">Slow (36s loop - Easy reading)</option>
                <option value="normal">Normal (24s loop - Balanced)</option>
                <option value="fast">Fast (15s loop - Quick glance)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">Optional Click Target URL</label>
              <input
                type="text"
                value={announcementLink}
                onChange={(e) => setAnnouncementLink(e.target.value)}
                placeholder="e.g. /crushing or https://..."
                className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" loading={announcementSaving} icon={Save} size="sm">
              Publish & Broadcast Announcement
            </Button>
          </div>
        </form>
      </div>

      {/* Live Server Health, Analytics & Security Controls */}
      <div className="auto-grid-portals gap-6">
        {/* Live Server Health + Backup Status */}
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
          <div className="flex items-center justify-between border-b border-surface-100 pb-3">
            <h3 className="text-sm font-bold text-surface-900 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-brand-600" /> Live Server &amp; Backup Health
            </h3>
            <span className={`text-[0.65rem] font-bold px-2 py-0.5 rounded-full ${sysHealth?.dbStatus === 'connected' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
              DB: {sysHealth?.dbStatus || 'checking'}
            </span>
          </div>
          {sysHealth ? (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-surface-50 border border-surface-200">
                <p className="text-surface-400 font-semibold">RAM Usage</p>
                <p className="font-bold text-surface-900 mt-0.5">{sysHealth.memoryUsedMB} / {sysHealth.memoryTotalMB} MB ({sysHealth.memoryPercent}%)</p>
              </div>
              <div className="p-3 rounded-xl bg-surface-50 border border-surface-200">
                <p className="text-surface-400 font-semibold">CPU Load</p>
                <p className="font-bold text-surface-900 mt-0.5">{sysHealth.cpuLoadAvg} ({sysHealth.cpuCount} cores)</p>
              </div>
              <div className="p-3 rounded-xl bg-surface-50 border border-surface-200">
                <p className="text-surface-400 font-semibold">Disk (/)</p>
                <p className="font-bold text-surface-900 mt-0.5">{sysHealth.diskUsage}</p>
              </div>
              <div className="p-3 rounded-xl bg-surface-50 border border-surface-200">
                <p className="text-surface-400 font-semibold">Last Backup</p>
                <p className="font-bold text-surface-900 mt-0.5">{sysHealth.lastBackup ? new Date(sysHealth.lastBackup).toLocaleDateString() : 'Not yet'}</p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-surface-400">Loading server metrics...</p>
          )}
        </div>

        {/* 7-Day Login Analytics */}
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
          <div className="flex items-center justify-between border-b border-surface-100 pb-3">
            <h3 className="text-sm font-bold text-surface-900 flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-indigo-600" /> 7-Day Login Analytics
            </h3>
            {analytics && (
              <span className="text-[0.6875rem] font-semibold text-surface-500">
                {analytics.activeUsers}/{analytics.totalUsers} active users
              </span>
            )}
          </div>
          <div className="space-y-2">
            {(analytics?.dailyStats || []).map((d) => (
              <div key={d.date} className="flex items-center gap-3 text-xs">
                <span className="w-20 font-mono text-surface-500 shrink-0">{d.date.slice(5)}</span>
                <div className="flex-1 h-2.5 bg-surface-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full"
                    style={{ width: `${Math.min(100, (d.logins || 0) * 12)}%` }}
                  />
                </div>
                <span className="w-16 text-right font-semibold text-surface-700">{d.logins} ok / {d.failures} fail</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* SSL & Domain Monitor + Alerts + Force Logout All */}
      <div className="auto-grid-portals gap-6">
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-3">
          <h3 className="text-sm font-bold text-surface-900 flex items-center gap-2">
            <Globe className="w-4 h-4 text-emerald-600" /> Domain &amp; SSL Expiry Monitor
          </h3>
          <div className="space-y-2">
            {sslDomains.map((d) => (
              <div key={d.id} className="p-3 rounded-xl bg-surface-50 border border-surface-200 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-surface-900 truncate">{d.domain}</p>
                  <p className="text-surface-500 truncate">{d.notes}</p>
                </div>
                <span className="font-mono text-[0.7rem] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0">
                  SSL: {d.sslExpiry}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
          <h3 className="text-sm font-bold text-surface-900 flex items-center gap-2">
            <BellRing className="w-4 h-4 text-amber-600" /> Telegram / Webhook Alerts &amp; Emergency Controls
          </h3>
          <div className="space-y-2.5 text-xs">
            <input
              type="text"
              value={alertCfg.webhookUrl || ''}
              onChange={(e) => setAlertCfg((p) => ({ ...p, webhookUrl: e.target.value }))}
              placeholder="Slack / Teams / Discord Webhook URL"
              className="w-full px-3 py-2 rounded-xl border border-surface-200 focus:outline-none focus:border-brand-500"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={alertCfg.telegramBotToken || ''}
                onChange={(e) => setAlertCfg((p) => ({ ...p, telegramBotToken: e.target.value }))}
                placeholder="Telegram Bot Token"
                className="px-3 py-2 rounded-xl border border-surface-200 focus:outline-none focus:border-brand-500"
              />
              <input
                type="text"
                value={alertCfg.telegramChatId || ''}
                onChange={(e) => setAlertCfg((p) => ({ ...p, telegramChatId: e.target.value }))}
                placeholder="Telegram Chat ID"
                className="px-3 py-2 rounded-xl border border-surface-200 focus:outline-none focus:border-brand-500"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                loading={savingAlerts}
                onClick={async () => {
                  setSavingAlerts(true);
                  try {
                    await api.put('/api/admin/alerts/config', alertCfg);
                    showToast('Alert settings saved!', 'success');
                  } catch {
                    showToast('Failed to save alert settings', 'error');
                  } finally {
                    setSavingAlerts(false);
                  }
                }}
              >
                Save Alert Config
              </Button>
              <button
                type="button"
                disabled={forcingLogout}
                onClick={async () => {
                  if (!window.confirm('Force logout ALL active user sessions immediately?')) return;
                  setForcingLogout(true);
                  try {
                    const r = await api.post('/api/admin/security/force-logout-all', {});
                    showToast(`Cleared ${r.clearedSessions} active sessions`, 'success');
                  } catch {
                    showToast('Failed to force logout all', 'error');
                  } finally {
                    setForcingLogout(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs"
              >
                <LogOut className="w-3.5 h-3.5" /> Force Logout All Users
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
