import React, { useState, useEffect, useCallback } from 'react';
import { Menu, Megaphone, Bell, Sparkles } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { UserDropdown } from './UserDropdown';
import { api } from '../../services/api';

export function AppHeader({ onToggleSidebar, headerSearchSlot }) {
  const location = useLocation();
  const [announcement, setAnnouncement] = useState(null);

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
    if (pathname.startsWith('/crushing')) return 'Sugarcane Crushing Analytics';
    if (pathname.startsWith('/central-portal')) return 'Central Portal — Multi-Division Production';
    // if (pathname.startsWith('/attendance')) return 'Biometric Attendance Calendar';
    if (pathname.startsWith('/tools')) return 'Enterprise Tools Gateway';
    if (pathname.startsWith('/admin/overview')) return 'Admin Overview';
    if (pathname.startsWith('/admin/portals')) return 'Portals Management';
    if (pathname.startsWith('/admin/users')) return 'User Accounts & Profile Directory';
    if (pathname.startsWith('/admin/permissions')) return 'Access Permissions Matrix';
    if (pathname.startsWith('/admin/personal-links')) return 'User Personal Links Oversight';
    if (pathname.startsWith('/admin/notifications')) return 'Daily Crushing Notifications';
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
    <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-md border-b border-surface-200/80 px-4 sm:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="p-2 -ml-2 rounded-xl text-surface-500 hover:text-surface-900 hover:bg-surface-100 lg:hidden"
          aria-label="Toggle navigation drawer"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div>
          <h2 className="text-base sm:text-lg font-bold text-surface-900 tracking-tight leading-none whitespace-nowrap">{title}</h2>
        </div>
      </div>

      {/* Marquee Right-to-Left Announcement Ticker in Empty Space */}
      {announcement?.enabled && announcement?.text ? (
        <div className={`flex-1 max-w-2xl mx-2 sm:mx-4 overflow-hidden hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-2xl border shadow-soft-sm group ${tone.container}`}>
          <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase tracking-wider shrink-0 shadow-xs ${tone.badge}`}>
            <Megaphone className="w-3 h-3 animate-pulse" />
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

      <div className="flex items-center gap-3 sm:gap-4 shrink-0">
        {headerSearchSlot && (
          <div className="w-48 sm:w-72 lg:w-96">
            {headerSearchSlot}
          </div>
        )}
        <UserDropdown />
      </div>
    </header>
  );
}
