import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Menu, Megaphone, Bell, Search, Moon, Sun, Languages, CheckCheck } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { UserDropdown } from './UserDropdown';
import { QuickLaunchModal } from '../common/QuickLaunchModal';
import { api } from '../../services/api';

export function AppHeader({ onToggleSidebar, headerSearchSlot }) {
  const location = useLocation();
  const [announcement, setAnnouncement] = useState(null);
  const [quickLaunchOpen, setQuickLaunchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('rbpssk_theme') === 'dark');
  const [lang, setLang] = useState(() => localStorage.getItem('rbpssk_lang') || 'en');
  const notifRef = useRef(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('rbpssk_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('rbpssk_lang', lang);
    window.dispatchEvent(new CustomEvent('rbpssk:lang', { detail: lang }));
  }, [lang]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickLaunchOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setQuickLaunchOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const fetchNotifications = useCallback(() => {
    api
      .get('/api/notifications')
      .then((data) => {
        if (data && Array.isArray(data.notifications)) {
          setNotifications(data.notifications);
          setUnreadCount(data.unreadCount || 0);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  const handleMarkAllRead = async () => {
    await api.post('/api/notifications/read-all', {}).catch(() => {});
    fetchNotifications();
  };

  const fetchAnnouncement = useCallback(() => {
    api
      .get('/api/announcements/active')
      .then((data) => {
        if (data && typeof data === 'object') {
          setAnnouncement(data);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchAnnouncement();
    const interval = setInterval(fetchAnnouncement, 45000);
    const handleUpdate = () => fetchAnnouncement();
    window.addEventListener('announcement:updated', handleUpdate);
    return () => {
      clearInterval(interval);
      window.removeEventListener('announcement:updated', handleUpdate);
    };
  }, [fetchAnnouncement]);

  const getPageTitle = (pathname) => {
    if (pathname.startsWith('/dashboard') || pathname === '/') return 'My Portals';
    if (pathname.startsWith('/personal-links')) return 'Personal Links';
    if (pathname.startsWith('/workplace')) return 'Workplace Hub';
    if (pathname.startsWith('/tools')) return 'Enterprise Tools Gateway';
    if (pathname.startsWith('/admin/overview')) return 'Admin Overview';
    if (pathname.startsWith('/admin/portals')) return 'Portals Management';
    if (pathname.startsWith('/admin/users')) return 'User Accounts & Profile Directory';
    if (pathname.startsWith('/admin/permissions')) return 'Access Permissions Matrix';
    if (pathname.startsWith('/admin/personal-links')) return 'User Personal Links Oversight';
    if (pathname.startsWith('/admin/email-builder')) return 'Email Template Builder';
    if (pathname.startsWith('/admin/audit')) return 'Security Audit Trail';
    if (pathname.startsWith('/admin')) return 'Admin Control Center';
    if (pathname.startsWith('/ext')) return 'Chrome Extension Setup';
    return 'Portal';
  };

  const title = getPageTitle(location.pathname);

  const getToneStyles = (type) => {
    switch (type) {
      case 'warning':
        return {
          container: 'bg-amber-50/90 border-amber-200/90 text-amber-950',
          badge: 'bg-amber-500 text-white',
          label: 'Notice'
        };
      case 'danger':
        return {
          container: 'bg-rose-50/90 border-rose-200/90 text-rose-950',
          badge: 'bg-rose-600 text-white',
          label: 'Alert'
        };
      case 'success':
        return {
          container: 'bg-emerald-50/90 border-emerald-200/90 text-emerald-950',
          badge: 'bg-emerald-600 text-white',
          label: 'Update'
        };
      default:
        return {
          container: 'bg-purple-50/90 border-purple-200/90 text-purple-950',
          badge: 'bg-purple-600 text-white',
          label: 'Notice'
        };
    }
  };

  const tone = getToneStyles(announcement?.type);

  return (
    <header className="sticky top-0 z-20 min-h-[4rem] py-2 bg-white/95 backdrop-blur-md border-b border-surface-200/80 px-4 sm:px-6 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="p-2 -ml-2 rounded-xl text-surface-500 hover:text-surface-900 hover:bg-surface-100 lg:hidden shrink-0"
          aria-label="Toggle navigation drawer"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h2 className="text-[clamp(0.95rem,1.2vw,1.125rem)] font-bold text-surface-900 tracking-tight leading-tight truncate">{title}</h2>
        </div>
      </div>

      {/* Marquee Right-to-Left Announcement Ticker in Empty Space */}
      {announcement?.enabled && announcement?.text ? (
        <div className={`flex-1 min-w-0 max-w-2xl mx-2 sm:mx-4 overflow-hidden hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-2xl border shadow-soft-sm group ${tone.container}`}>
          <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[0.625rem] font-extrabold uppercase tracking-wider shrink-0 shadow-xs ${tone.badge}`}>
            <Megaphone className="w-[1em] h-[1em] animate-pulse" />
            <span>{tone.label}</span>
          </div>

          <div className="overflow-hidden whitespace-nowrap relative flex-1 text-xs font-semibold select-none">
            <div
              className={`pause-hover inline-block cursor-default ${
                announcement.speed === 'slow'
                  ? 'animate-marquee-slow'
                  : announcement.speed === 'fast'
                  ? 'animate-marquee-fast'
                  : 'animate-marquee'
              }`}
            >
              {announcement.link ? (
                <a
                  href={announcement.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline flex items-center gap-1"
                >
                  <span>{announcement.text}</span>
                </a>
              ) : (
                <span>{announcement.text}</span>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1" />
      )}

      <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
        {headerSearchSlot && (
          <div className="w-36 sm:w-56 lg:w-72 min-w-0 max-w-full">
            {headerSearchSlot}
          </div>
        )}

        <button
          type="button"
          onClick={() => setQuickLaunchOpen(true)}
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-surface-200 bg-surface-50 hover:bg-surface-100 text-xs font-semibold text-surface-600 transition-colors"
          title="Quick Launch (Ctrl+K)"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Ctrl+K</span>
        </button>

        <button
          type="button"
          onClick={() => setLang((prev) => (prev === 'en' ? 'mr' : 'en'))}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-surface-200 bg-surface-50 hover:bg-surface-100 text-xs font-bold text-surface-700 transition-colors"
          title="Switch Language (English / Marathi)"
        >
          <Languages className="w-3.5 h-3.5" />
          <span>{lang === 'en' ? 'EN' : 'मराठी'}</span>
        </button>

        <button
          type="button"
          onClick={() => setDarkMode((prev) => !prev)}
          className="p-2 rounded-xl border border-surface-200 bg-surface-50 hover:bg-surface-100 text-surface-600 transition-colors"
          title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle dark mode"
        >
          {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
        </button>

        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            className="relative p-2 rounded-xl border border-surface-200 bg-surface-50 hover:bg-surface-100 text-surface-600 transition-colors"
            title="Notifications"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-rose-600 text-white text-[0.625rem] font-bold flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white rounded-2xl shadow-xl border border-surface-200 z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-surface-100 flex items-center justify-between">
                <span className="text-xs font-bold text-surface-900">Notifications ({unreadCount} unread)</span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 text-[0.7rem] font-semibold text-brand-600 hover:underline"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-surface-100">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-xs text-surface-400">All caught up! No notifications.</div>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className={`px-4 py-3 text-xs ${n.isRead ? 'opacity-65' : 'bg-brand-50/30'}`}>
                      <p className="font-bold text-surface-900">{n.title}</p>
                      <p className="text-surface-600 mt-0.5">{n.message}</p>
                      <p className="text-[0.65rem] text-surface-400 mt-1">
                        {new Date(n.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <UserDropdown />
      </div>

      <QuickLaunchModal isOpen={quickLaunchOpen} onClose={() => setQuickLaunchOpen(false)} />
    </header>
  );
}
