import { useQuery } from '@tanstack/react-query'
import { NavLink, Outlet } from 'react-router'

import { AccountMenu } from '@/components/AccountMenu'
import { Brand } from '@/components/Brand'
import { DemoNotice } from '@/components/DemoNotice'
import { SeaIcon } from '@/components/SeaIcon'
import { SkipLink } from '@/components/SkipLink'
import { SupportButton } from '@/components/SupportButton'
import { ThemeToggle } from '@/components/ThemeToggle'
import { IdleTimeoutDialog } from '@/features/auth/IdleTimeoutDialog'
import { meQuery } from '@/features/auth/session'
import { NotificationBell } from '@/features/notifications/NotificationBell'
import { NAV, type NavItem } from '@/features/portals/nav'
import type { Role } from '@/lib/roles'
import { cn } from 'cn'

function NavIcon({ item, className }: { item: NavItem; className?: string }) {
  return item.art ? (
    <SeaIcon name={item.art} className={className} />
  ) : (
    <item.icon className={cn('size-4', className)} aria-hidden />
  )
}

function navClass({ isActive }: { isActive: boolean }) {
  return cn(
    'inline-flex h-11 items-center gap-2 rounded-lg px-3 font-display font-semibold whitespace-nowrap',
    isActive
      ? 'bg-primary text-primary-foreground shadow-[0_3px_0_0_rgb(0_0_0/0.25)]'
      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
  )
}

function TopNav({ items, className }: { items: NavItem[]; className?: string }) {
  return (
    <nav aria-label="Điều hướng chính" className={className}>
      <ul className="flex gap-1 overflow-x-auto pb-1">
        {items.map((item) => (
          <li key={item.to}>
            {/* NavLink tự gắn aria-current="page" cho mục đang mở. */}
            <NavLink to={item.to} end={item.end ?? false} className={navClass}>
              <NavIcon item={item} />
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
    <nav aria-label="Điều hướng chính" className="fixed inset-x-0 bottom-0 z-40 border-t bg-header md:hidden">
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end ?? false}
              className={({ isActive }) =>
                cn(
                  // Icon cùng một hàng, chữ căn giữa: nhãn dài ("Tự đánh giá") xuống dòng ở màn hẹp.
                  'group flex min-h-15 flex-col items-center justify-start gap-0.5 px-0.5 pt-1.5 pb-1 font-display text-[0.7rem] font-semibold',
                  isActive ? 'text-heading' : 'text-muted-foreground',
                )
              }
            >
              <span className="grid h-8 w-11 place-content-center rounded-full group-aria-[current=page]:bg-secondary">
                <NavIcon item={item} className="size-6" />
              </span>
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
  if (!me) return null

  const items = NAV[role]
  const employee = role === 'EMPLOYEE'

  return (
    <div className={cn('flex min-h-dvh flex-col', employee && 'pb-16 md:pb-0')}>
      <SkipLink />
      <DemoNotice />
      <header className="sticky top-0 z-30 border-b bg-header">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2">
          <Brand />
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            <NotificationBell />
            <ThemeToggle />
            <SupportButton />
            <AccountMenu role={role} fullName={me.fullName} email={me.email} />
          </div>
        </div>
        <div className={cn('mx-auto max-w-6xl px-4 pb-1', employee && 'hidden md:block')}>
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
