import {
  Bot,
  Building2,
  ChartColumn,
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
import { aiChatEnabled } from '@/lib/features'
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
 * "Trò chuyện" là bài tự đánh giá (D53), giữ đường dẫn cũ vì thông báo mời của backend trỏ tới đó.
 */
const NAV: Record<Role, NavItem[]> = {
  EMPLOYEE: [
    { to: '/employee', label: 'Trang chủ', icon: House, art: 'boat', end: true },
    { to: '/employee/assessment', label: 'Trò chuyện', icon: MessageCircle, art: 'letter' },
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

/** Chỉ có khi bật lại chat AI (D52); tên khác "Trò chuyện" để không có hai mục trùng tên. */
const AI_CHAT: NavItem = { to: '/employee/chat', label: 'Trợ lý AI', icon: Bot, art: 'scroll' }

export function navItems(role: Role): NavItem[] {
  const items = NAV[role]
  return role === 'EMPLOYEE' && aiChatEnabled() ? items.toSpliced(2, 0, AI_CHAT) : items
}
