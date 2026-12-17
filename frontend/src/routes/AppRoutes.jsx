import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { RequireAuth } from './RequireAuth';
import { RequireAdmin } from './RequireAdmin';
import { RequireCrushingAccess } from './RequireCrushingAccess';
// import { RequireAttendanceAccess } from './RequireAttendanceAccess';
import { RequireToolsAccess } from './RequireToolsAccess';
import { RequireCentralPortalAccess } from './RequireCentralPortalAccess';
import { PublicOnly } from './PublicOnly';
import { AppLayout } from '../components/layout/AppLayout';

// Pages
import { LandingPage } from '../pages/LandingPage';
import { LoginPage } from '../pages/auth/LoginPage';
import { DashboardPage } from '../pages/dashboard/DashboardPage';
import { PersonalLinksPage } from '../pages/personal-links/PersonalLinksPage';
import { CrushingAnalyticsPage } from '../pages/crushing/CrushingAnalyticsPage';
// import { MyAttendancePage } from '../pages/attendance/MyAttendancePage';
import { ToolsPage } from '../pages/tools/ToolsPage';
import { CentralPortalPage } from '../pages/CentralPortalPage';
import { ExtensionPage } from '../pages/ext/ExtensionPage';
import { ForbiddenPage } from '../pages/errors/ForbiddenPage';
import { NotFoundPage } from '../pages/errors/NotFoundPage';

// Admin Sub-pages
import { AdminLayout } from '../pages/admin/AdminLayout';
import { AdminOverviewPage } from '../pages/admin/AdminOverviewPage';
import { AdminPortalsPage } from '../pages/admin/AdminPortalsPage';
import { AdminUsersPage } from '../pages/admin/AdminUsersPage';
import { AdminPermissionsPage } from '../pages/admin/AdminPermissionsPage';
import { AdminPersonalLinksPage } from '../pages/admin/AdminPersonalLinksPage';
import { AdminAuditPage } from '../pages/admin/AdminAuditPage';
import { AdminNotificationPage } from '../pages/admin/AdminNotificationPage';
import { AdminEmailBuilderPage } from '../pages/admin/AdminEmailBuilderPage';
import { AdminPortalDetailPage } from '../pages/admin/AdminPortalDetailPage';
import { PortalDetailPage } from '../pages/portals/PortalDetailPage';

export function AppRoutes() {
  return (
    <Routes>
      {/* Public Landing Page */}
      <Route path="/" element={<LandingPage />} />

      {/* Public Only (Redirects authenticated users to /dashboard) */}
      <Route element={<PublicOnly />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>

      {/* Public Utility */}
      <Route path="/ext" element={<ExtensionPage />} />

      {/* Protected Workspace (Requires valid login & verified MFA) */}
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/portals/:id" element={<PortalDetailPage />} />
          <Route path="/personal-links" element={<PersonalLinksPage />} />
          <Route element={<RequireCrushingAccess />}>
            <Route path="/crushing" element={<CrushingAnalyticsPage />} />
          </Route>
          {/* Attendance route commented out
          <Route element={<RequireAttendanceAccess />}>
            <Route path="/attendance" element={<MyAttendancePage />} />
          </Route>
          */}
          <Route element={<RequireToolsAccess />}>
            <Route path="/tools" element={<ToolsPage />} />
          </Route>
          <Route element={<RequireCentralPortalAccess />}>
            <Route path="/central-portal" element={<CentralPortalPage />} />
          </Route>
          <Route path="/unauthorized" element={<ForbiddenPage />} />

          {/* Strict Admin Route Guard (Blocks non-admins with 403 Forbidden) */}
          <Route element={<RequireAdmin />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Navigate to="/admin/overview" replace />} />
              <Route path="overview" element={<AdminOverviewPage />} />
              <Route path="portals" element={<AdminPortalsPage />} />
              <Route path="portals/:id" element={<AdminPortalDetailPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="permissions" element={<AdminPermissionsPage />} />
              <Route path="personal-links" element={<AdminPersonalLinksPage />} />
              <Route path="notifications" element={<AdminNotificationPage />} />
              <Route path="email-builder" element={<AdminEmailBuilderPage />} />
              <Route path="audit" element={<AdminAuditPage />} />
            </Route>
          </Route>
        </Route>
      </Route>

      {/* Catch-all 404 */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
