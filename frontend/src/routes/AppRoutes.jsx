import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { RequireAuth } from './RequireAuth';
import { RequireAdmin } from './RequireAdmin';
import { RequireToolsAccess } from './RequireToolsAccess';
import { RequireWorkplaceAccess } from './RequireWorkplaceAccess';
import { RequireVehicleAccess } from './RequireVehicleAccess';
import { RequireGatepassAccess } from './RequireGatepassAccess';
import { RequireFeedbackAccess } from './RequireFeedbackAccess';
import { PublicOnly } from './PublicOnly';
import { AppLayout } from '../components/layout/AppLayout';

// Pages
import { LandingPage } from '../pages/LandingPage';
import { LoginPage } from '../pages/auth/LoginPage';
import { DashboardPage } from '../pages/dashboard/DashboardPage';
import { PersonalLinksPage } from '../pages/personal-links/PersonalLinksPage';
import { WorkplacePage } from '../pages/workplace/WorkplacePage';
import { ToolsPage } from '../pages/tools/ToolsPage';
import { VehicleUserPage } from '../pages/vehicles/VehicleUserPage';
import { VehicleGmaPage } from '../pages/vehicles/VehicleGmaPage';
import { VehicleViPage } from '../pages/vehicles/VehicleViPage';
import { GatePassSecurityPage } from '../pages/gatepass/GatePassSecurityPage';
import { GatePassDepartmentPage } from '../pages/gatepass/GatePassDepartmentPage';
import { GatePassReportsPage } from '../pages/gatepass/GatePassReportsPage';
import { FeedbackAdminPage } from '../pages/feedback/FeedbackAdminPage';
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
import { AdminWorkplacePage } from '../pages/admin/AdminWorkplacePage';
import { AdminAuditPage } from '../pages/admin/AdminAuditPage';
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
          <Route element={<RequireWorkplaceAccess />}>
            <Route path="/workplace" element={<WorkplacePage />} />
          </Route>
          <Route element={<RequireVehicleAccess role="user" />}>
            <Route path="/vehicles/book" element={<VehicleUserPage />} />
          </Route>
          <Route element={<RequireVehicleAccess role="gma" />}>
            <Route path="/vehicles/gma" element={<VehicleGmaPage />} />
          </Route>
          <Route element={<RequireVehicleAccess role="vi" />}>
            <Route path="/vehicles/vi" element={<VehicleViPage />} />
          </Route>
          <Route element={<RequireGatepassAccess role="security" />}>
            <Route path="/gatepass/security" element={<GatePassSecurityPage />} />
          </Route>
          <Route element={<RequireGatepassAccess role="department" />}>
            <Route path="/gatepass/department" element={<GatePassDepartmentPage />} />
          </Route>
          <Route element={<RequireGatepassAccess role="reports" />}>
            <Route path="/gatepass/reports" element={<GatePassReportsPage />} />
          </Route>
          <Route element={<RequireToolsAccess />}>
            <Route path="/tools" element={<ToolsPage />} />
          </Route>
          <Route element={<RequireFeedbackAccess />}>
            <Route path="/feedback" element={<FeedbackAdminPage />} />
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
              <Route path="workplace" element={<AdminWorkplacePage />} />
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
