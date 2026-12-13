import type { QueryClient } from '@tanstack/react-query'
import { Navigate, type RouteObject } from 'react-router'

import { Loading, NotFound, RouteError } from '@/components/RouteStatus'
import { AssessmentPage } from '@/features/assessment/AssessmentPage'
import { ActivatePage } from '@/features/auth/ActivatePage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { homeRedirect, redirectIfSignedIn, requireRole } from '@/features/auth/session'
import { ChatPage } from '@/features/chat/ChatPage'
import { ComingSoon } from '@/features/portals/ComingSoon'
import { EmployeeHome } from '@/features/portals/EmployeeHome'
import { SupportPage } from '@/features/support/SupportPage'
import { PortalLayout } from '@/layouts/PortalLayout'
import { PublicLayout } from '@/layouts/PublicLayout'
import { ROLE_PREFIX, type Role } from '@/lib/roles'

/** Một trang tạm: `path` tương đối trong cổng, mã màn hình và tiêu đề ở docs/07 mục 2. */
function soon(path: string, code: string, title: string): RouteObject {
  const element = <ComingSoon code={code} title={title} />
  return path === '' ? { index: true, element } : { path, element }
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
      soon('progress', 'SCR-EMP-04', 'Lịch hẹn & Tiến trình'),
      soon('relax', 'SCR-EMP-05', 'Thư giãn 1 phút'),
      soon('certificates', 'SCR-EMP-05', 'Chứng chỉ thư giãn'),
      soon('settings', 'SCR-EMP-12', 'Cài đặt cá nhân'),
    ]),
    portal(queryClient, 'PSYCHOLOGIST', [
      soon('', 'SCR-PSY-01', 'Bảng điều khiển'),
      soon('cases/:caseId', 'SCR-PSY-02', 'Hồ sơ nhân viên'),
      soon('cases/:caseId/submissions/:submissionId', 'SCR-PSY-03', 'Phiên chat và bài đánh giá'),
      soon('erasure-requests', 'SCR-PSY-05', 'Yêu cầu xóa sớm'),
    ]),
    portal(queryClient, 'MANAGER', [
      { index: true, element: <Navigate to="dashboard" replace /> },
      soon('dashboard', 'SCR-MGR-01', 'Dashboard ẩn danh'),
    ]),
    portal(queryClient, 'ADMIN', [
      soon('', 'SCR-ADM-01', 'Tổng quan quản trị'),
      soon('sos-monitor', 'SCR-ADM-01', 'Ca SOS quá hạn'),
      soon('users', 'SCR-ADM-02', 'Quản trị nhân sự'),
      soon('departments', 'SCR-ADM-03', 'Phòng ban & Khối'),
      soon('erasure-requests', 'SCR-ADM-04', 'Yêu cầu xóa sớm'),
      soon('config', 'SCR-ADM-05', 'Cấu hình hệ thống'),
      soon('audit-logs', 'SCR-ADM-05', 'Nhật ký hệ thống'),
    ]),
  ]
}
