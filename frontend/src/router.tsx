import type { QueryClient } from '@tanstack/react-query'
import type { ComponentType } from 'react'
import { Navigate, redirect, type RouteObject } from 'react-router'

import { Loading, NotFound, RouteError } from '@/components/RouteStatus'
import { ActivatePage } from '@/features/auth/ActivatePage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { homeRedirect, redirectIfSignedIn, requireRole } from '@/features/auth/session'
import { chatPath } from '@/features/chat/paths'
import { SupportPage } from '@/features/support/SupportPage'
import { PortalLayout } from '@/layouts/PortalLayout'
import { PublicLayout } from '@/layouts/PublicLayout'
import { aiChatEnabled } from '@/lib/features'
import { ROLE_PREFIX, type Role } from '@/lib/roles'

/**
 * Trang trong cổng được tải khi cần: người dùng chỉ tải mã của cổng mình, và trang đăng nhập
 * mở nhanh hơn. Trang công khai (đăng nhập, hỗ trợ khẩn cấp) vẫn nằm trong gói chính để mở
 * được ngay cả khi mạng chập chờn.
 */
function page<M>(load: () => Promise<M>, pick: (module: M) => ComponentType) {
  return { lazy: async () => ({ Component: pick(await load()) }) }
}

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

/** Chat AI, hoặc khi chat đang ẩn (D52): trang phiên cũ, và link chat cũ được đưa tới đúng chỗ. */
function chatRoutes(): RouteObject[] {
  if (aiChatEnabled()) {
    return [
      // Tham số tùy chọn: phiên mới tạo nhận id mà trang không bị gắn lại (luồng trả lời không bị ngắt).
      {
        path: 'chat/:sessionId?',
        ...page(
          () => import('@/features/chat/ChatPage'),
          (m) => m.ChatPage,
        ),
      },
    ]
  }
  return [
    {
      path: 'chat/:sessionId?',
      loader: ({ params }) => redirect(params.sessionId ? chatPath(params.sessionId) : '/employee/assessment'),
    },
    {
      path: 'chat-history/:sessionId?',
      ...page(
        () => import('@/features/chat/ChatArchivePage'),
        (m) => m.ChatArchivePage,
      ),
    },
  ]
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
      {
        index: true,
        ...page(
          () => import('@/features/portals/EmployeeHome'),
          (m) => m.EmployeeHome,
        ),
      },
      ...chatRoutes(),
      {
        path: 'assessment',
        ...page(
          () => import('@/features/assessment/AssessmentPage'),
          (m) => m.AssessmentPage,
        ),
      },
      {
        path: 'progress',
        ...page(
          () => import('@/features/progress/ProgressPage'),
          (m) => m.ProgressPage,
        ),
      },
      {
        path: 'relax',
        ...page(
          () => import('@/features/relax/RelaxPage'),
          (m) => m.RelaxPage,
        ),
      },
      {
        path: 'relax/:activity',
        ...page(
          () => import('@/features/relax/ExercisePage'),
          (m) => m.ExercisePage,
        ),
      },
      {
        path: 'certificates',
        ...page(
          () => import('@/features/relax/CertificatesPage'),
          (m) => m.CertificatesPage,
        ),
      },
      {
        path: 'games',
        ...page(
          () => import('@/features/games/GamesPage'),
          (m) => m.GamesPage,
        ),
      },
      {
        path: 'games/blend-your-mood',
        ...page(
          () => import('@/features/games/BlendPage'),
          (m) => m.BlendPage,
        ),
      },
      {
        path: 'games/energy-map',
        ...page(
          () => import('@/features/games/EnergyMapPage'),
          (m) => m.EnergyMapPage,
        ),
      },
      {
        path: 'games/fortune',
        ...page(
          () => import('@/features/games/FortunePage'),
          (m) => m.FortunePage,
        ),
      },
      {
        path: 'games/mini-garden',
        ...page(
          () => import('@/features/games/mini-garden/MiniGardenPage'),
          (m) => m.MiniGardenPage,
        ),
      },
      {
        path: 'games/secret-garden',
        ...page(
          () => import('@/features/games/garden/SecretGardenPage'),
          (m) => m.SecretGardenPage,
        ),
      },
      {
        path: 'games/dear-little-me',
        ...page(
          () => import('@/features/games/dear-little-me/DearLittleMePage'),
          (m) => m.DearLittleMePage,
        ),
      },
      {
        path: 'settings',
        ...page(
          () => import('@/features/settings/SettingsPage'),
          (m) => m.SettingsPage,
        ),
      },
    ]),
    portal(queryClient, 'PSYCHOLOGIST', [
      {
        index: true,
        ...page(
          () => import('@/features/psychologist/DashboardPage'),
          (m) => m.DashboardPage,
        ),
      },
      {
        path: 'sos-escalations/:id',
        ...page(
          () => import('@/features/psychologist/SosEscalationPage'),
          (m) => m.SosEscalationPage,
        ),
      },
      {
        path: 'cases/:caseId',
        ...page(
          () => import('@/features/psychologist/CasePage'),
          (m) => m.CasePage,
        ),
      },
      {
        path: 'cases/:caseId/submissions/:submissionId',
        ...page(
          () => import('@/features/psychologist/SubmissionPage'),
          (m) => m.SubmissionPage,
        ),
      },
      {
        path: 'erasure-requests',
        ...page(
          () => import('@/features/psychologist/ErasurePage'),
          (m) => m.ErasurePage,
        ),
      },
    ]),
    portal(queryClient, 'MANAGER', [
      { index: true, element: <Navigate to="dashboard" replace /> },
      {
        path: 'dashboard',
        ...page(
          () => import('@/features/manager/DashboardPage'),
          (m) => m.ManagerDashboardPage,
        ),
      },
    ]),
    portal(queryClient, 'ADMIN', [
      {
        index: true,
        ...page(
          () => import('@/features/admin/OverviewPage'),
          (m) => m.AdminOverviewPage,
        ),
      },
      {
        path: 'sos-monitor',
        ...page(
          () => import('@/features/admin/SosMonitorPage'),
          (m) => m.SosMonitorPage,
        ),
      },
      {
        path: 'users',
        ...page(
          () => import('@/features/admin/users/UsersPage'),
          (m) => m.UsersPage,
        ),
      },
      {
        path: 'users/new',
        ...page(
          () => import('@/features/admin/users/NewUserPage'),
          (m) => m.NewUserPage,
        ),
      },
      {
        path: 'users/import',
        ...page(
          () => import('@/features/admin/users/ImportPage'),
          (m) => m.ImportPage,
        ),
      },
      {
        path: 'users/:id',
        ...page(
          () => import('@/features/admin/users/UserDetailPage'),
          (m) => m.UserDetailPage,
        ),
      },
      {
        path: 'departments',
        ...page(
          () => import('@/features/admin/DepartmentsPage'),
          (m) => m.DepartmentsPage,
        ),
      },
      {
        path: 'erasure-requests',
        ...page(
          () => import('@/features/admin/ErasureRequestsPage'),
          (m) => m.ErasureRequestsPage,
        ),
      },
      {
        path: 'config',
        ...page(
          () => import('@/features/admin/config/ConfigPage'),
          (m) => m.ConfigPage,
        ),
      },
      {
        path: 'audit-logs',
        ...page(
          () => import('@/features/admin/AuditLogPage'),
          (m) => m.AuditLogPage,
        ),
      },
    ]),
  ]
}
