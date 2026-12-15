import type { QueryClient } from '@tanstack/react-query'
import { Navigate, type RouteObject } from 'react-router'

import { Loading, NotFound, RouteError } from '@/components/RouteStatus'
import { AuditLogPage } from '@/features/admin/AuditLogPage'
import { ConfigPage } from '@/features/admin/config/ConfigPage'
import { DepartmentsPage } from '@/features/admin/DepartmentsPage'
import { ErasureRequestsPage } from '@/features/admin/ErasureRequestsPage'
import { AdminOverviewPage } from '@/features/admin/OverviewPage'
import { SosMonitorPage } from '@/features/admin/SosMonitorPage'
import { ImportPage } from '@/features/admin/users/ImportPage'
import { NewUserPage } from '@/features/admin/users/NewUserPage'
import { UserDetailPage } from '@/features/admin/users/UserDetailPage'
import { UsersPage } from '@/features/admin/users/UsersPage'
import { AssessmentPage } from '@/features/assessment/AssessmentPage'
import { ActivatePage } from '@/features/auth/ActivatePage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { homeRedirect, redirectIfSignedIn, requireRole } from '@/features/auth/session'
import { ChatPage } from '@/features/chat/ChatPage'
import { ManagerDashboardPage } from '@/features/manager/DashboardPage'
import { EmployeeHome } from '@/features/portals/EmployeeHome'
import { BlendPage } from '@/features/games/BlendPage'
import { EnergyMapPage } from '@/features/games/EnergyMapPage'
import { FortunePage } from '@/features/games/FortunePage'
import { DearLittleMePage } from '@/features/games/dear-little-me/DearLittleMePage'
import { SecretGardenPage } from '@/features/games/garden/SecretGardenPage'
import { MiniGardenPage } from '@/features/games/MiniGardenPage'
import { ProgressPage } from '@/features/progress/ProgressPage'
import { CertificatesPage } from '@/features/relax/CertificatesPage'
import { ExercisePage } from '@/features/relax/ExercisePage'
import { RelaxPage } from '@/features/relax/RelaxPage'
import { CasePage } from '@/features/psychologist/CasePage'
import { DashboardPage } from '@/features/psychologist/DashboardPage'
import { ErasurePage } from '@/features/psychologist/ErasurePage'
import { SosEscalationPage } from '@/features/psychologist/SosEscalationPage'
import { SubmissionPage } from '@/features/psychologist/SubmissionPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { SupportPage } from '@/features/support/SupportPage'
import { PortalLayout } from '@/layouts/PortalLayout'
import { PublicLayout } from '@/layouts/PublicLayout'
import { ROLE_PREFIX, type Role } from '@/lib/roles'

function portal(queryClient: QueryClient, role: Role, children: RouteObject[]): RouteObject {
  return {
    path: ROLE_PREFIX[role],
    loader: requireRole(queryClient, role),
    element: <PortalLayout role={role} />,
    errorElement: <RouteError />,
    hydrateFallbackElement: <Loading />,
    children: [...children, { path: '*', element: <NotFound /> }],
  }
}

/**
 * Bản đồ route. Các đường dẫn trùng với URL backend gửi trong email (`/activate`, `/login`,
 * `/reset-password#token=`) và với `targetRoute` của thông báo, nên đổi ở đây phải đổi cả backend.
 */
export function createRoutes(queryClient: QueryClient): RouteObject[] {
  return [
    {
      path: '/',
      loader: homeRedirect(queryClient),
      errorElement: <RouteError />,
      hydrateFallbackElement: <Loading />,
    },
    {
      element: <PublicLayout />,
      errorElement: <RouteError />,
      hydrateFallbackElement: <Loading />,
      children: [
        { path: 'login', loader: redirectIfSignedIn(queryClient), element: <LoginPage /> },
        { path: 'activate', element: <ActivatePage /> },
        { path: 'forgot-password', element: <ForgotPasswordPage /> },
        { path: 'reset-password', element: <ResetPasswordPage /> },
        { path: 'support', element: <SupportPage /> },
        { path: '*', element: <NotFound /> },
      ],
    },
    portal(queryClient, 'EMPLOYEE', [
      { index: true, element: <EmployeeHome /> },
      // Tham số tùy chọn: phiên mới tạo nhận id mà trang không bị gắn lại (luồng trả lời không bị ngắt).
      { path: 'chat/:sessionId?', element: <ChatPage /> },
      { path: 'assessment', element: <AssessmentPage /> },
      { path: 'progress', element: <ProgressPage /> },
      { path: 'relax', element: <RelaxPage /> },
      { path: 'relax/:activity', element: <ExercisePage /> },
      { path: 'certificates', element: <CertificatesPage /> },
      { path: 'games/blend-your-mood', element: <BlendPage /> },
      { path: 'games/energy-map', element: <EnergyMapPage /> },
      { path: 'games/fortune', element: <FortunePage /> },
      { path: 'games/mini-garden', element: <MiniGardenPage /> },
      { path: 'games/secret-garden', element: <SecretGardenPage /> },
      { path: 'games/dear-little-me', element: <DearLittleMePage /> },
      { path: 'settings', element: <SettingsPage /> },
    ]),
    portal(queryClient, 'PSYCHOLOGIST', [
      { index: true, element: <DashboardPage /> },
      { path: 'sos-escalations/:id', element: <SosEscalationPage /> },
      { path: 'cases/:caseId', element: <CasePage /> },
      { path: 'cases/:caseId/submissions/:submissionId', element: <SubmissionPage /> },
      { path: 'erasure-requests', element: <ErasurePage /> },
    ]),
    portal(queryClient, 'MANAGER', [
      { index: true, element: <Navigate to="dashboard" replace /> },
      { path: 'dashboard', element: <ManagerDashboardPage /> },
    ]),
    portal(queryClient, 'ADMIN', [
      { index: true, element: <AdminOverviewPage /> },
      { path: 'sos-monitor', element: <SosMonitorPage /> },
      { path: 'users', element: <UsersPage /> },
      { path: 'users/new', element: <NewUserPage /> },
      { path: 'users/import', element: <ImportPage /> },
      { path: 'users/:id', element: <UserDetailPage /> },
      { path: 'departments', element: <DepartmentsPage /> },
      { path: 'erasure-requests', element: <ErasureRequestsPage /> },
      { path: 'config', element: <ConfigPage /> },
      { path: 'audit-logs', element: <AuditLogPage /> },
    ]),
  ]
}
