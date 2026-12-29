import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { RequireAuth } from './RequireAuth';
import { RequireAdmin } from './RequireAdmin';
import { RequireToolsAccess } from './RequireToolsAccess';
import { RequireWorkplaceAccess } from './RequireWorkplaceAccess';
import { RequireVehicleAccess } from './RequireVehicleAccess';
import { RequireGatepassAccess } from './RequireGatepassAccess';
import { RequireHelpdeskAccess } from './RequireHelpdeskAccess';
import { RequireFeedbackAccess } from './RequireFeedbackAccess';
import { PublicOnly } from './PublicOnly';
import { AppLayout } from '../components/layout/AppLayout';

// Lazy-loaded Route Pages (Code Splitting for fast initial load)
const LandingPage = lazy(() => import('../pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const LoginPage = lazy(() => import('../pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })));
const DashboardPage = lazy(() => import('../pages/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const PersonalLinksPage = lazy(() => import('../pages/personal-links/PersonalLinksPage').then((m) => ({ default: m.PersonalLinksPage })));
const WorkplacePage = lazy(() => import('../pages/workplace/WorkplacePage').then((m) => ({ default: m.WorkplacePage })));
const ToolsPage = lazy(() => import('../pages/tools/ToolsPage').then((m) => ({ default: m.ToolsPage })));
const VehicleUserPage = lazy(() => import('../pages/vehicles/VehicleUserPage').then((m) => ({ default: m.VehicleUserPage })));
const VehicleGmaPage = lazy(() => import('../pages/vehicles/VehicleGmaPage').then((m) => ({ default: m.VehicleGmaPage })));
const VehicleViPage = lazy(() => import('../pages/vehicles/VehicleViPage').then((m) => ({ default: m.VehicleViPage })));
const GatePassSecurityPage = lazy(() => import('../pages/gatepass/GatePassSecurityPage').then((m) => ({ default: m.GatePassSecurityPage })));
const GatePassDepartmentPage = lazy(() => import('../pages/gatepass/GatePassDepartmentPage').then((m) => ({ default: m.GatePassDepartmentPage })));
const GatePassReportsPage = lazy(() => import('../pages/gatepass/GatePassReportsPage').then((m) => ({ default: m.GatePassReportsPage })));
const HelpdeskUserPage = lazy(() => import('../pages/helpdesk/HelpdeskUserPage').then((m) => ({ default: m.HelpdeskUserPage })));
const HelpdeskAssignedPage = lazy(() => import('../pages/helpdesk/HelpdeskAssignedPage').then((m) => ({ default: m.HelpdeskAssignedPage })));
const HelpdeskAdminPage = lazy(() => import('../pages/helpdesk/HelpdeskAdminPage').then((m) => ({ default: m.HelpdeskAdminPage })));
const FeedbackAdminPage = lazy(() => import('../pages/feedback/FeedbackAdminPage').then((m) => ({ default: m.FeedbackAdminPage })));
const ExtensionPage = lazy(() => import('../pages/ext/ExtensionPage').then((m) => ({ default: m.ExtensionPage })));
const ForbiddenPage = lazy(() => import('../pages/errors/ForbiddenPage').then((m) => ({ default: m.ForbiddenPage })));
const NotFoundPage = lazy(() => import('../pages/errors/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));
const PortalDetailPage = lazy(() => import('../pages/portals/PortalDetailPage').then((m) => ({ default: m.PortalDetailPage })));

// Lazy-loaded Admin Sub-pages
const AdminLayout = lazy(() => import('../pages/admin/AdminLayout').then((m) => ({ default: m.AdminLayout })));
const AdminOverviewPage = lazy(() => import('../pages/admin/AdminOverviewPage').then((m) => ({ default: m.AdminOverviewPage })));
const AdminPortalsPage = lazy(() => import('../pages/admin/AdminPortalsPage').then((m) => ({ default: m.AdminPortalsPage })));
const AdminUsersPage = lazy(() => import('../pages/admin/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage })));
const AdminPermissionsPage = lazy(() => import('../pages/admin/AdminPermissionsPage').then((m) => ({ default: m.AdminPermissionsPage })));
const AdminPersonalLinksPage = lazy(() => import('../pages/admin/AdminPersonalLinksPage').then((m) => ({ default: m.AdminPersonalLinksPage })));
const AdminWorkplacePage = lazy(() => import('../pages/admin/AdminWorkplacePage').then((m) => ({ default: m.AdminWorkplacePage })));
const AdminAuditPage = lazy(() => import('../pages/admin/AdminAuditPage').then((m) => ({ default: m.AdminAuditPage })));
const AdminEmailBuilderPage = lazy(() => import('../pages/admin/AdminEmailBuilderPage').then((m) => ({ default: m.AdminEmailBuilderPage })));
const AdminPortalDetailPage = lazy(() => import('../pages/admin/AdminPortalDetailPage').then((m) => ({ default: m.AdminPortalDetailPage })));

function PageLoader() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-brand-200 border-t-brand-600 rounded-full animate-spin" />
    </div>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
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
            <Route element={<RequireHelpdeskAccess role="requester" />}>
              <Route path="/helpdesk/my" element={<HelpdeskUserPage />} />
            </Route>
            <Route element={<RequireHelpdeskAccess role="technician" />}>
              <Route path="/helpdesk/assigned" element={<HelpdeskAssignedPage />} />
            </Route>
            <Route element={<RequireHelpdeskAccess role="coordinator" />}>
              <Route path="/helpdesk/admin" element={<HelpdeskAdminPage />} />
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
    </Suspense>
  );
}
