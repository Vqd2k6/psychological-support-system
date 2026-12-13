import {
  Building2,
  ChartColumn,
  ClipboardList,
  Eraser,
  House,
  LayoutDashboard,
  Leaf,
  MessageCircle,
  NotebookText,
  ScrollText,
  Settings,
  Siren,
  SlidersHorizontal,
  Users,
  type LucideIcon,
} from 'lucide-react'

import type { Role } from '@/lib/roles'

export type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  /** Chỉ sáng khi đúng đường dẫn này (trang chủ của cổng). */
  end?: boolean
}

/** Điều hướng của từng cổng, theo sơ đồ màn hình ở docs/07 mục 1. */
export const NAV: Record<Role, NavItem[]> = {
  EMPLOYEE: [
    { to: '/employee', label: 'Trang chủ', icon: House, end: true },
    { to: '/employee/chat', label: 'Trò chuyện', icon: MessageCircle },
    { to: '/employee/assessment', label: 'Tự đánh giá', icon: ClipboardList },
    { to: '/employee/progress', label: 'Tiến trình', icon: NotebookText },
    { to: '/employee/relax', label: 'Thư giãn', icon: Leaf },
    { to: '/employee/settings', label: 'Cài đặt', icon: Settings },
  ],
  PSYCHOLOGIST: [
    { to: '/psychologist', label: 'Bảng điều khiển', icon: LayoutDashboard, end: true },
    { to: '/psychologist/erasure-requests', label: 'Yêu cầu xóa sớm', icon: Eraser },
  ],
  MANAGER: [{ to: '/manager/dashboard', label: 'Dashboard', icon: ChartColumn }],
  ADMIN: [
    { to: '/admin', label: 'Tổng quan', icon: LayoutDashboard, end: true },
    { to: '/admin/sos-monitor', label: 'Ca SOS quá hạn', icon: Siren },
    { to: '/admin/users', label: 'Nhân sự', icon: Users },
    { to: '/admin/departments', label: 'Phòng ban', icon: Building2 },
    { to: '/admin/erasure-requests', label: 'Yêu cầu xóa sớm', icon: Eraser },
    { to: '/admin/config', label: 'Cấu hình', icon: SlidersHorizontal },
    { to: '/admin/audit-logs', label: 'Nhật ký', icon: ScrollText },
  ],
}
