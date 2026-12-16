import { useQuery } from '@tanstack/react-query'
import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { type ReactElement, useState } from 'react'
import { NavLink, Outlet } from 'react-router'

import { AccountMenu } from '@/components/AccountMenu'
import { Brand } from '@/components/Brand'
import { DemoNotice } from '@/components/DemoNotice'
import { SeaIcon } from '@/components/SeaIcon'
import { SkipLink } from '@/components/SkipLink'
import { SupportButton } from '@/components/SupportButton'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { IdleTimeoutDialog } from '@/features/auth/IdleTimeoutDialog'
import { meQuery } from '@/features/auth/session'
import { NotificationBell } from '@/features/notifications/NotificationBell'
import { navItems, type NavItem } from '@/features/portals/nav'
import type { Role } from '@/lib/roles'
import { cn } from 'cn'

function NavIcon({ item, className }: { item: NavItem; className?: string }) {
  return item.art ? (
    <SeaIcon name={item.art} className={className} />
  ) : (
    <item.icon className={cn('size-4', className)} aria-hidden />
  )
}

/**
 * Lớp của một mục điều hướng, là chuỗi chứ không là hàm: Tooltip (Radix `asChild`) gộp className
 * thành chuỗi nên hàm `({ isActive })` của NavLink sẽ hỏng. Mục đang mở nhận diện qua `aria-current`.
 */
function navClass(collapsed: boolean) {
  return cn(
    'flex h-11 shrink-0 items-center gap-2.5 rounded-lg font-display font-semibold whitespace-nowrap text-muted-foreground',
    '[&:not([aria-current=page])]:hover:bg-accent [&:not([aria-current=page])]:hover:text-accent-foreground',
    'aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground aria-[current=page]:shadow-[0_3px_0_0_rgb(0_0_0/0.25)]',
    collapsed ? 'w-11 justify-center' : 'w-full px-3',
  )
}

/** Khi thanh bên thu gọn: rê chuột hoặc Tab vào icon thì hiện tên tính năng ở bên phải. */
function Hint({ label, show, children }: { label: string; show: boolean; children: ReactElement }) {
  if (!show) return children
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}

/** Danh sách mục theo chiều dọc, dùng chung cho thanh bên và ngăn kéo trên điện thoại. */
function NavList({
  items,
  collapsed = false,
  onNavigate,
}: {
  items: NavItem[]
  collapsed?: boolean
  onNavigate?: () => void
}) {
  return (
    <ul className="grid gap-1">
      {items.map((item) => (
        <li key={item.to}>
          <Hint label={item.label} show={collapsed}>
            {/* NavLink tự gắn aria-current="page" cho mục đang mở. */}
            <NavLink to={item.to} end={item.end ?? false} className={navClass(collapsed)} onClick={onNavigate}>
              <NavIcon item={item} className={item.art ? 'size-6' : 'size-5'} />
              <span className={collapsed ? 'sr-only' : undefined}>{item.label}</span>
            </NavLink>
          </Hint>
        </li>
      ))}
    </ul>
  )
}

/** Thanh bên trái từ 768 px: mở rộng có nhãn, hoặc thu gọn chỉ còn icon. */
function SideNav({ items, collapsed, onToggle }: { items: NavItem[]; collapsed: boolean; onToggle: () => void }) {
  const label = collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'
  return (
    <TooltipProvider>
      <nav
        id="portal-sidebar"
        aria-label="Điều hướng chính"
        data-collapsed={collapsed}
        className={cn(
          'sticky top-14 hidden h-[calc(100dvh-3.5rem)] shrink-0 overflow-x-hidden overflow-y-auto border-r bg-header px-3 py-3 transition-[width] duration-200 motion-reduce:transition-none md:block',
          collapsed ? 'w-[4.25rem]' : 'w-56',
        )}
      >
        <div className="mb-2 border-b pb-2">
          <Hint label={label} show={collapsed}>
            <button
              type="button"
              className={navClass(collapsed)}
              aria-expanded={!collapsed}
              aria-controls="portal-sidebar"
              aria-label={label}
              onClick={onToggle}
            >
              {collapsed ? (
                <PanelLeftOpen aria-hidden className="size-5" />
              ) : (
                <PanelLeftClose aria-hidden className="size-5" />
              )}
              {collapsed ? null : <span aria-hidden>Thu gọn</span>}
            </button>
          </Hint>
        </div>
        <NavList items={items} collapsed={collapsed} />
      </nav>
    </TooltipProvider>
  )
}

