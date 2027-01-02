import React, { useState, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AppSidebar } from './AppSidebar';
import { AppHeader } from './AppHeader';
import { ReauthModal } from '../vault/ReauthModal';
import { applyDomTranslation } from '../../utils/autoTranslate';
import { useGsapReveal } from '../../utils/useGsapReveal';

export function AppLayout({ headerSearchSlot }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [lang, setLang] = useState(() => localStorage.getItem('rbpssk_lang') || 'en');
  const contentRef = useRef(null);
  const mainRef = useRef(null);
  const location = useLocation();
  useGsapReveal(mainRef, location.pathname);

  useEffect(() => {
    const onLang = (e) => setLang(e.detail || 'en');
    window.addEventListener('rbpssk:lang', onLang);
    return () => window.removeEventListener('rbpssk:lang', onLang);
  }, []);

  useEffect(() => {
    const root = contentRef.current;
    if (!root) return;

    let timer = setTimeout(() => {
      applyDomTranslation(root, lang);
    }, 120);

    if (lang === 'en') {
      return () => clearTimeout(timer);
    }

    const observer = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        applyDomTranslation(root, lang);
      }, 220);
    });

    observer.observe(root, { childList: true, subtree: true });
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [lang, location.pathname]);

  return (
    <div className="min-h-screen w-full max-w-full bg-surface-50 text-surface-900 flex overflow-x-clip">
      {/* Sidebar Drawer */}
      <AppSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Main Content Area (Offset by 16rem on lg+ screens) */}
      <div ref={contentRef} className="flex-1 flex flex-col min-w-0 w-full lg:pl-64 transition-all duration-300">
        <AppHeader
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          headerSearchSlot={headerSearchSlot}
        />

        <main ref={mainRef} className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[min(100%,84rem)] w-full mx-auto min-w-0">
          <Outlet />
        </main>
      </div>

      {/* Global Re-Authentication Modal for Vault Operations */}
      <ReauthModal />
    </div>
  );
}
