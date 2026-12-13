import { useQuery } from '@tanstack/react-query'
import { Bell, LogOut } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'

import { SkipLink } from '@/components/SkipLink'
import { SupportButton } from '@/components/SupportButton'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { IdleTimeoutDialog } from '@/features/auth/IdleTimeoutDialog'
import { meQuery } from '@/features/auth/session'
import { useLogout } from '@/features/auth/useLogout'
import { NAV, type NavItem } from '@/features/portals/nav'
import { ROLE_LABEL, type Role } from '@/lib/roles'
import { cn } from 'cn'

function navClass({ isActive }: { isActive: boolean }) {
  return cn(
    'inline-flex h-11 items-center gap-2 rounded-md px-3 text-sm font-medium whitespace-nowrap',
    isActive
      ? 'bg-secondary text-secondary-foreground'
      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
  )
}

function TopNav({ items, className }: { items: NavItem[]; className?: string }) {
  return (
    <nav aria-label="Điều hướng chính" className={className}>
      <ul className="flex gap-1 overflow-x-auto">
        {items.map((item) => (
          <li key={item.to}>
            {/* NavLink tự gắn aria-current="page" cho mục đang mở. */}
            <NavLink to={item.to} end={item.end ?? false} className={navClass}>
              <item.icon className="size-4" aria-hidden />
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** Thanh điều hướng dưới cùng cho nhân viên trên điện thoại (SCR-EMP-01). */
function BottomNav({ items }: { items: NavItem[] }) {
  return (
    <nav aria-label="Điều hướng chính" className="fixed inset-x-0 bottom-0 z-40 border-t bg-card md:hidden">
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end ?? false}
              className={({ isActive }) =>
                cn(
                  // Icon cùng một hàng, chữ căn giữa: nhãn dài ("Tự đánh giá") xuống dòng ở màn hẹp.
                  'flex min-h-14 flex-col items-center justify-start gap-0.5 px-1 pt-2 pb-1 text-[0.7rem] font-medium',
                  isActive ? 'text-primary' : 'text-muted-foreground',
                )
              }
            >
              <item.icon className="size-5 shrink-0" aria-hidden />
              <span className="text-center leading-tight">{item.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** Khung chung của 4 cổng sau khi đăng nhập. Loader của route đã chặn sai vai trò. */
export function PortalLayout({ role }: { role: Role }) {
  const { data: me } = useQuery(meQuery)
  const logout = useLogout()
  if (!me) return null

  const items = NAV[role]
  const employee = role === 'EMPLOYEE'

  return (
    <div className={cn('flex min-h-dvh flex-col', employee && 'pb-16 md:pb-0')}>
      <SkipLink />
      <header className="sticky top-0 z-30 border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2">
          <div className="flex min-w-0 items-center gap-3">
            <span className="font-bold text-primary">WorkWell</span>
            <span className="hidden truncate text-sm text-muted-foreground sm:inline">
              {ROLE_LABEL[role]} · {me.fullName}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {/* Chuông thông báo sẽ nối với GET /notifications và luồng /notifications/stream. */}
            <Button
              variant="ghost"
              size="icon"
              disabled
              className="hidden sm:inline-flex"
              aria-label="Thông báo (sắp có)"
              title="Thông báo (sắp có)"
            >
              <Bell aria-hidden />
            </Button>
            <ThemeToggle />
            <SupportButton />
            <Button variant="ghost" onClick={() => logout.mutate()} disabled={logout.isPending}>
              <LogOut aria-hidden />
              <span className="hidden sm:inline">Đăng xuất</span>
              <span className="sr-only sm:hidden">Đăng xuất</span>
            </Button>
          </div>
        </div>
        <div className={cn('mx-auto max-w-6xl px-4 pb-2', employee && 'hidden md:block')}>
          <TopNav items={items} />
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none">
        <Outlet />
      </main>
      {employee ? <BottomNav items={items} /> : null}
      <IdleTimeoutDialog idleSeconds={me.idleTimeoutSeconds} />
    </div>
  )
}