/** Ngăn kéo trượt từ trái cho các cổng không có thanh dưới, trên điện thoại. */
function MobileNavDrawer({
  items,
  open,
  onOpenChange,
}: {
  items: NavItem[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        id="mobile-nav-drawer"
        className="top-0 left-0 h-dvh w-72 max-w-[85vw] translate-x-0 translate-y-0 content-start rounded-none border-y-0 border-l-0 bg-header p-4 data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 sm:max-w-72"
      >
        <DialogTitle className="font-display">Điều hướng</DialogTitle>
        <DialogDescription className="sr-only">Chọn trang muốn mở.</DialogDescription>
        <nav aria-label="Điều hướng chính">
          <NavList items={items} onNavigate={() => onOpenChange(false)} />
        </nav>
      </DialogContent>
    </Dialog>
  )
}

/** Thanh dưới cùng cho nhân viên trên điện thoại (SCR-EMP-01). */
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
                  // Icon cùng một hàng, chữ căn giữa: nhãn dài ("Trò chuyện") xuống dòng ở màn hẹp.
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

/** Thanh bên thu gọn hay không, nhớ trên thiết bị này. */
const SIDEBAR_KEY = 'ww-sidebar'

function storedCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === 'collapsed'
  } catch {
    return false
  }
}

function storeCollapsed(collapsed: boolean): void {
  try {
    if (collapsed) localStorage.setItem(SIDEBAR_KEY, 'collapsed')
    else localStorage.removeItem(SIDEBAR_KEY)
  } catch {
    // Trình duyệt chặn lưu trữ: vẫn đổi được trong lần mở này.
  }
}

/** Khung chung của 4 cổng sau khi đăng nhập. Loader của route đã chặn sai vai trò. */
export function PortalLayout({ role }: { role: Role }) {
  const { data: me } = useQuery(meQuery)
  const [collapsed, setCollapsed] = useState(storedCollapsed)
  const [drawerOpen, setDrawerOpen] = useState(false)
  if (!me) return null

  const items = navItems(role)
  const employee = role === 'EMPLOYEE'

  function toggleSidebar() {
    const next = !collapsed
    storeCollapsed(next)
    setCollapsed(next)
  }

  return (
    <div className={cn('flex min-h-dvh flex-col', employee && 'pb-16 md:pb-0')}>
      <SkipLink />
      <DemoNotice />
      <header className="sticky top-0 z-30 border-b bg-header">
        <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-1.5">
            {employee ? null : (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="md:hidden"
                aria-expanded={drawerOpen}
                aria-controls="mobile-nav-drawer"
                aria-label="Mở menu điều hướng"
                onClick={() => setDrawerOpen(true)}
              >
                <Menu aria-hidden className="size-5" />
              </Button>
            )}
            <Brand />
          </div>
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            <NotificationBell />
            <ThemeToggle />
            <SupportButton />
            <AccountMenu role={role} fullName={me.fullName} email={me.email} />
          </div>
        </div>
      </header>
      <div className="flex flex-1">
        <SideNav items={items} collapsed={collapsed} onToggle={toggleSidebar} />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 py-6 outline-none">
          <Outlet />
        </main>
      </div>
      {employee ? (
        <BottomNav items={items} />
      ) : (
        <MobileNavDrawer items={items} open={drawerOpen} onOpenChange={setDrawerOpen} />
      )}
      <IdleTimeoutDialog idleSeconds={me.idleTimeoutSeconds} />
    </div>
  )
}
