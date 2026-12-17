import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { AppSidebar } from './AppSidebar';
import { AppHeader } from './AppHeader';
import { ReauthModal } from '../vault/ReauthModal';

export function AppLayout({ headerSearchSlot }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-surface-50 text-surface-900 flex">
      {/* Sidebar Drawer */}
      <AppSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Main Content Area (Offset by 64px on lg+ screens) */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64 transition-all duration-300">
        <AppHeader
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          headerSearchSlot={headerSearchSlot}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto animate-in fade-in duration-200">
          <Outlet />
        </main>
      </div>

      {/* Global Re-Authentication Modal for Vault Operations */}
      <ReauthModal />
    </div>
  );
}
