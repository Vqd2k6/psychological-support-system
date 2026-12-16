import {
  Building2,
  ChartColumn,
  ClipboardList,
  Eraser,
  Gamepad2,
  House,
  LayoutDashboard,
  Leaf,
  MessageCircle,
  NotebookText,
  ScrollText,
  Siren,
  SlidersHorizontal,
  Users,
  type LucideIcon,
} from 'lucide-react'

import type { SeaIconName } from '@/components/SeaIcon'
import type { Role } from '@/lib/roles'

export type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  /** Icon giấy cắt thay cho icon nét (cổng Nhân viên, giao diện Seahorses đầy đủ). */
  art?: SeaIconName
  /** Chỉ sáng khi đúng đường dẫn này (trang chủ của cổng). */
  end?: boolean
}

/**
 * Điều hướng của từng cổng, theo sơ đồ màn hình ở docs/07 mục 1.
 * Nhân viên: Trò chơi có tab riêng như prototype Seahorses; Thông tin cá nhân nằm trong nút tài khoản (D50).
 */
export const NAV: Record<Role, NavItem[]> = {
  EMPLOYEE: [
    { to: '/employee', label: 'Trang chủ', icon: House, art: 'boat', end: true },
    { to: '/employee/chat', label: 'Trò chuyện', icon: MessageCircle, art: 'letter' },
    { to: '/employee/assessment', label: 'Tự đánh giá', icon: ClipboardList, art: 'scroll' },
    { to: '/employee/progress', label: 'Tiến trình', icon: NotebookText, art: 'anchor' },
    { to: '/employee/relax', label: 'Thư giãn', icon: Leaf, art: 'bubble' },
    { to: '/employee/games', label: 'Trò chơi', icon: Gamepad2, art: 'coral' },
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
